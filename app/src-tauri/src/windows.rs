// Windows : le bureau se lit directement, sans extension.
// Toutes les coordonnées rendues à la page sont divisées par l'échelle d'affichage, la même pour tous les écrans (voir init).
use std::ffi::{c_void, OsStr};
use std::sync::{Mutex, Once, OnceLock};

use tauri::{AppHandle, WebviewWindow};
use windows::core::{s, w, BOOL, HSTRING, PCWSTR};
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSessionManager as Players, GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status};
use windows::Win32::Foundation::{GetLastError, ERROR_ALREADY_EXISTS, ERROR_FILE_NOT_FOUND, ERROR_SUCCESS, HWND, LPARAM, POINT, RECT};
use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS};
use windows::Win32::Graphics::Gdi::{GetMonitorInfoW, MonitorFromPoint, MONITORINFO, MONITOR_DEFAULTTONEAREST};
use windows::Win32::System::LibraryLoader::{GetModuleHandleW, GetProcAddress};
use windows::Win32::System::Registry::{
    RegDeleteKeyValueW, RegGetValueW, RegSetKeyValueW, HKEY_CURRENT_USER, REG_SZ, RRF_RT_REG_SZ};
use windows::Win32::System::SystemInformation::GetTickCount;
use windows::Win32::System::Threading::CreateMutexW;
use windows::Win32::UI::HiDpi::{
    GetDpiForSystem, SetProcessDpiAwarenessContext, SetThreadDpiAwarenessContext, DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2,
    DPI_AWARENESS_CONTEXT_SYSTEM_AWARE};
use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, GetLastInputInfo, LASTINPUTINFO, VK_LBUTTON, VK_MBUTTON, VK_RBUTTON};
use windows::Win32::UI::Shell::{SHQueryUserNotificationState, ShellExecuteW, QUNS_PRESENTATION_MODE};
use windows::Win32::UI::WindowsAndMessaging::*;

use crate::{from_monitor, Desktop, Point, Rect, Win};
pub use crate::tray::{tray, update_tray};

pub fn init() {
    // Une seule échelle pour tous les écrans : le compagnon garde sa taille et sa position en passant de l'un à l'autre.
    // Windows agrandit lui-même l'image sur un écran réglé autrement.
    unsafe { let _ = SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_SYSTEM_AWARE); }
}

fn scale() -> f64 { unsafe { GetDpiForSystem() as f64 / 96.0 } }

pub struct Bridge;

impl Bridge {
    /// Rien si le compagnon est déjà lancé.
    pub fn connect() -> Option<Self> {
        unsafe {
            // Jamais refermé : il disparaît avec le compagnon.
            let created = CreateMutexW(None, false, w!("fr.compagnon.App"));
            (created.is_err() || GetLastError() != ERROR_ALREADY_EXISTS).then_some(Self)
        }
    }

    pub async fn desktop(&self, app: &AppHandle) -> Option<Desktop> {
        let mut state = from_monitor(app).ok()?;
        let (k, windows) = (scale(), windows());
        let mut p = POINT::default();
        state.mouse = unsafe { GetCursorPos(&mut p) }.ok().map(|_| Point { x: p.x as f64 / k, y: p.y as f64 / k });
        for screen in &mut state.screens {
            let a = screen.area;
            let center = POINT { x: ((a.left + a.right) / 2.0 * k) as i32, y: ((a.top + a.bottom) / 2.0 * k) as i32 };
            // Plein écran : la fenêtre du dessus, au milieu de l'écran, le couvre en entier.
            screen.full = windows.iter().find(|w| contains(&w.outer, center)).is_some_and(|w| w.full);
        }
        state.windows = windows.iter().map(|w| Win {
            id: w.hwnd.0 as usize as u32, movable: !w.full && !w.maximized,
            left: w.frame.left as f64 / k, top: w.frame.top as f64 / k, right: w.frame.right as f64 / k, bottom: w.frame.bottom as f64 / k,
        }).collect();
        state.dnd = quiet_hours() || unsafe { SHQueryUserNotificationState() }.is_ok_and(|s| s == QUNS_PRESENTATION_MODE);
        state.idle = idle();
        Some(state)
    }

