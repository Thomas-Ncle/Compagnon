// Fenêtre transparente du compagnon et pont vers le bureau.
#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")] // pas de console noire
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tauri::utils::config::BackgroundThrottlingPolicy;
use tauri::{AppHandle, Emitter, LogicalPosition, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

/// Ce qui dépend du système : lire le bureau, laisser passer les clics, ouvrir un lien...
#[cfg_attr(windows, path = "windows.rs")]
#[cfg_attr(target_os = "macos", path = "macos.rs")]
#[cfg_attr(target_os = "linux", path = "linux.rs")]
mod system;
#[cfg(not(target_os = "linux"))]
mod tray;
mod update;
use system::Bridge;

/// Windows seulement. WebView2 endort les pages hors de l'écran ou recouvertes : le compagnon ne reviendrait pas de sa cachette.
/// Le reste reprend les options habituelles de Tauri, que celles-ci remplacent. Les mêmes pour toutes les fenêtres.
const BROWSER: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,CalculateNativeWinOcclusion \
    --autoplay-policy=no-user-gesture-required --disable-background-timer-throttling --disable-renderer-backgrounding \
    --disable-backgrounding-occluded-windows";

#[derive(Serialize, Deserialize, Clone, Copy)]
struct Rect { left: f64, top: f64, right: f64, bottom: f64 }

#[derive(Serialize, Deserialize, Clone, Copy)]
struct Point { x: f64, y: f64 }

#[derive(Serialize, Deserialize)]
struct Win { id: u32, movable: bool, left: f64, top: f64, right: f64, bottom: f64 }

#[derive(Serialize, Deserialize, Clone, Copy)]
struct Screen { area: Rect, full: bool }

#[derive(Serialize, Deserialize)]
struct Desktop {
    area: Rect,
    mouse: Option<Point>,
    windows: Vec<Win>,
    /// L'écran principal en premier.
    #[serde(default)]
    screens: Vec<Screen>,
    /// « Ne pas déranger » du système.
    #[serde(default)]
    dnd: bool,
    /// Millisecondes depuis la dernière action au clavier ou à la souris.
    #[serde(default)]
    idle: f64,
    /// Vrai si la souris et les fenêtres sont visibles : toujours sous Windows et macOS, avec l'extension sous GNOME.
    #[serde(default)]
    bridge: bool,
    /// Écran de verrouillage de GNOME, où l'extension est coupée. Ailleurs, l'absence se voit à `idle`.
    #[serde(default)]
    locked: bool,
}

fn window(app: &AppHandle) -> Result<WebviewWindow, String> {
    app.get_webview_window("main").ok_or_else(|| "fenêtre absente".into())
}

/// Seulement les écrans.
fn from_monitor(app: &AppHandle) -> Result<Desktop, String> {
    let win = window(app)?;
    let area = |m: &tauri::Monitor| {
        let (area, scale) = (m.work_area(), m.scale_factor());
        let (left, top) = (area.position.x as f64 / scale, area.position.y as f64 / scale);
        Rect { left, top, right: left + area.size.width as f64 / scale, bottom: top + area.size.height as f64 / scale }
    };
    let main = win.primary_monitor().map_err(|e| e.to_string())?.ok_or("aucun écran")?;
    let others = win.available_monitors().map_err(|e| e.to_string())?;
    let screens = std::iter::once(&main)
        .chain(others.iter().filter(|m| m.position() != main.position()))
        .map(|m| Screen { area: area(m), full: false })
        .collect();
    Ok(Desktop { area: area(&main), mouse: None, windows: vec![], screens, dnd: false, idle: 0.0, bridge: false, locked: false })
}

#[tauri::command]
async fn desktop(app: AppHandle, bridge: State<'_, Bridge>) -> Result<Desktop, String> {
    match bridge.desktop(&app).await {
        Some(state) => Ok(Desktop { bridge: true, ..state }),
        #[cfg(target_os = "linux")]
        None if gnome() => Ok(Desktop { locked: bridge.locked().await, ..from_monitor(&app)? }),
        None => from_monitor(&app),
    }
}

/// Vrai sous GNOME, seul bureau où l'extension existe. Ubuntu annonce « ubuntu:GNOME ».
#[tauri::command]
fn gnome() -> bool {
    std::env::var("XDG_CURRENT_DESKTOP").is_ok_and(|names| names.split(':').any(|n| n.eq_ignore_ascii_case("gnome")))
}

/// Bouton des réglages : active l'extension GNOME sans passer par le terminal.
#[cfg(target_os = "linux")]
#[tauri::command]
async fn enable_extension(bridge: State<'_, Bridge>) -> Result<&'static str, String> {
    bridge.enable_extension().await
}

#[cfg(not(target_os = "linux"))]
#[tauri::command]
fn enable_extension() -> &'static str { "unknown" } // aucune extension ailleurs : le bouton n'y est pas affiché

/// Vrai si un lecteur (Rhythmbox, navigateur, Spotify...) est en train de jouer. Ni titre ni nom n'est lu.
#[tauri::command]
async fn music(bridge: State<'_, Bridge>) -> Result<bool, String> {
    bridge.music().await
}

/// Fiable pendant un glisser : la fenêtre du compagnon reçoit alors tous les mouvements.
#[cfg(target_os = "macos")]
#[tauri::command]
fn cursor() -> Point { system::mouse() } // en points : Tauri se trompe si les écrans n'ont pas la même échelle

#[cfg(not(target_os = "macos"))]
#[tauri::command]
fn cursor(win: WebviewWindow) -> Result<Point, String> {
    let scale = win.scale_factor().map_err(|e| e.to_string())?;
    let p = win.cursor_position().map_err(|e| e.to_string())?;
    Ok(Point { x: p.x / scale, y: p.y / scale })
}

#[tauri::command]
fn place(win: WebviewWindow, x: f64, y: f64) -> Result<(), String> {
    win.set_position(LogicalPosition::new(x, y)).map_err(|e| e.to_string())
}

#[tauri::command]
async fn move_window(bridge: State<'_, Bridge>, id: u32, x: f64, y: f64) -> Result<(), String> {
    bridge.move_window(id, x, y).await
}

#[tauri::command]
async fn move_mouse(bridge: State<'_, Bridge>, x: f64, y: f64) -> Result<(), String> {
    bridge.move_mouse(x, y).await
}

/// Zone cliquable (le compagnon et son menu), en pixels de la fenêtre : le reste laisse passer les clics.
#[tauri::command]
fn set_hit_area(app: AppHandle, win: WebviewWindow, rects: Vec<Rect>) -> Result<(), String> {
    system::set_hit_area(&app, win, rects)
}

/// Caractère et réglages du compagnon, gardés d'une fois sur l'autre. Leur contenu est vérifié par settings.ts.
fn config_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_config_dir().map_err(|e| e.to_string())
}

/// Une sauvegarde absente ou illisible redonne les réglages de départ.
#[tauri::command]
fn load(app: AppHandle) -> Result<serde_json::Value, String> {
    let text = std::fs::read_to_string(config_dir(&app)?.join("reglages.json")).unwrap_or_default();
    Ok(serde_json::from_str(&text).unwrap_or_default())
}

/// Écrit à côté puis renomme : une coupure ne laisse pas de fichier à moitié écrit.
fn write_file(path: &Path, text: &str) -> Result<(), String> {
    std::fs::create_dir_all(path.parent().ok_or("dossier absent")?).map_err(|e| e.to_string())?;
    let tmp = path.with_extension("tmp");
    std::fs::write(&tmp, text).and_then(|_| std::fs::rename(&tmp, path)).map_err(|e| e.to_string())
}

#[tauri::command]
fn save(app: AppHandle, data: serde_json::Value) -> Result<(), String> {
    let text = serde_json::to_string_pretty(&data).map_err(|e| e.to_string())?;
    #[cfg(target_os = "macos")]
    system::settings_saved(&data);
    write_file(&config_dir(&app)?.join("reglages.json"), &text)
}

/// Affiches de l'utilisateur, à accrocher dans la chambre.
fn poster_names(app: &AppHandle) -> Result<Vec<String>, String> {
    let Ok(files) = std::fs::read_dir(config_dir(app)?.join("affiches")) else { return Ok(vec![]) };
    let mut names: Vec<_> = files.flatten()
        .filter(|f| f.metadata().is_ok_and(|m| m.is_file() && m.len() < 20_000_000))
        .filter_map(|f| f.file_name().into_string().ok())
        .filter(|n| [".jpg", ".jpeg", ".png", ".webp"].iter().any(|e| n.to_lowercase().ends_with(e)))
        .collect();
    names.sort();
    names.truncate(50);
    Ok(names)
}

#[tauri::command]
fn posters(app: AppHandle) -> Result<Vec<String>, String> {
    poster_names(&app)
}

#[tauri::command]
fn poster(app: AppHandle, name: String) -> Result<tauri::ipc::Response, String> {
    if !poster_names(&app)?.contains(&name) { return Err("affiche inconnue".into()); }
    let data = std::fs::read(config_dir(&app)?.join("affiches").join(name)).map_err(|e| e.to_string())?;
    Ok(tauri::ipc::Response::new(data))
}

#[tauri::command]
fn open_posters(app: AppHandle) -> Result<(), String> {
    let dir = config_dir(&app)?.join("affiches");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    system::open(dir.as_os_str())
}

/// Lancement à l'ouverture de session. Sans `on`, répond seulement s'il est actif.
#[tauri::command]
fn autostart(app: AppHandle, on: Option<bool>) -> Result<bool, String> {
    system::autostart(&app, on)
}

/// Liens du menu d'un personnage personnel. Seules des pages web peuvent être ouvertes.
#[tauri::command]
fn open_link(url: &str) -> Result<(), String> {
    if !url.starts_with("https://") { return Err("lien refusé".into()); }
    system::open(url.as_ref())
}

#[tauri::command]
async fn nap(ms: u64) {
    tokio::time::sleep(std::time::Duration::from_millis(ms.min(1000))).await;
}

/// Une fenêtre « cachée » est rangée hors de l'écran. La masquer pendant que la souris est dessus
/// bloque GNOME : plus aucune fenêtre du compagnon ne reçoit ensuite les clics.
#[tauri::command]
async fn set_visible(app: AppHandle, win: WebviewWindow, visible: bool) -> Result<(), String> {
    if visible {
        system::show(&win).map_err(|e| e.to_string())?;
        // La chambre s'ouvre par-dessus le compagnon : on le remet devant, pour qu'il passe devant la porte.
        if win.label() == "room" { system::raise(&app, window(&app)?)?; }
        return Ok(());
    }
    // D'abord ne plus recevoir la souris, puis laisser à GNOME le temps de le voir.
    set_hit_area(app, win.clone(), vec![])?;
    nap(100).await;
    win.set_position(LogicalPosition::new(-10000.0, 0.0)).map_err(|e| e.to_string())
}

/// La chambre, la Tour et les réglages n'existent que pendant qu'on s'en sert.
#[tauri::command]
async fn open_window(app: AppHandle, label: String) -> Result<(), String> {
    let (title, width, height) = match label.as_str() {
        "room" => ("Compagnon Chambre", 870.0, 340.0),
        "tower" => ("Compagnon Tour", 700.0, 1200.0),
        "settings" => ("Réglages du compagnon", 560.0, 720.0),
        _ => return Err("fenêtre inconnue".into()),
    };
    if label == "settings" {
        if let Some(win) = app.get_webview_window(&label) { return win.set_focus().map_err(|e| e.to_string()); }
    }
    for _ in 0..40 { // la précédente finit de se fermer
        if app.get_webview_window(&label).is_none() { break; }
        nap(100).await;
    }
    let builder = WebviewWindowBuilder::new(&app, &label, WebviewUrl::App(format!("{label}.html").into()))
        .title(title).inner_size(width, height).additional_browser_args(BROWSER)
        // macOS : ne pas endormir la page cachée, et prendre le premier clic sans devoir activer la fenêtre.
        .background_throttling(BackgroundThrottlingPolicy::Disabled).accept_first_mouse(true);
    if label == "settings" {
        // Cachée jusqu'à ce que la page soit remplie (show_settings) : sinon on la voit se construire.
        return builder.center().visible(false).build().map(|_| ()).map_err(|e| e.to_string());
    }
    let win = builder.transparent(true).decorations(false).shadow(false).resizable(false).visible(false)
        .always_on_top(true).skip_taskbar(true).focused(false).visible_on_all_workspaces(true)
        .build().map_err(|e| e.to_string())?;
    app.run_on_main_thread(move || if let Err(e) = system::prepare(&win) { eprintln!("{e}"); }).map_err(|e| e.to_string())
}

#[tauri::command]
fn show_settings(win: WebviewWindow) -> Result<(), String> {
    win.show().and_then(|_| win.set_focus()).map_err(|e| e.to_string())
}

/// Range la fenêtre, puis la détruit une fois que GNOME a oublié la souris dessus (voir set_visible).
#[tauri::command]
async fn close_window(app: AppHandle, win: WebviewWindow) -> Result<(), String> {
    set_visible(app, win.clone(), false).await?;
    nap(500).await;
    win.destroy().map_err(|e| e.to_string())
}

#[tauri::command]
fn quit(app: AppHandle) {
    app.exit(0);
}

/// Textes du menu de l'icône, dans la barre du haut ou la zone de notification.
const SOUND: &str = "Sons";
const SETTINGS: &str = "Réglages…";
const QUIT: &str = "Quitter";
fn room_label(home: bool) -> &'static str { if home { "Le faire revenir" } else { "Envoyer dans sa chambre" } }

/// Choix fait dans le menu de l'icône. Il passe par la page principale, comme le menu du compagnon.
fn tray_order(app: &AppHandle, order: &str) {
    match order {
        "quit" => app.exit(0), // sans passer par la page, au cas où elle serait bloquée
        order => { let _ = app.emit_to("main", "tray", order); }
    }
}

/// Le haut de l'icône, en carré : en entier, le compagnon serait minuscule dans la barre.
fn head(image: &tauri::image::Image) -> tauri::image::Image<'static> {
    let (width, side) = (image.width() as usize, image.width().min(image.height()) as usize * 11 / 16);
    let left = (width - side) / 4;
    let rgba = image.rgba().chunks(width * 4).take(side).flat_map(|row| row[left * 4..(left + side) * 4].to_vec()).collect();
    tauri::image::Image::new_owned(rgba, side as u32, side as u32)
}

