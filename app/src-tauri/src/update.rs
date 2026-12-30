// Mises à jour depuis les publications de GitHub. Rien n'est installé sans un clic dans les réglages.
// Un index signé donne la version et l'empreinte de chaque fichier : un fichier modifié ou une version plus ancienne est refusé.
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::Duration;

use ring::{digest, signature};
use tauri::{AppHandle, Manager};

const PAGE: &str = "https://github.com/Thomas-Ncle/Compagnon/releases/latest";
/// Remplacés à la compilation par les essais, jamais dans une version publiée (voir publier.yml).
const SITE: &str = match option_env!("COMPAGNON_SITE") { Some(s) => s, None => "https://github.com/Thomas-Ncle/Compagnon/releases/latest/download" };
/// Clé publique Ed25519, en hexadécimal. Vide : les mises à jour sont indisponibles.
const KEY: &str = match option_env!("COMPAGNON_CLE") { Some(s) => s, None => include_str!("../cle-publique.txt") };
const INDEX_LIMIT: u64 = 100_000;
const FILE_LIMIT: u64 = 200_000_000;

#[derive(serde::Deserialize)]
struct Index { version: String, files: std::collections::HashMap<String, File> }

#[derive(serde::Deserialize)]
struct File { name: String, sha256: String }

#[derive(serde::Serialize)]
pub struct Update { version: String, /** S'installe tout seul ; sinon, il faut passer par la page de téléchargement. */ auto: bool }

fn text(e: impl std::fmt::Display) -> String { e.to_string() }

fn unhex(s: &str) -> Option<Vec<u8>> {
    let s = s.trim();
    if s.is_empty() || !s.is_ascii() || s.len() % 2 == 1 { return None; }
    (0..s.len()).step_by(2).map(|i| u8::from_str_radix(&s[i..i + 2], 16).ok()).collect()
}

fn fetch(name: &str, limit: u64) -> Result<Vec<u8>, String> {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .https_only(SITE.starts_with("https:")).timeout_connect(Some(Duration::from_secs(15))).timeout_global(Some(Duration::from_secs(600)))
        .user_agent("Compagnon").build().into();
    let mut data = vec![];
    let reply = agent.get(format!("{SITE}/{name}")).call().map_err(text)?;
    reply.into_body().into_reader().take(limit + 1).read_to_end(&mut data).map_err(text)?;
    if data.len() as u64 > limit { return Err("fichier trop gros".into()); }
    Ok(data)
}

/// L'index, si sa signature est bonne et s'il annonce une version plus récente.
fn read_index(data: &[u8], sign: &[u8], key: &str, current: &str) -> Result<Option<Index>, String> {
    let key = unhex(key).ok_or("cette version ne sait pas se mettre à jour")?;
    signature::UnparsedPublicKey::new(&signature::ED25519, key).verify(data, sign).map_err(|_| "signature incorrecte")?;
    let index: Index = serde_json::from_slice(data).map_err(text)?;
    let newer = semver::Version::parse(&index.version).map_err(text)? > semver::Version::parse(current).map_err(text)?;
    Ok(newer.then_some(index))
}

fn latest() -> Result<Option<Index>, String> {
    read_index(&fetch("mise-a-jour.json", INDEX_LIMIT)?, &fetch("mise-a-jour.sig", 64)?, KEY, env!("CARGO_PKG_VERSION"))
}

fn intact(data: &[u8], sha256: &str) -> bool {
    unhex(sha256).is_some_and(|expected| digest::digest(&digest::SHA256, data).as_ref() == expected)
}

/// Façon dont ce programme a été installé, qui dit quel fichier prendre. Rien : ni paquet ni installateur.
#[cfg(target_os = "linux")]
fn kind() -> Option<&'static str> {
    if std::env::current_exe().ok()? != Path::new(INSTALLED) || !Path::new("/usr/bin/pkexec").exists() { return None; }
    let owns = |tool: &str, arg: &str| Command::new(tool).args([arg, INSTALLED]).stdout(Stdio::null()).stderr(Stdio::null()).status().is_ok_and(|s| s.success());
    if Path::new("/usr/bin/apt-get").exists() && owns("dpkg", "-S") { return Some("deb"); }
    (Path::new("/usr/bin/dnf").exists() && owns("rpm", "-qf")).then_some("rpm")
}
#[cfg(target_os = "linux")]
const INSTALLED: &str = "/usr/bin/compagnon";