    pub async fn music(&self) -> Result<bool, String> {
        fn playing() -> windows::core::Result<bool> {
            static PLAYERS: OnceLock<Players> = OnceLock::new();
            let players = match PLAYERS.get() {
                Some(p) => p,
                None => { let p = Players::RequestAsync()?.join()?; PLAYERS.get_or_init(|| p) }
            };
            Ok(players.GetSessions()?.into_iter()
                .any(|s| s.GetPlaybackInfo().and_then(|i| i.PlaybackStatus()).is_ok_and(|s| s == Status::Playing)))
        }
        tauri::async_runtime::spawn_blocking(playing).await.map_err(|e| e.to_string())?.map_err(|e| e.to_string())
    }

    pub async fn move_window(&self, id: u32, x: f64, y: f64) -> Result<(), String> {
        let k = scale();
        let Some(w) = windows().into_iter().find(|w| w.hwnd.0 as usize as u32 == id && !w.full && !w.maximized) else { return Ok(()) };
        // Windows compte une bordure invisible autour de la fenêtre.
        let (x, y) = ((x * k) as i32 - (w.frame.left - w.outer.left), (y * k) as i32 - (w.frame.top - w.outer.top));
        unsafe { SetWindowPos(w.hwnd, None, x, y, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS) }.map_err(|e| e.to_string())
    }

    pub async fn move_mouse(&self, x: f64, y: f64) -> Result<(), String> {
        let k = scale();
        unsafe { SetCursorPos((x * k) as i32, (y * k) as i32) }.map_err(|e| e.to_string())
    }
}

fn contains(r: &RECT, p: POINT) -> bool { p.x >= r.left && p.x < r.right && p.y >= r.top && p.y < r.bottom }

/// Millisecondes depuis la dernière action au clavier ou à la souris.
fn idle() -> f64 {
    let mut last = LASTINPUTINFO { cbSize: size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
    unsafe { if GetLastInputInfo(&mut last).as_bool() { GetTickCount().wrapping_sub(last.dwTime) as f64 } else { 0.0 } }
}

/// « Ne pas déranger ». Windows n'a pas de fonction officielle pour le lire : celle-ci n'est pas documentée.
/// Si elle disparaît un jour, le compagnon croit simplement que c'est désactivé.
fn quiet_hours() -> bool {
    type Query = unsafe extern "system" fn(*const u64, *const c_void, *const c_void, *mut u32, *mut u32, *mut u32) -> i32;
    static QUERY: OnceLock<Option<Query>> = OnceLock::new();
    let query = QUERY.get_or_init(|| unsafe {
        let address = GetProcAddress(GetModuleHandleW(w!("ntdll.dll")).ok()?, s!("NtQueryWnfStateData"))?;
        Some(std::mem::transmute::<unsafe extern "system" fn() -> isize, Query>(address))
    });
    let Some(query) = query else { return false };
    let (name, mut stamp, mut profile, mut size) = (0x0D83_063E_A3BF_1C75_u64, 0, 0, 4); // WNF_SHEL_QUIETHOURS_ACTIVE_PROFILE_CHANGED
    let status = unsafe { query(&name, std::ptr::null(), std::ptr::null(), &mut stamp, &mut profile, &mut size) };
    status == 0 && size == 4 && (profile == 1 || profile == 2) // prioritaires seulement, ou alarmes seulement
}

struct Found { hwnd: HWND, frame: RECT, outer: RECT, maximized: bool, full: bool }

/// Fenêtres visibles, du premier plan vers l'arrière-plan. Ni titre ni nom d'application n'est lu.
fn windows() -> Vec<Found> {
    unsafe extern "system" fn add(hwnd: HWND, list: LPARAM) -> BOOL {
        let list = unsafe { &mut *(list.0 as *mut Vec<Found>) };
        if let Some(found) = unsafe { look(hwnd) } { list.push(found); }
        true.into()
    }
    let mut list: Vec<Found> = vec![];
    unsafe { let _ = EnumWindows(Some(add), LPARAM(&mut list as *mut _ as isize)); }
    list
}

unsafe fn look(hwnd: HWND) -> Option<Found> {
    let (style, extra) = (GetWindowLongPtrW(hwnd, GWL_STYLE) as u32, GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32);
    // Écarte le compagnon lui-même, les infobulles et les calques invisibles posés par d'autres programmes.
    if !IsWindowVisible(hwnd).as_bool() || IsIconic(hwnd).as_bool() || extra & (WS_EX_TOOLWINDOW | WS_EX_TRANSPARENT | WS_EX_NOACTIVATE).0 != 0 { return None; }
    let mut cloaked = 0u32; // sur un autre bureau virtuel, ou application en veille
    let _ = DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, &mut cloaked as *mut _ as *mut c_void, 4);
    let mut class = [0u16; 64];
    let length = GetClassNameW(hwnd, &mut class) as usize;
    if cloaked != 0 || ["Progman", "WorkerW", "Shell_TrayWnd", "Shell_SecondaryTrayWnd"].contains(&String::from_utf16_lossy(&class[..length]).as_str()) {
        return None;
    }
    let mut outer = RECT::default();
    GetWindowRect(hwnd, &mut outer).ok()?;
    if outer.right - outer.left < 40 || outer.bottom - outer.top < 40 { return None; }
    let mut monitor = MONITORINFO { cbSize: size_of::<MONITORINFO>() as u32, ..Default::default() };
    let center = POINT { x: (outer.left + outer.right) / 2, y: (outer.top + outer.bottom) / 2 };
    let _ = GetMonitorInfoW(MonitorFromPoint(center, MONITOR_DEFAULTTONEAREST), &mut monitor);
    let m = monitor.rcMonitor;
    let covers = outer.left <= m.left && outer.top <= m.top && outer.right >= m.right && outer.bottom >= m.bottom;
    let maximized = IsZoomed(hwnd).as_bool();
    // Agrandie, une fenêtre peut aussi couvrir tout l'écran si la barre des tâches se cache : elle garde alors ses bords.
    let full = covers && !(maximized && style & WS_THICKFRAME.0 != 0);
    Some(Found { hwnd, frame: visible_frame(hwnd, outer), outer, maximized, full })
}

