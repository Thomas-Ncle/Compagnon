// Linux : le bureau est lu par l'extension GNOME, par D-Bus.
use std::ffi::OsStr;

use ksni::menu::{CheckmarkItem, MenuItem, StandardItem};
use ksni::TrayMethods;
use tauri::image::Image;
use tauri::{AppHandle, Manager, WebviewWindow};

use crate::{room_label, tray_order, write_file, Desktop, Rect, QUIT, SETTINGS, SOUND};

const NAME: &str = "fr.compagnon.Bridge";
const PATH: &str = "/fr/compagnon/Bridge";

pub fn init() {
    // Une fenêtre Wayland native ne peut pas choisir sa position : on passe par XWayland.
    std::env::set_var("GDK_BACKEND", "x11");
}

pub struct Bridge(Option<zbus::Connection>);

impl Bridge {
    /// Rien si le compagnon est déjà lancé.
    pub fn connect() -> Option<Self> {
        tauri::async_runtime::block_on(async {
            let Ok(bus) = zbus::Connection::session().await else { return Some(Self(None)) };
            use zbus::fdo::{RequestNameFlags, RequestNameReply::PrimaryOwner};
            match bus.request_name_with_flags("fr.compagnon.App", RequestNameFlags::DoNotQueue.into()).await {
                Ok(PrimaryOwner) => {}
                Ok(_) | Err(zbus::Error::NameTaken) => return None,
                Err(e) => eprintln!("{e}"),
            }
            Some(Self(Some(bus)))
        })
    }

    /// Rien sans l'extension : Wayland cache la souris et les fenêtres.
    pub async fn desktop(&self, _app: &AppHandle) -> Option<Desktop> {
        let reply = self.0.as_ref()?.call_method(Some(NAME), PATH, Some(NAME), "GetState", &()).await.ok()?;
        serde_json::from_str(&reply.body().deserialize::<String>().ok()?).ok()
    }

    /// Vrai si l'écran est verrouillé.
    pub async fn locked(&self) -> bool {
        let Some(bus) = self.0.as_ref() else { return false };
        let call = bus.call_method(Some("org.gnome.ScreenSaver"), "/org/gnome/ScreenSaver", Some("org.gnome.ScreenSaver"), "GetActive", &());
        matches!(tokio::time::timeout(std::time::Duration::from_secs(1), call).await, Ok(Ok(reply)) if reply.body().deserialize::<bool>().unwrap_or(false))
    }

    /// Demande à GNOME d'activer l'extension, comme l'interrupteur de l'application « Extensions ».
    /// « unknown » : GNOME ne l'a pas encore lue, il ne cherche les nouvelles extensions qu'à l'ouverture de session.
    /// « off » : toutes les extensions sont coupées ; c'est un choix de l'utilisateur, on n'y touche pas.
    pub async fn enable_extension(&self) -> Result<&'static str, String> {
        let bus = self.0.as_ref().ok_or("GNOME ne répond pas")?;
        let shell = zbus::Proxy::new(bus, "org.gnome.Shell", "/org/gnome/Shell", "org.gnome.Shell.Extensions").await.map_err(|e| e.to_string())?;
        if !shell.get_property::<bool>("UserExtensionsEnabled").await.map_err(|e| e.to_string())? { return Ok("off"); }
        let known: bool = shell.call("EnableExtension", &("compagnon@local",)).await.map_err(|e| e.to_string())?;
        Ok(if known { "enabled" } else { "unknown" })
    }

    pub async fn music(&self) -> Result<bool, String> {
        let Some(bus) = self.0.as_ref() else { return Ok(false) };
        let dbus = "org.freedesktop.DBus";
        let reply = bus.call_method(Some(dbus), "/org/freedesktop/DBus", Some(dbus), "ListNames", &()).await.map_err(|e| e.to_string())?;
        let names: Vec<String> = reply.body().deserialize().map_err(|e| e.to_string())?;
        for name in names.iter().filter(|n| n.starts_with("org.mpris.MediaPlayer2.")) {
            let args = ("org.mpris.MediaPlayer2.Player", "PlaybackStatus");
            let call = bus.call_method(
                Some(name.as_str()), "/org/mpris/MediaPlayer2", Some("org.freedesktop.DBus.Properties"), "Get", &args);
            // Un lecteur figé ne doit pas bloquer le compagnon.
            let Ok(Ok(reply)) = tokio::time::timeout(std::time::Duration::from_secs(1), call).await else { continue };
            let body = reply.body();
            let playing = matches!(body.deserialize::<zbus::zvariant::Value>(), Ok(zbus::zvariant::Value::Str(s)) if s.as_str() == "Playing");
            if playing { return Ok(true); }
        }
        Ok(false)
    }

    pub async fn move_window(&self, id: u32, x: f64, y: f64) -> Result<(), String> {
        let Some(bus) = self.0.as_ref() else { return Ok(()) };
        bus.call_method(Some(NAME), PATH, Some(NAME), "MoveWindow", &(id, x as i32, y as i32)).await.map(|_| ()).map_err(|e| e.to_string())
    }

    pub async fn move_mouse(&self, x: f64, y: f64) -> Result<(), String> {
        let Some(bus) = self.0.as_ref() else { return Ok(()) };
        bus.call_method(Some(NAME), PATH, Some(NAME), "MoveMouse", &(x as i32, y as i32)).await.map(|_| ()).map_err(|e| e.to_string())
    }
}