#[cfg(windows)]
fn kind() -> Option<&'static str> { Some("windows") } // une copie venue du .zip passe ainsi à la version installée

/// L'application à remplacer, si on en a le droit. macOS lance depuis un dossier caché celles qui n'ont pas été rangées :
/// la nouvelle va alors dans Applications.
#[cfg(target_os = "macos")]
fn bundle() -> Option<PathBuf> {
    let mut app = std::env::current_exe().ok()?.ancestors().nth(3)?.to_path_buf();
    if app.to_string_lossy().contains("/AppTranslocation/") { app = "/Applications/Compagnon.app".into(); }
    let test = app.parent()?.join(".compagnon-essai");
    let free = app.extension()? == "app" && std::fs::write(&test, "").is_ok();
    let _ = std::fs::remove_file(test);
    free.then_some(app)
}
#[cfg(target_os = "macos")]
fn kind() -> Option<&'static str> { bundle().map(|_| "macos") }

#[cfg(target_os = "macos")]
fn run(command: &mut Command) -> Result<(), String> {
    let out = command.stdin(Stdio::null()).output().map_err(text)?;
    if out.status.success() { return Ok(()); }
    let log = String::from_utf8_lossy(&out.stderr);
    Err(log.lines().rev().find(|l| !l.trim().is_empty()).unwrap_or("l'installation a échoué").to_owned())
}

/// Attend la fin de ce programme, puis lance le nouveau : un second compagnon se fermerait aussitôt.
#[cfg(unix)]
fn relaunch(command: &str, target: &Path) -> Result<(), String> {
    let wait = format!("while kill -0 {} 2>/dev/null; do sleep 0.2; done; exec {command} \"$0\"", std::process::id());
    Command::new("/bin/sh").arg("-c").arg(wait).arg(target).stdin(Stdio::null()).spawn().map(|_| ()).map_err(text)
}

#[cfg(target_os = "linux")]
fn install(kind: &str, file: &Path) -> Result<(), String> {
    let tool = if kind == "deb" { "/usr/bin/apt-get" } else { "/usr/bin/dnf" };
    let mut command = Command::new("/usr/bin/pkexec"); // demande le mot de passe, dans la fenêtre du système
    command.args([tool, "install", "-y"]).arg(file);
    let out = command.stdin(Stdio::null()).output().map_err(text)?;
    match out.status.code() {
        Some(0) => relaunch("", Path::new(INSTALLED)),
        Some(126 | 127) => Err("autorisation refusée ou annulée".into()),
        _ => Err(String::from_utf8_lossy(&out.stderr).lines().rev().find(|l| !l.trim().is_empty()).unwrap_or("le paquet n'a pas pu être installé").to_owned()),
    }
}

/// L'installateur attend que ce programme se ferme, remplace les fichiers, puis le relance.
#[cfg(windows)]
fn install(_kind: &str, file: &Path) -> Result<(), String> {
    Command::new(file).args(["/S", "/MAJ"]).spawn().map(|_| ()).map_err(text)
}