#[tauri::command]
async fn update_tray(app: AppHandle, home: bool, sound: bool) -> Result<(), String> {
    system::update_tray(&app, home, sound).await
}

fn main() {
    system::init();
    let mut context = tauri::generate_context!();
    let main = &mut context.config_mut().app.windows[0];
    main.additional_browser_args = Some(BROWSER.into());
    main.background_throttling = Some(BackgroundThrottlingPolicy::Disabled); // comme dans open_window
    main.accept_first_mouse = true;

    let builder = tauri::Builder::default();
    #[cfg(target_os = "macos")]
    let builder = builder.activate_ignoring_other_apps(false); // au lancement, le clavier reste à la fenêtre active
    builder
        .setup(|app| {
            let Some(bridge) = Bridge::connect() else { eprintln!("Le compagnon est déjà lancé."); std::process::exit(0) };
            app.manage(bridge);
            let win = app.get_webview_window("main").ok_or("fenêtre absente")?;
            system::prepare(&win)?;
            system::show(&win)?;
            if let Err(e) = system::tray(app, app.default_window_icon().map(head)) { eprintln!("Pas d'icône dans la barre : {e}"); }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            desktop, gnome, enable_extension, cursor, place, move_window, move_mouse, set_hit_area, load, save, open_link, nap, set_visible, quit,
            music, posters, poster, open_posters, autostart, open_window, close_window, show_settings, update_tray,
            update::check_update, update::install_update, update::version, update::open_releases
        ])
        .build(context)
        .expect("échec du lancement")
        .run(|_, _| {});
}