/// Fenêtre transparente posée sur le bureau, à préparer avant son premier affichage.
/// Non gérée (override-redirect) : ni GNOME ni les extensions de pavage ne la déplacent.
pub fn prepare(win: &WebviewWindow) -> Result<(), Box<dyn std::error::Error>> {
    use gtk::prelude::*;
    let window = win.gtk_window()?;
    window.input_shape_combine_region(Some(&gtk::cairo::Region::create())); // voir set_hit_area
    if win.label() == "room" {
        // GNOME empile les fenêtres non gérées par ordre de création, sans moyen d'en changer : le compagnon passerait derrière sa porte.
        // Type « dock » : gérée, donc dessous, mais au-dessus des applications et laissée où on la pose.
        window.set_type_hint(gtk::gdk::WindowTypeHint::Dock);
        window.set_accept_focus(false);
        window.realize();
        return Ok(());
    }
    window.realize();
    window.window().ok_or("fenêtre GDK absente")?.set_override_redirect(true);
    Ok(())
}

pub fn show(win: &WebviewWindow) -> tauri::Result<()> { win.show() }

/// Met la fenêtre devant les autres fenêtres du compagnon.
pub fn raise(app: &AppHandle, win: WebviewWindow) -> Result<(), String> {
    app.run_on_main_thread(move || {
        use gtk::prelude::*;
        if let Some(window) = win.gtk_window().ok().and_then(|w| w.window()) { window.raise(); }
    }).map_err(|e| e.to_string())
}

pub fn set_hit_area(app: &AppHandle, win: WebviewWindow, rects: Vec<Rect>) -> Result<(), String> {
    app.run_on_main_thread(move || {
        use gtk::prelude::*;
        let Ok(gtk_window) = win.gtk_window() else { return };
        let rects: Vec<_> = rects.iter()
            .map(|r| gtk::cairo::RectangleInt::new(
                r.left as i32, r.top as i32, (r.right - r.left) as i32, (r.bottom - r.top) as i32))
            .collect();
        gtk_window.input_shape_combine_region(Some(&gtk::cairo::Region::create_rectangles(&rects)));
    }).map_err(|e| e.to_string())
}

pub fn autostart(app: &AppHandle, on: Option<bool>) -> Result<bool, String> {
    let file = app.path().config_dir().map_err(|e| e.to_string())?.join("autostart/fr.compagnon.desktop");
    match on {
        Some(true) => {
            let exe = std::env::current_exe().map_err(|e| e.to_string())?;
            let text = format!("[Desktop Entry]\nType=Application\nName=Compagnon\nExec=\"{}\"\nIcon=compagnon\nX-GNOME-Autostart-Delay=5\n", exe.display());
            write_file(&file, &text)?;
        }
        Some(false) if file.exists() => std::fs::remove_file(&file).map_err(|e| e.to_string())?,
        _ => {}
    }
    Ok(file.exists())
}