#[cfg(target_os = "macos")]
fn install(_kind: &str, file: &Path) -> Result<(), String> {
    let app = bundle().ok_or("application impossible à remplacer")?;
    let (disk, new, old) = (file.with_file_name("disque"), app.with_file_name(".Compagnon-nouveau.app"), app.with_file_name(".Compagnon-ancien.app"));
    let clean = || for path in [&new, &old] { let _ = std::fs::remove_dir_all(path); };
    clean();
    std::fs::create_dir_all(&disk).map_err(text)?;
    run(Command::new("/usr/bin/hdiutil").args(["attach", "-nobrowse", "-readonly", "-mountpoint"]).arg(&disk).arg(file))?;
    let copied = run(Command::new("/usr/bin/ditto").arg(disk.join("Compagnon.app")).arg(&new))
        .and_then(|_| run(Command::new("/usr/bin/codesign").args(["--verify", "--strict"]).arg(&new)));
    let _ = run(Command::new("/usr/bin/hdiutil").args(["detach", "-force"]).arg(&disk));
    let swapped = copied.and_then(|_| {
        if app.exists() { std::fs::rename(&app, &old).map_err(text)?; }
        std::fs::rename(&new, &app).map_err(|e| { let _ = std::fs::rename(&old, &app); text(e) })
    });
    clean();
    swapped?;
    relaunch("/usr/bin/open", &app)
}

fn update(cache: PathBuf) -> Result<(), String> {
    let kind = kind().ok_or("cette copie ne peut pas se mettre à jour toute seule")?;
    let index = latest()?.ok_or("aucune version plus récente")?;
    let file = index.files.get(kind).ok_or("aucun fichier pour ce système")?;
    if file.name.contains(['/', '\\']) || file.name.starts_with('.') { return Err("nom de fichier refusé".into()); }
    let data = fetch(&file.name, FILE_LIMIT)?;
    if !intact(&data, &file.sha256) { return Err("fichier abîmé ou modifié, rien n'a été installé".into()); }
    let folder = cache.join("mise-a-jour");
    let _ = std::fs::remove_dir_all(&folder); // reste d'une fois précédente
    std::fs::create_dir_all(&folder).map_err(text)?;
    let path = folder.join(&file.name);
    std::fs::write(&path, data).map_err(text)?;
    install(kind, &path)
}

async fn aside<T: Send + 'static>(work: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work).await.map_err(text)?
}

#[tauri::command]
pub async fn check_update() -> Result<Option<Update>, String> {
    aside(|| Ok(latest()?.map(|index| Update { auto: kind().is_some_and(|k| index.files.contains_key(k)), version: index.version }))).await
}

/// Télécharge, contrôle, installe, puis laisse la place à la nouvelle version.
#[tauri::command]
pub async fn install_update(app: AppHandle) -> Result<(), String> {
    let cache = app.path().app_cache_dir().map_err(text)?;
    aside(move || update(cache)).await?;
    app.exit(0);
    Ok(())
}

#[tauri::command]
pub fn version() -> &'static str { env!("CARGO_PKG_VERSION") }

#[tauri::command]
pub fn open_releases() -> Result<(), String> { crate::system::open(PAGE.as_ref()) }

#[cfg(test)]
mod tests {
    use super::*;
    use ring::signature::{Ed25519KeyPair, KeyPair};

    #[test]
    fn only_a_newer_signed_index_is_accepted() {
        let pair = Ed25519KeyPair::from_seed_unchecked(&[7; 32]).unwrap();
        let key: String = pair.public_key().as_ref().iter().map(|b| format!("{b:02x}")).collect();
        let data = br#"{"version":"0.10.0","files":{"deb":{"name":"a.deb","sha256":"00"}}}"#;
        let sign = pair.sign(data);
        assert_eq!(read_index(data, sign.as_ref(), &key, "0.9.0").unwrap().unwrap().files["deb"].name, "a.deb");
        assert!(read_index(data, sign.as_ref(), &key, "0.10.0").unwrap().is_none());
        assert!(read_index(data, sign.as_ref(), &key, "1.0.0").unwrap().is_none());
        assert!(read_index(&data[1..], sign.as_ref(), &key, "0.9.0").is_err());
        assert!(read_index(data, sign.as_ref(), &"00".repeat(32), "0.9.0").is_err());
        assert!(read_index(data, sign.as_ref(), "", "0.9.0").is_err());
    }

    #[test]
    fn a_changed_file_is_refused() {
        let sum = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
        assert!(intact(b"abc", sum) && !intact(b"abd", sum) && !intact(b"abc", ""));
    }
}