/// Bords visibles. DWM les donne en pixels réels de l'écran : on mesure la bordure invisible dans cette unité, puis on la convertit.
unsafe fn visible_frame(hwnd: HWND, outer: RECT) -> RECT {
    let (mut real, mut frame) = (RECT::default(), RECT::default());
    let before = SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    let ok = GetWindowRect(hwnd, &mut real).is_ok()
        && DwmGetWindowAttribute(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS, &mut frame as *mut _ as *mut c_void, size_of::<RECT>() as u32).is_ok();
    SetThreadDpiAwarenessContext(before);
    if !ok || real.right <= real.left { return outer; }
    let k = (outer.right - outer.left) as f64 / (real.right - real.left) as f64;
    let inset = |v: i32| (v as f64 * k).round() as i32;
    RECT {
        left: outer.left + inset(frame.left - real.left), top: outer.top + inset(frame.top - real.top),
        right: outer.right - inset(real.right - frame.right), bottom: outer.bottom - inset(real.bottom - frame.bottom),
    }
}

/// Zones cliquables de chaque fenêtre du compagnon.
static AREAS: Mutex<Vec<(isize, Vec<Rect>)>> = Mutex::new(vec![]);

fn handle(win: &WebviewWindow) -> tauri::Result<isize> { Ok(win.hwnd()?.0 as isize) }

/// Laisse passer les clics ou non. Tauri réécrit parfois ces styles : on les remet dès qu'ils changent.
unsafe fn set_solid(hwnd: HWND, solid: bool) {
    let now = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
    // Outil, jamais active : absente de la barre des tâches et d'Alt+Tab, et cliquer sur le compagnon n'interrompt pas la frappe ailleurs.
    let mut wanted = (now | (WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_LAYERED).0 as isize) & !(WS_EX_APPWINDOW.0 as isize);
    if solid { wanted &= !(WS_EX_TRANSPARENT.0 as isize) } else { wanted |= WS_EX_TRANSPARENT.0 as isize }
    if wanted != now { SetWindowLongPtrW(hwnd, GWL_EXSTYLE, wanted); }
}

