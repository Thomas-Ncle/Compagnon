// Icône de la zone de notification (Windows) ou de la barre des menus (macOS).
use tauri::image::Image;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Manager};

use crate::{room_label, tray_order, QUIT, SETTINGS, SOUND};

/// Entrées du menu de l'icône qui changent en cours de route.
struct Tray { room: MenuItem<tauri::Wry>, sound: CheckMenuItem<tauri::Wry> }

pub fn tray(app: &tauri::App, image: Option<Image<'static>>) -> tauri::Result<()> {
    let room = MenuItem::with_id(app, "room", room_label(false), true, None::<&str>)?;
    let sound = CheckMenuItem::with_id(app, "sound", SOUND, true, true, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", SETTINGS, true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", QUIT, true, None::<&str>)?;
    let line = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(app, &[&room, &sound, &settings, &line, &quit])?;
    let mut icon = TrayIconBuilder::with_id("compagnon").tooltip("Compagnon").menu(&menu)
        .on_menu_event(|app, event| tray_order(app, event.id().as_ref()));
    if let Some(image) = image { icon = icon.icon(image); }
    icon.build(app)?;
    app.manage(Tray { room, sound });
    Ok(())
}

pub async fn update_tray(app: &AppHandle, home: bool, sound: bool) -> Result<(), String> {
    let Some(tray) = app.try_state::<Tray>() else { return Ok(()) };
    tray.room.set_text(room_label(home)).map_err(|e| e.to_string())?;
    tray.sound.set_checked(sound).map_err(|e| e.to_string())
}
