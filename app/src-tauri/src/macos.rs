// macOS : le bureau se lit directement. Seul le déplacement des fenêtres demande une autorisation (« Accessibilité »).
// Toutes les coordonnées sont en points, depuis le coin en haut à gauche de l'écran principal.
use std::ffi::{c_char, c_void, OsStr};
use std::ptr::null;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, Once, OnceLock};
use std::time::{Duration, Instant};

use objc2::rc::Retained;
use objc2::runtime::{AnyObject, Imp, Sel};
use objc2::{ffi, msg_send, sel, ClassType};
use objc2_app_kit::{NSEvent, NSWindow, NSWindowCollectionBehavior};
use objc2_foundation::{NSActivityOptions, NSArray, NSDictionary, NSNumber, NSPoint, NSProcessInfo, NSRect, NSSize, NSString};
use tauri::{ActivationPolicy, AppHandle, Manager, WebviewWindow};

use crate::{from_monitor, write_file, Desktop, Point, Rect, Win};
pub use crate::tray::{tray, update_tray};

type Ref = *const c_void;

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    fn CGWindowListCopyWindowInfo(options: u32, relative: u32) -> *mut NSArray<NSDictionary<NSString, AnyObject>>;
    fn CGEventCreate(source: Ref) -> Ref;
    fn CGEventGetLocation(event: Ref) -> NSPoint;
    fn CGEventSourceSecondsSinceLastEventType(state: i32, kind: u32) -> f64;
    fn CGWarpMouseCursorPosition(to: NSPoint) -> i32;
    fn CGAssociateMouseAndMouseCursorPosition(connected: u32) -> i32;
}
#[link(name = "CoreFoundation", kind = "framework")]
extern "C" { fn CFRelease(object: Ref); }
#[link(name = "ApplicationServices", kind = "framework")]
extern "C" {
    fn AXIsProcessTrusted() -> u8;
    fn AXIsProcessTrustedWithOptions(options: Ref) -> u8;
    fn AXUIElementCreateApplication(pid: i32) -> Ref;
    fn AXUIElementSetMessagingTimeout(element: Ref, seconds: f32) -> i32;
    fn AXUIElementCopyAttributeValue(element: Ref, name: Ref, value: *mut Ref) -> i32;
    fn AXUIElementSetAttributeValue(element: Ref, name: Ref, value: Ref) -> i32;
    fn AXValueCreate(kind: u32, value: Ref) -> Ref;
    fn AXValueGetValue(value: Ref, kind: u32, to: *mut c_void) -> u8;
}
#[repr(C)]
struct Address { selector: u32, scope: u32, element: u32 }
#[link(name = "CoreAudio", kind = "framework")]
extern "C" {
    fn AudioObjectGetPropertyDataSize(object: u32, address: *const Address, extra: u32, qualifier: Ref, size: *mut u32) -> i32;
    fn AudioObjectGetPropertyData(object: u32, address: *const Address, extra: u32, qualifier: Ref, size: *mut u32, data: *mut c_void) -> i32;
}
extern "C" { fn dlsym(library: *mut c_void, name: *const c_char) -> *mut c_void; }

/// Commandes de l'essai : l'état du bureau vu par le programme, ou un déplacement, sans ouvrir de fenêtre.
pub fn init() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let number = |i: usize| args.get(i).and_then(|a| a.parse::<f64>().ok()).unwrap_or_default();
    match args.first().map(String::as_str) {
        Some("--etat") => println!("{}", serde_json::json!({
            "souris": mouse(), "inactif": idle(), "musique": playing(), "deranger": focus_active(), "accessibilite": trusted(),
            "fenetres": windows().iter().map(|w| w.public()).collect::<Vec<_>>(),
        })),
        Some("--deplacer") => { if let Err(e) = move_to(number(1) as u32, number(2), number(3)) { eprintln!("{e}"); } }
        Some("--souris") => warp(number(1), number(2)),
        _ => return,
    }
    std::process::exit(0)
}