/// Windows rend une fenêtre cliquable en entier ou pas du tout : on change selon la position de la souris.
fn watch_mouse() {
    loop {
        std::thread::sleep(std::time::Duration::from_millis(25));
        // Copie : changer un style attend la fenêtre principale, qui peut elle-même attendre AREAS.
        let areas = {
            let mut areas = AREAS.lock().unwrap();
            areas.retain(|(id, _)| unsafe { IsWindow(Some(HWND(*id as *mut c_void))) }.as_bool());
            areas.clone()
        };
        let k = scale();
        unsafe {
            let pressed = [VK_LBUTTON, VK_RBUTTON, VK_MBUTTON].iter().any(|b| GetAsyncKeyState(b.0 as i32) < 0);
            let mut p = POINT::default();
            if GetCursorPos(&mut p).is_err() { continue; } // écran verrouillé
            for (id, rects) in areas {
                let (hwnd, mut r) = (HWND(id as *mut c_void), RECT::default());
                if GetWindowRect(hwnd, &mut r).is_err() { continue; }
                let (x, y) = ((p.x - r.left) as f64 / k, (p.y - r.top) as f64 / k);
                let inside = rects.iter().any(|r| x >= r.left && x < r.right && y >= r.top && y < r.bottom);
                // Bouton enfoncé : rien ne change, pour finir le glisser commencé.
                let solid = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) & WS_EX_TRANSPARENT.0 as isize == 0;
                set_solid(hwnd, if pressed { solid } else { inside });
            }
        }
    }
}

/// Fenêtre transparente posée sur le bureau, à préparer avant son premier affichage.
pub fn prepare(win: &WebviewWindow) -> Result<(), Box<dyn std::error::Error>> {
    let id = handle(win)?;
    unsafe { set_solid(HWND(id as *mut c_void), false); }
    let mut areas = AREAS.lock().unwrap();
    if !areas.iter().any(|(i, _)| *i == id) { areas.push((id, vec![])); }
    static WATCH: Once = Once::new();
    WATCH.call_once(|| { std::thread::spawn(watch_mouse); });
    Ok(())
}

/// Affiche sans prendre le clavier à la fenêtre active, ce que ferait Tauri.
pub fn show(win: &WebviewWindow) -> tauri::Result<()> {
    unsafe { let _ = ShowWindow(HWND(handle(win)? as *mut c_void), SW_SHOWNOACTIVATE); }
    Ok(())
}

/// Met la fenêtre devant les autres fenêtres du compagnon, sans prendre le clavier.
pub fn raise(_app: &AppHandle, win: WebviewWindow) -> Result<(), String> {
    let id = handle(&win).map_err(|e| e.to_string())?;
    unsafe { SetWindowPos(HWND(id as *mut c_void), Some(HWND_TOPMOST), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS) }
        .map_err(|e| e.to_string())
}

pub fn set_hit_area(_app: &AppHandle, win: WebviewWindow, rects: Vec<Rect>) -> Result<(), String> {
    let id = handle(&win).map_err(|e| e.to_string())?;
    let mut areas = AREAS.lock().unwrap();
    match areas.iter_mut().find(|(i, _)| *i == id) {
        Some(area) => area.1 = rects,
        None => areas.push((id, rects)),
    }
    Ok(())
}

const RUN: PCWSTR = w!("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
const NAME: PCWSTR = w!("Compagnon");

pub fn autostart(_app: &AppHandle, on: Option<bool>) -> Result<bool, String> {
    unsafe {
        match on {
            Some(true) => {
                let exe = std::env::current_exe().map_err(|e| e.to_string())?;
                let text = HSTRING::from(format!("\"{}\"", exe.display()));
                RegSetKeyValueW(HKEY_CURRENT_USER, RUN, NAME, REG_SZ.0, Some(text.as_ptr() as *const c_void), (text.len() as u32 + 1) * 2)
                    .ok().map_err(|e| e.to_string())?;
            }
            Some(false) => {
                let status = RegDeleteKeyValueW(HKEY_CURRENT_USER, RUN, NAME);
                if status != ERROR_FILE_NOT_FOUND { status.ok().map_err(|e| e.to_string())?; }
            }
            None => {}
        }
        Ok(RegGetValueW(HKEY_CURRENT_USER, RUN, NAME, RRF_RT_REG_SZ, None, None, None) == ERROR_SUCCESS)
    }
}

pub fn open(target: &OsStr) -> Result<(), String> {
    let result = unsafe { ShellExecuteW(None, w!("open"), &HSTRING::from(target), None, None, SW_SHOWNORMAL) };
    // Au-delà de 32 : réussi. C'est ainsi que Windows le dit.
    if result.0 as usize > 32 { Ok(()) } else { Err(format!("ouverture impossible (erreur {})", result.0 as usize)) }
}