pub fn open(target: &OsStr) -> Result<(), String> {
    // GDK_BACKEND ne concerne que le compagnon (voir init) : transmis à Firefox, il le fait planter.
    let mut child = std::process::Command::new("xdg-open").arg(target).env_remove("GDK_BACKEND").spawn().map_err(|e| e.to_string())?;
    std::thread::spawn(move || child.wait());
    Ok(())
}

/// Icône de la barre, annoncée directement par D-Bus (StatusNotifierItem) : aucune bibliothèque du système à installer.
struct Tray { app: AppHandle, icon: Vec<ksni::Icon>, home: bool, sound: bool }

impl Tray {
    /// Le menu répond hors du fil principal ; quitter depuis là ferait planter GTK.
    fn choose(&self, order: &'static str) {
        let app = self.app.clone();
        let _ = self.app.run_on_main_thread(move || tray_order(&app, order));
    }

    fn item(label: &str, order: &'static str) -> MenuItem<Self> {
        StandardItem { label: label.into(), activate: Box::new(move |tray: &mut Self, _| tray.choose(order)), ..Default::default() }.into()
    }
}

impl ksni::Tray for Tray {
    const MENU_ON_ACTIVATE: bool = true; // le clic gauche ouvre aussi le menu

    fn id(&self) -> String { "compagnon".into() }
    fn title(&self) -> String { "Compagnon".into() }
    fn icon_pixmap(&self) -> Vec<ksni::Icon> { self.icon.clone() }
    fn menu(&self) -> Vec<MenuItem<Self>> {
        // La coche ne change qu'une fois le son vraiment coupé ou remis par la page : voir update_tray.
        let sound = CheckmarkItem {
            label: SOUND.into(), checked: self.sound, activate: Box::new(|tray: &mut Self, _| tray.choose("sound")), ..Default::default()
        };
        vec![Self::item(room_label(self.home), "room"), sound.into(), Self::item(SETTINGS, "settings"), MenuItem::Separator, Self::item(QUIT, "quit")]
    }
}

/// Réduit une image carrée en faisant la moyenne des pixels, en ARGB comme le veut la barre.
fn shrink(image: &Image, side: usize) -> ksni::Icon {
    let (from, rgba) = (image.width() as usize, image.rgba());
    let span = |i: usize| { let start = i * from / side; start..((i + 1) * from / side).max(start + 1) };
    let mut data = Vec::with_capacity(side * side * 4);
    for y in 0..side {
        for x in 0..side {
            let (mut sum, mut alpha, mut count) = ([0u32; 3], 0u32, 0u32);
            for p in span(y).flat_map(|row| span(x).map(move |column| (row * from + column) * 4)) {
                let a = rgba[p + 3] as u32;
                for (total, value) in sum.iter_mut().zip(&rgba[p..p + 3]) { *total += *value as u32 * a; }
                alpha += a;
                count += 1;
            }
            data.push((alpha / count) as u8);
            data.extend(sum.map(|total| (total / alpha.max(1)) as u8));
        }
    }
    ksni::Icon { width: side as i32, height: side as i32, data }
}

pub fn tray(app: &tauri::App, image: Option<Image<'static>>) -> Result<(), ksni::Error> {
    // Plusieurs tailles, lissées : la barre réduit brutalement une image trop grande.
    let icon = image.map(|image| [22, 32, 48, 64].map(|side| shrink(&image, side)).to_vec()).unwrap_or_default();
    let tray = Tray { app: app.handle().clone(), icon, home: false, sound: true };
    // Au démarrage de la session, la barre peut n'être prête qu'après le compagnon : l'icône y apparaît alors toute seule.
    app.manage(tauri::async_runtime::block_on(tray.assume_sni_available(true).spawn())?);
    Ok(())
}

pub async fn update_tray(app: &AppHandle, home: bool, sound: bool) -> Result<(), String> {
    let Some(handle) = app.try_state::<ksni::Handle<Tray>>() else { return Ok(()) };
    handle.update(|tray| { tray.home = home; tray.sound = sound; }).await;
    Ok(())
}