pub struct Bridge(#[allow(dead_code)] std::fs::File);

impl Bridge {
    /// Rien si le compagnon est déjà lancé. Le verrou disparaît avec lui.
    pub fn connect() -> Option<Self> {
        let file = std::fs::File::create(std::env::temp_dir().join("fr.compagnon.App.lock")).ok()?;
        file.try_lock().ok()?;
        Some(Self(file))
    }

    pub async fn desktop(&self, app: &AppHandle) -> Option<Desktop> {
        let mut state = from_monitor(app).ok()?;
        let (windows, bar) = look();
        state.mouse = Some(mouse());
        for screen in &mut state.screens {
            // Plein écran : la fenêtre du dessus, au milieu de l'écran, le couvre, et la barre des menus a disparu.
            let a = screen.area;
            let (x, y) = ((a.left + a.right) / 2.0, (a.top + a.bottom) / 2.0);
            let whole = app.available_monitors().ok().and_then(|all| all.iter().map(bounds).find(|b| inside(b, x, y))).unwrap_or(a);
            screen.full = windows.iter().find(|w| inside(&w.frame, x, y)).is_some_and(|w| covers(&w.frame, &whole, bar.iter().any(|b| inside(&whole, b.left + 1.0, b.top + 1.0))));
        }
        let movable = trusted();
        let full: Vec<Rect> = state.screens.iter().filter(|s| s.full).map(|s| s.area).collect();
        state.windows = windows.iter().map(|w| {
            let (x, y) = ((w.frame.left + w.frame.right) / 2.0, (w.frame.top + w.frame.bottom) / 2.0);
            Win { movable: movable && !full.iter().any(|a| inside(a, x, y)), ..w.public() }
        }).collect();
        state.dnd = quiet();
        state.idle = idle();
        Some(state)
    }

    pub async fn music(&self) -> Result<bool, String> {
        tauri::async_runtime::spawn_blocking(playing).await.map_err(|e| e.to_string())
    }

    pub async fn move_window(&self, id: u32, x: f64, y: f64) -> Result<(), String> {
        tauri::async_runtime::spawn_blocking(move || move_to(id, x, y)).await.map_err(|e| e.to_string())?
    }

    pub async fn move_mouse(&self, x: f64, y: f64) -> Result<(), String> { warp(x, y); Ok(()) }
}

fn inside(r: &Rect, x: f64, y: f64) -> bool { x >= r.left && x < r.right && y >= r.top && y < r.bottom }

fn bounds(m: &tauri::Monitor) -> Rect {
    let k = m.scale_factor();
    let (left, top) = (m.position().x as f64 / k, m.position().y as f64 / k);
    Rect { left, top, right: left + m.size().width as f64 / k, bottom: top + m.size().height as f64 / k }
}

/// Sur un écran à encoche, le plein écran s'arrête sous l'encoche.
fn covers(w: &Rect, screen: &Rect, bar: bool) -> bool {
    let top = if bar { 1.0 } else { 50.0 };
    w.left <= screen.left + 1.0 && w.right >= screen.right - 1.0 && w.bottom >= screen.bottom - 1.0 && w.top <= screen.top + top
}

pub fn mouse() -> Point {
    unsafe {
        let event = CGEventCreate(null());
        if event.is_null() { return Point { x: 0.0, y: 0.0 }; }
        let p = CGEventGetLocation(event);
        CFRelease(event);
        Point { x: p.x, y: p.y }
    }
}

fn warp(x: f64, y: f64) {
    unsafe {
        CGWarpMouseCursorPosition(NSPoint::new(x, y));
        CGAssociateMouseAndMouseCursorPosition(1); // sans cela, macOS ignore la vraie souris un quart de seconde
    }
}

/// Millisecondes depuis la dernière action au clavier ou à la souris.
fn idle() -> f64 { unsafe { CGEventSourceSecondsSinceLastEventType(0, u32::MAX) * 1000.0 } }

struct Found { id: u32, pid: i32, frame: Rect }

impl Found {
    fn public(&self) -> Win {
        let Rect { left, top, right, bottom } = self.frame;
        Win { id: self.id, movable: true, left, top, right, bottom }
    }
}

fn windows() -> Vec<Found> { look().0 }

/// Fenêtres visibles, du premier plan vers l'arrière-plan, et barres des menus. Ni titre ni nom d'application n'est lu.
fn look() -> (Vec<Found>, Vec<Rect>) {
    // À l'écran seulement, sans le fond du bureau.
    let Some(list) = (unsafe { Retained::from_raw(CGWindowListCopyWindowInfo(1 | 16, 0)) }) else { return (vec![], vec![]) };
    let number = |d: &NSDictionary<NSString, AnyObject>, key: &str| -> Option<f64> {
        Some(d.objectForKey(&NSString::from_str(key))?.downcast_ref::<NSNumber>()?.as_f64())
    };
    let me = std::process::id() as i32;
    let (mut found, mut bars) = (vec![], vec![]);
    for w in list.iter() {
        let Some(frame) = w.objectForKey(&NSString::from_str("kCGWindowBounds")) else { continue };
        // Le dictionnaire des bords a toujours des textes pour clés et des nombres pour valeurs.
        let frame: &NSDictionary<NSString, AnyObject> = unsafe { &*(Retained::as_ptr(&frame) as *const _) };
        let edge = |key| number(frame, key).unwrap_or_default();
        let (left, top, width, height) = (edge("X"), edge("Y"), edge("Width"), edge("Height"));
        let frame = Rect { left, top, right: left + width, bottom: top + height };
        let layer = number(&w, "kCGWindowLayer").unwrap_or(-1.0);
        if layer == 24.0 && height < 60.0 && width > 400.0 { bars.push(frame); }
        let (Some(id), Some(pid)) = (number(&w, "kCGWindowNumber"), number(&w, "kCGWindowOwnerPID")) else { continue };
        // Couche 0 : les fenêtres ordinaires. Écarte ainsi le Dock, les menus et le compagnon.
        if layer != 0.0 || pid as i32 == me || number(&w, "kCGWindowAlpha").unwrap_or(1.0) < 0.05 || width < 40.0 || height < 40.0 { continue; }
        found.push(Found { id: id as u32, pid: pid as i32, frame });
    }
    (found, bars)
}

fn trusted() -> bool { unsafe { AXIsProcessTrusted() != 0 } }

/// La bêtise « déplacer les fenêtres » vient d'être permise : macOS explique alors comment donner l'autorisation.
pub fn settings_saved(data: &serde_json::Value) {
    static ASK: Once = Once::new();
    if data["tricks"]["window"] != true || trusted() { return; }
    ASK.call_once(|| {
        let options = NSDictionary::from_slices(&[&*NSString::from_str("AXTrustedCheckOptionPrompt")], &[&*NSNumber::new_bool(true)]);
        unsafe { AXIsProcessTrustedWithOptions(Retained::as_ptr(&options) as Ref); }
    });
}

/// Un objet Core Foundation, rendu à la fin.
struct Owned(Ref);
impl Drop for Owned { fn drop(&mut self) { if !self.0.is_null() { unsafe { CFRelease(self.0) } } } }

fn attribute(element: Ref, name: &str) -> Option<Owned> {
    let (name, mut value) = (NSString::from_str(name), null());
    let status = unsafe { AXUIElementCopyAttributeValue(element, Retained::as_ptr(&name) as Ref, &mut value) };
    (status == 0 && !value.is_null()).then_some(Owned(value))
}

fn move_to(id: u32, x: f64, y: f64) -> Result<(), String> {
    const POINT: u32 = 1;
    const SIZE: u32 = 2;
    if !trusted() { return Ok(()); }
    let Some(w) = windows().into_iter().find(|w| w.id == id) else { return Ok(()) };
    let app = Owned(unsafe { AXUIElementCreateApplication(w.pid) });
    unsafe { AXUIElementSetMessagingTimeout(app.0, 0.5); } // une application figée ne doit pas bloquer le compagnon
    let Some(list) = attribute(app.0, "AXWindows") else { return Ok(()) };
    let list: &NSArray<AnyObject> = unsafe { &*(list.0 as *const _) };
    // L'accessibilité ne donne pas le numéro de la fenêtre : on la reconnaît à sa taille et à sa place.
    let target = list.iter().filter_map(|e| {
        let element = Retained::as_ptr(&e) as Ref;
        let (mut at, mut size) = (NSPoint::new(0.0, 0.0), NSSize::new(0.0, 0.0));
        let (position, extent) = (attribute(element, "AXPosition")?, attribute(element, "AXSize")?);
        unsafe {
            if AXValueGetValue(position.0, POINT, &mut at as *mut _ as *mut c_void) == 0 { return None; }
            if AXValueGetValue(extent.0, SIZE, &mut size as *mut _ as *mut c_void) == 0 { return None; }
        }
        let same = (size.width - (w.frame.right - w.frame.left)).abs() < 3.0 && (size.height - (w.frame.bottom - w.frame.top)).abs() < 3.0;
        same.then(|| (e, (at.x - w.frame.left).abs() + (at.y - w.frame.top).abs()))
    }).min_by(|a, b| a.1.total_cmp(&b.1));
    let Some((element, _)) = target else { return Ok(()) };
    let (to, name) = (NSPoint::new(x, y), NSString::from_str("AXPosition"));
    let value = Owned(unsafe { AXValueCreate(POINT, &to as *const _ as Ref) });
    match unsafe { AXUIElementSetAttributeValue(Retained::as_ptr(&element) as Ref, Retained::as_ptr(&name) as Ref, value.0) } {
        0 => Ok(()),
        e => Err(format!("fenêtre non déplacée (erreur {e})")),
    }
}

/// Lit une propriété audio faite de nombres. Rien si elle n'existe pas (macOS antérieur à 14.4).
fn audio(object: u32, selector: &[u8; 4]) -> Option<Vec<u32>> {
    let address = Address { selector: u32::from_be_bytes(*selector), scope: u32::from_be_bytes(*b"glob"), element: 0 };
    let mut size = 0;
    if unsafe { AudioObjectGetPropertyDataSize(object, &address, 0, null(), &mut size) } != 0 { return None; }
    let mut data = vec![0u32; size as usize / 4];
    if unsafe { AudioObjectGetPropertyData(object, &address, 0, null(), &mut size, data.as_mut_ptr() as *mut c_void) } != 0 { return None; }
    data.truncate(size as usize / 4);
    Some(data)
}

/// Application pour laquelle un processus travaille : les sons d'une page web sortent d'un processus à part.
fn responsible(pid: i32) -> i32 {
    type Query = unsafe extern "C" fn(i32) -> i32;
    static QUERY: OnceLock<Option<Query>> = OnceLock::new();
    let query = QUERY.get_or_init(|| unsafe {
        let found = dlsym(-2isize as *mut c_void, c"responsibility_get_pid_responsible_for_pid".as_ptr());
        (!found.is_null()).then(|| std::mem::transmute::<*mut c_void, Query>(found))
    });
    query.map_or(pid, |q| unsafe { q(pid) })
}

/// Vrai si une autre application fait du son sans écouter le micro, ce qui écarte les appels.
/// Apple réserve l'état des lecteurs à ses propres programmes ; ni titre ni nom n'est lu.
fn playing() -> bool {
    let me = std::process::id() as i32;
    let on = |process, selector| audio(process, selector).is_some_and(|v| v.first().is_some_and(|v| *v != 0));
    audio(1, b"prs#").unwrap_or_default().into_iter().any(|process| {
        if !on(process, b"piro") || on(process, b"piri") { return false; }
        let Some(pid) = audio(process, b"ppid").and_then(|v| v.first().copied()) else { return false };
        pid as i32 != me && responsible(pid as i32) != me
    })
}

/// « Ne pas déranger » et autres modes de concentration. macOS ne le dit à personne : on lit son fichier, ce qui n'est possible
/// que si l'utilisateur a donné « Accès complet au disque ». Sinon, le compagnon croit que c'est désactivé.
fn focus_active() -> bool {
    let Some(home) = std::env::var_os("HOME") else { return false };
    let file = std::path::Path::new(&home).join("Library/DoNotDisturb/DB/Assertions.json");
    let Ok(text) = std::fs::read_to_string(file) else { return false };
    let state: serde_json::Value = serde_json::from_str(&text).unwrap_or_default();
    state["data"].as_array().is_some_and(|all| all.iter().any(|d| d["storeAssertionRecords"].as_array().is_some_and(|r| !r.is_empty())))
}

/// Le bureau est lu jusqu'à 25 fois par seconde ; ce fichier, toutes les deux secondes.
fn quiet() -> bool {
    static LAST: Mutex<Option<(Instant, bool)>> = Mutex::new(None);
    let mut last = LAST.lock().unwrap();
    match *last {
        Some((at, value)) if at.elapsed() < Duration::from_secs(2) => value,
        _ => { let value = focus_active(); *last = Some((Instant::now(), value)); value }
    }
}

/// Zones cliquables de chaque fenêtre du compagnon, par nom de fenêtre.
static AREAS: Mutex<Vec<(String, Vec<Rect>)>> = Mutex::new(vec![]);

fn native(win: &WebviewWindow) -> Option<&NSWindow> { unsafe { (win.ns_window().ok()? as *const NSWindow).as_ref() } }

/// Une fenêtre reçoit tous les clics ou aucun : on change selon la position de la souris. Sur le fil principal.
fn update_solid(app: &AppHandle) {
    let mut areas = AREAS.lock().unwrap();
    areas.retain(|(label, _)| app.get_webview_window(label).is_some());
    if NSEvent::pressedMouseButtons() != 0 { return; } // bouton enfoncé : rien ne change, pour finir le glisser commencé
    let p = NSEvent::mouseLocation();
    for (label, rects) in areas.iter() {
        let Some(win) = app.get_webview_window(label) else { continue };
        let Some(window) = native(&win) else { continue };
        let f = window.frame(); // ici, l'origine est en bas à gauche
        let (x, y) = (p.x - f.origin.x, f.origin.y + f.size.height - p.y);
        let through = !rects.iter().any(|r| inside(r, x, y));
        if window.ignoresMouseEvents() != through { window.setIgnoresMouseEvents(through); }
    }
}

fn watch_mouse(app: AppHandle) {
    static WAITING: AtomicBool = AtomicBool::new(false);
    loop {
        std::thread::sleep(Duration::from_millis(25));
        if WAITING.swap(true, Ordering::AcqRel) { continue; } // le fil principal est occupé : inutile d'empiler
        let handle = app.clone();
        let sent = app.run_on_main_thread(move || { update_solid(&handle); WAITING.store(false, Ordering::Release); });
        if sent.is_err() { return; }
    }
}

/// macOS garde les fenêtres sous la barre des menus. Celle du compagnon est plus haute que lui : il ne pourrait ni grimper
/// ni se poser en haut de l'écran. Les réglages, qui ont une barre de titre, gardent la règle de macOS.
unsafe fn free_position(window: &NSWindow) {
    type Keep = extern "C-unwind" fn(&AnyObject, Sel, NSRect, *mut AnyObject) -> NSRect;
    extern "C-unwind" fn keep(window: &AnyObject, name: Sel, frame: NSRect, screen: *mut AnyObject) -> NSRect {
        let style: usize = unsafe { msg_send![window, styleMask] };
        let usual = NSWindow::class().instance_method(name).filter(|_| style & 1 != 0); // 1 : barre de titre
        usual.map_or(frame, |m| unsafe { std::mem::transmute::<Imp, Keep>(m.implementation())(window, name, frame, screen) })
    }
    let object: &AnyObject = window;
    let kind = c"{CGRect={CGPoint=dd}{CGSize=dd}}@:{CGRect={CGPoint=dd}{CGSize=dd}}@";
    // Déjà ajoutée par une fenêtre précédente : l'ajout est refusé, sans conséquence.
    ffi::class_addMethod(object.class() as *const _ as *mut _, sel!(constrainFrameRect:toScreen:), std::mem::transmute::<Keep, Imp>(keep), kind.as_ptr());
}

/// Rangée hors de l'écran, une page passe pour cachée et ses minuteries ralentissent : il mettrait une minute à revenir.
fn keep_awake(win: &WebviewWindow) -> tauri::Result<()> {
    win.with_webview(|view| unsafe {
        let Some(view) = (view.inner() as *const AnyObject).as_ref() else { return };
        let known: bool = msg_send![view, respondsToSelector: sel!(_setWindowOcclusionDetectionEnabled:)];
        if known { let _: () = msg_send![view, _setWindowOcclusionDetectionEnabled: false]; }
    })
}

/// Fenêtre transparente posée sur le bureau, à préparer avant son premier affichage. Sur le fil principal.
pub fn prepare(win: &WebviewWindow) -> Result<(), Box<dyn std::error::Error>> {
    let window = native(win).ok_or("fenêtre absente")?;
    // Cliquer sur le compagnon n'interrompt pas la frappe ailleurs.
    win.set_focusable(false)?;
    unsafe {
        let selector = sel!(_setPreventsActivation:);
        let known: bool = msg_send![window, respondsToSelector: selector];
        if known { let _: () = msg_send![window, _setPreventsActivation: true]; }
    }
    unsafe { free_position(window); }
    keep_awake(win)?;
    window.setIgnoresMouseEvents(true);
    // Sur tous les bureaux, y compris devant un film ; absente de Mission Control et de Cmd+Tab.
    window.setCollectionBehavior(NSWindowCollectionBehavior::CanJoinAllSpaces | NSWindowCollectionBehavior::Stationary
        | NSWindowCollectionBehavior::IgnoresCycle | NSWindowCollectionBehavior::FullScreenAuxiliary);
    {
        let mut areas = AREAS.lock().unwrap();
        areas.retain(|(label, _)| label != win.label());
        areas.push((win.label().into(), vec![]));
    }
    static START: Once = Once::new();
    START.call_once(|| {
        let app = win.app_handle().clone();
        let _ = app.set_activation_policy(ActivationPolicy::Accessory); // pas d'icône dans le Dock
        // Sans cela, macOS endort un programme dont aucune fenêtre n'est visible : le compagnon ne reviendrait pas de sa cachette.
        let reason = NSString::from_str("Le compagnon bouge");
        let activity = NSProcessInfo::processInfo().beginActivityWithOptions_reason(NSActivityOptions::UserInitiatedAllowingIdleSystemSleep, &reason);
        std::mem::forget(activity);
        std::thread::spawn(move || watch_mouse(app));
    });
    Ok(())
}

/// Met la fenêtre devant les autres, sans prendre le clavier à la fenêtre active, ce que ferait Tauri.
fn front(app: &AppHandle, win: WebviewWindow) -> tauri::Result<()> {
    app.run_on_main_thread(move || if let Some(window) = native(&win) { window.orderFrontRegardless(); })
}

pub fn show(win: &WebviewWindow) -> tauri::Result<()> { front(win.app_handle(), win.clone()) }

pub fn raise(app: &AppHandle, win: WebviewWindow) -> Result<(), String> { front(app, win).map_err(|e| e.to_string()) }

pub fn set_hit_area(_app: &AppHandle, win: WebviewWindow, rects: Vec<Rect>) -> Result<(), String> {
    let mut areas = AREAS.lock().unwrap();
    match areas.iter_mut().find(|(label, _)| label == win.label()) {
        Some(area) => area.1 = rects,
        None => areas.push((win.label().into(), rects)),
    }
    Ok(())
}

pub fn autostart(app: &AppHandle, on: Option<bool>) -> Result<bool, String> {
    let file = app.path().home_dir().map_err(|e| e.to_string())?.join("Library/LaunchAgents/fr.compagnon.plist");
    match on {
        Some(true) => {
            let exe = std::env::current_exe().map_err(|e| e.to_string())?.display().to_string();
            // Ouverte depuis les téléchargements, l'application tourne dans une copie provisoire, qui disparaîtra.
            if exe.contains("/AppTranslocation/") { return Err("Range d'abord l'application dans le dossier Applications.".into()); }
            let exe = exe.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;");
            write_file(&file, &format!(r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>fr.compagnon</string>
<key>ProgramArguments</key><array><string>{exe}</string></array>
<key>RunAtLoad</key><true/>
</dict></plist>
"#))?;
        }
        Some(false) if file.exists() => std::fs::remove_file(&file).map_err(|e| e.to_string())?,
        _ => {}
    }
    Ok(file.exists())
}

pub fn open(target: &OsStr) -> Result<(), String> {
    let mut child = std::process::Command::new("/usr/bin/open").arg(target).spawn().map_err(|e| e.to_string())?;
    std::thread::spawn(move || child.wait());
    Ok(())
}
