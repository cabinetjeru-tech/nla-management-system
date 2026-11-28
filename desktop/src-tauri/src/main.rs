// NLA MANAGEMENT SYSTEM – application de bureau Windows « tout-en-un ».
// Au lancement : démarre le serveur NLA (Node.js portable + PostgreSQL embarqué) puis affiche l'interface.
// À la fermeture : arrête proprement le serveur et la base de données.
// Menu : Fichier (sauvegardes, accès téléphones, adresse, journal, démarrage Windows, quitter),
//        Affichage (recharger, plein écran, zoom), Aide (guide, à propos).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::fs::{self, OpenOptions};
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde_json::{json, Value};
use tauri::menu::{CheckMenuItem, CheckMenuItemBuilder, MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};
use tauri::{AppHandle, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder, Wry};

#[cfg(windows)]
use std::os::windows::process::CommandExt;
#[cfg(windows)]
const SANS_FENETRE: u32 = 0x0800_0000; // CREATE_NO_WINDOW

struct Etat {
    enfant: Mutex<Option<Child>>,
    adopte: Mutex<bool>,
    jeton: String,
    serveur: PathBuf,
    donnees: PathBuf,
    port: u16,
    zoom: Mutex<f64>,
    acces: Mutex<Option<CheckMenuItem<Wry>>>,
}

// ───────────────────────── Configuration et dossiers ─────────────────────────

fn dossier_inscriptible(p: &Path) -> bool {
    if fs::create_dir_all(p).is_err() {
        return false;
    }
    let test = p.join(".ecriture");
    let ok = fs::write(&test, b"ok").is_ok();
    let _ = fs::remove_file(test);
    ok
}

/// C:\NLA\data (préparé par l'installateur), sinon %LOCALAPPDATA%\NLA\data
fn dossier_donnees() -> PathBuf {
    if let Ok(p) = std::env::var("NLA_DATA_DIR") {
        return PathBuf::from(p);
    }
    let principal = if cfg!(windows) { PathBuf::from(r"C:\NLA\data") } else { dirs_home().join("NLA").join("data") };
    if dossier_inscriptible(&principal) {
        return principal;
    }
    let local = std::env::var("LOCALAPPDATA").map(PathBuf::from).unwrap_or_else(|_| dirs_home());
    local.join("NLA").join("data")
}

fn dirs_home() -> PathBuf {
    std::env::var("USERPROFILE").or_else(|_| std::env::var("HOME")).map(PathBuf::from).unwrap_or_else(|_| PathBuf::from("."))
}

fn lire_config(donnees: &Path) -> Value {
    fs::read_to_string(donnees.join("bureau.json"))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_else(|| json!({ "accesTelephones": true, "port": 3000 }))
}

fn ecrire_config(donnees: &Path, v: &Value) {
    let _ = fs::write(donnees.join("bureau.json"), serde_json::to_string_pretty(v).unwrap_or_default());
}

fn acces_active(donnees: &Path) -> bool {
    lire_config(donnees).get("accesTelephones").and_then(Value::as_bool).unwrap_or(true)
}

/// Jeton d'arrêt conservé dans le dossier des données : permet d'arrêter un serveur resté actif après un plantage.
fn jeton_persistant(donnees: &Path) -> String {
    let f = donnees.join(".jeton_arret");
    if let Ok(j) = fs::read_to_string(&f) {
        if j.trim().len() >= 20 {
            return j.trim().to_string();
        }
    }
    let j = jeton_aleatoire();
    let _ = fs::write(&f, &j);
    j
}

fn jeton_aleatoire() -> String {
    let mut graine = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(1) ^ (std::process::id() as u128) << 32;
    let mut s = String::new();
    for _ in 0..40 {
        graine ^= graine << 13;
        graine ^= graine >> 7;
        graine ^= graine << 17;
        s.push(char::from_digit((graine % 36) as u32, 36).unwrap_or('x'));
    }
    s
}

// ───────────────────────── Serveur local ─────────────────────────

fn requete_http(port: u16, brut: &str) -> Option<String> {
    let adr: SocketAddr = format!("127.0.0.1:{port}").parse().ok()?;
    let mut flux = TcpStream::connect_timeout(&adr, Duration::from_millis(800)).ok()?;
    flux.set_read_timeout(Some(Duration::from_secs(3))).ok()?;
    flux.write_all(brut.as_bytes()).ok()?;
    let mut rep = String::new();
    let _ = flux.read_to_string(&mut rep);
    Some(rep)
}

fn serveur_repond(port: u16) -> bool {
    requete_http(port, "GET /api/sante HTTP/1.0\r\nHost: localhost\r\n\r\n").map(|r| r.contains("\"ok\":true")).unwrap_or(false)
}

fn demarrer_serveur(etat: &Etat) {
    if serveur_repond(etat.port) {
        // Serveur resté actif (fermeture anormale précédente) : on le réutilise et on l'arrêtera à la sortie.
        *etat.adopte.lock().unwrap() = true;
        return;
    }
    let app_dir = etat.serveur.join("app");
    let node = etat.serveur.join("node").join(if cfg!(windows) { "node.exe" } else { "node" });
    let node = if node.exists() { node } else { PathBuf::from("node") };
    let _ = fs::create_dir_all(&etat.donnees);
    let journal = OpenOptions::new().create(true).append(true).open(etat.donnees.join("console.log"));
    let (sortie, erreur) = match journal {
        Ok(f) => (Stdio::from(f.try_clone().expect("journal")), Stdio::from(f)),
        Err(_) => (Stdio::null(), Stdio::null()),
    };
    let acces = acces_active(&etat.donnees);
    let mut cmd = Command::new(node);
    cmd.arg("dist/src/lanceur.js")
        .current_dir(&app_dir)
        .env("DATA_DIR", &etat.donnees)
        .env("WEB_DIST", app_dir.join("web"))
        .env("PORT", etat.port.to_string())
        .env("HOST", if acces { "0.0.0.0" } else { "127.0.0.1" })
        .env("HTTPS_PORT", if acces { "3443" } else { "0" })
        .env("NLA_JETON_ARRET", &etat.jeton)
        .env("NODE_ENV", "production")
        .stdin(Stdio::null())
        .stdout(sortie)
        .stderr(erreur);
    #[cfg(windows)]
    cmd.creation_flags(SANS_FENETRE);
    match cmd.spawn() {
        Ok(c) => *etat.enfant.lock().unwrap() = Some(c),
        Err(e) => {
            let _ = fs::write(etat.donnees.join("erreur-demarrage.txt"), format!("Impossible de lancer le serveur : {e}"));
        }
    }
}

/// Arrêt propre : demande HTTP (le serveur arrête PostgreSQL), puis arrêt forcé en dernier recours.
fn arreter_serveur(etat: &Etat) {
    let mut garde = etat.enfant.lock().unwrap();
    let Some(mut enfant) = garde.take() else {
        let mut adopte = etat.adopte.lock().unwrap();
        if *adopte {
            *adopte = false;
            let _ = requete_http(etat.port, &format!("POST /api/systeme/arret HTTP/1.0\r\nHost: localhost\r\nx-nla-arret: {}\r\nContent-Length: 0\r\n\r\n", etat.jeton));
            let debut = Instant::now();
            while debut.elapsed() < Duration::from_secs(25) && serveur_repond(etat.port) {
                std::thread::sleep(Duration::from_millis(300));
            }
            std::thread::sleep(Duration::from_secs(2));
        }
        return;
    };
    let _ = requete_http(
        etat.port,
        &format!("POST /api/systeme/arret HTTP/1.0\r\nHost: localhost\r\nx-nla-arret: {}\r\nContent-Length: 0\r\n\r\n", etat.jeton),
    );
    let debut = Instant::now();
    while debut.elapsed() < Duration::from_secs(25) {
        if let Ok(Some(_)) = enfant.try_wait() {
            return;
        }
        std::thread::sleep(Duration::from_millis(200));
    }
    let _ = enfant.kill();
    // Sécurité : arrêt de PostgreSQL s'il tourne encore
    let pg_ctl = etat.serveur.join("app/node_modules/@embedded-postgres/windows-x64/native/bin/pg_ctl.exe");
    if pg_ctl.exists() {
        let mut c = Command::new(pg_ctl);
        c.args(["stop", "-D"]).arg(etat.donnees.join("pgdata")).args(["-m", "fast", "-w"]);
        #[cfg(windows)]
        c.creation_flags(SANS_FENETRE);
        let _ = c.status();
    }
}

fn redemarrer_serveur(app: &AppHandle) {
    let etat = app.state::<Etat>();
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.eval(ATTENTE_JS);
    }
    let app2 = app.clone();
    std::thread::spawn(move || {
        let etat = app2.state::<Etat>();
        arreter_serveur(&etat);
        demarrer_serveur(&etat);
    });
    let _ = etat; // l'interface se recharge seule quand le serveur répond
}

const ATTENTE_JS: &str = r#"(function(){var d=document.createElement('div');d.style.cssText='position:fixed;inset:0;z-index:99999;background:rgba(6,53,33,.92);color:#fff;display:flex;align-items:center;justify-content:center;font:600 18px Segoe UI,sans-serif';d.textContent='Redémarrage du serveur NLA…';document.body.appendChild(d);setTimeout(function p(){fetch('/api/sante',{cache:'no-store'}).then(function(r){r.ok?location.reload():setTimeout(p,1500)}).catch(function(){setTimeout(p,1500)})},3000);})()"#;

// ───────────────────────── Utilitaires Windows ─────────────────────────

fn ouvrir(cible: &Path, programme: &str) {
    let _ = fs::create_dir_all(if cible.extension().is_some() { cible.parent().unwrap_or(cible) } else { cible });
    let mut c = Command::new(programme);
    c.arg(cible);
    let _ = c.spawn();
}

const CLE_RUN: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";

fn demarrage_windows_actif() -> bool {
    let mut c = Command::new("reg");
    c.args(["query", CLE_RUN, "/v", "NLA Management System"]).stdout(Stdio::null()).stderr(Stdio::null());
    #[cfg(windows)]
    c.creation_flags(SANS_FENETRE);
    c.status().map(|s| s.success()).unwrap_or(false)
}

fn regler_demarrage_windows(actif: bool) {
    let exe = std::env::current_exe().map(|p| p.display().to_string()).unwrap_or_default();
    let mut c = Command::new("reg");
    if actif {
        c.args(["add", CLE_RUN, "/v", "NLA Management System", "/t", "REG_SZ", "/d", &format!("\"{exe}\""), "/f"]);
    } else {
        c.args(["delete", CLE_RUN, "/v", "NLA Management System", "/f"]);
    }
    c.stdout(Stdio::null()).stderr(Stdio::null());
    #[cfg(windows)]
    c.creation_flags(SANS_FENETRE);
    let _ = c.status();
}

// ───────────────────────── Menus ─────────────────────────

fn construire_menu(app: &AppHandle) -> tauri::Result<()> {
    let etat = app.state::<Etat>();
    let acces = CheckMenuItemBuilder::with_id("acces", "Accès depuis les téléphones (Wi-Fi)").checked(acces_active(&etat.donnees)).build(app)?;
    let demarrage = CheckMenuItemBuilder::with_id("demarrage", "Lancer au démarrage de Windows").checked(demarrage_windows_actif()).build(app)?;
    *etat.acces.lock().unwrap() = Some(acces.clone());

    let fichier = SubmenuBuilder::new(app, "Fichier")
        .item(&MenuItemBuilder::with_id("sauvegardes", "Ouvrir le dossier des sauvegardes").build(app)?)
        .item(&MenuItemBuilder::with_id("sauver", "Sauvegarder maintenant…").build(app)?)
        .separator()
        .item(&acces)
        .item(&MenuItemBuilder::with_id("adresse", "Adresse pour les téléphones…").build(app)?)
        .separator()
        .item(&demarrage)
        .item(&MenuItemBuilder::with_id("journal", "Journal technique").build(app)?)
        .separator()
        .item(&MenuItemBuilder::with_id("quitter", "Quitter").accelerator("CmdOrCtrl+Q").build(app)?)
        .build()?;
    let affichage = SubmenuBuilder::new(app, "Affichage")
        .item(&MenuItemBuilder::with_id("accueil", "Tableau de bord").accelerator("CmdOrCtrl+Home").build(app)?)
        .item(&MenuItemBuilder::with_id("recharger", "Recharger").accelerator("F5").build(app)?)
        .item(&MenuItemBuilder::with_id("plein_ecran", "Plein écran").accelerator("F11").build(app)?)
        .separator()
        .item(&MenuItemBuilder::with_id("zoom_plus", "Agrandir").accelerator("CmdOrCtrl+=").build(app)?)
        .item(&MenuItemBuilder::with_id("zoom_moins", "Réduire").accelerator("CmdOrCtrl+-").build(app)?)
        .item(&MenuItemBuilder::with_id("zoom_normal", "Taille normale").accelerator("CmdOrCtrl+0").build(app)?)
        .build()?;
    let aide = SubmenuBuilder::new(app, "Aide")
        .item(&MenuItemBuilder::with_id("guide", "Guide d'utilisation").accelerator("F1").build(app)?)
        .item(&PredefinedMenuItem::separator(app)?)
        .item(&MenuItemBuilder::with_id("apropos", "À propos de NLA Management System").build(app)?)
        .build()?;
    let menu = MenuBuilder::new(app).items(&[&fichier, &affichage, &aide]).build()?;
    app.set_menu(menu)?;

    let demarrage_c = demarrage.clone();
    app.on_menu_event(move |app, ev| {
        let etat = app.state::<Etat>();
        let fenetre = app.get_webview_window("main");
        let aller = |chemin: &str| {
            if let Some(w) = &fenetre {
                let _ = w.eval(&format!("location.href='http://127.0.0.1:{}{}'", etat.port, chemin));
            }
        };
        match ev.id().as_ref() {
            "sauvegardes" => ouvrir(&etat.donnees.join("sauvegardes"), if cfg!(windows) { "explorer" } else { "xdg-open" }),
            "sauver" => aller("/sauvegardes"),
            "acces" => {
                let actif = etat.acces.lock().unwrap().as_ref().and_then(|c| c.is_checked().ok()).unwrap_or(true);
                let mut cfg = lire_config(&etat.donnees);
                cfg["accesTelephones"] = json!(actif);
                ecrire_config(&etat.donnees, &cfg);
                redemarrer_serveur(app);
            }
            "adresse" => aller("/acces"),
            "journal" => ouvrir(&etat.donnees.join("console.log"), if cfg!(windows) { "notepad" } else { "xdg-open" }),
            "demarrage" => regler_demarrage_windows(demarrage_c.is_checked().unwrap_or(false)),
            "quitter" => app.exit(0),
            "accueil" => aller("/"),
            "recharger" => {
                if let Some(w) = &fenetre {
                    let _ = w.eval("location.reload()");
                }
            }
            "plein_ecran" => {
                if let Some(w) = &fenetre {
                    let _ = w.set_fullscreen(!w.is_fullscreen().unwrap_or(false));
                }
            }
            "zoom_plus" | "zoom_moins" | "zoom_normal" => {
                let mut z = etat.zoom.lock().unwrap();
                *z = match ev.id().as_ref() {
                    "zoom_plus" => (*z + 0.1).min(2.0),
                    "zoom_moins" => (*z - 0.1).max(0.5),
                    _ => 1.0,
                };
                if let Some(w) = &fenetre {
                    let _ = w.set_zoom(*z);
                }
            }
            "guide" => aller("/guide.html"),
            "apropos" => {
                if let Some(w) = &fenetre {
                    let _ = w.eval(&format!(
                        "alert('NLA MANAGEMENT SYSTEM – version {}\\nNOUVELLE LAVERIE AFRICAINE\\nL\\'innovation africaine au service de la propreté.\\n\\nDonnées : {}\\nAssistance : +226 73 12 26 12')",
                        env!("CARGO_PKG_VERSION"),
                        etat.donnees.display().to_string().replace('\\', "\\\\")
                    ));
                }
            }
            _ => {}
        }
    });
    Ok(())
}

fn main() {
    let app = tauri::Builder::default()
        // Une seule fenêtre NLA à la fois : un second lancement réaffiche la fenêtre existante
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .setup(|app| {
            let handle = app.handle().clone();
            let donnees = dossier_donnees();
            let _ = fs::create_dir_all(&donnees);
            let port = lire_config(&donnees).get("port").and_then(Value::as_u64).unwrap_or(3000) as u16;
            let serveur = std::env::var("NLA_SERVEUR_DIR").map(PathBuf::from).unwrap_or_else(|_| {
                handle.path().resource_dir().unwrap_or_else(|_| PathBuf::from(".")).join("NLA-Serveur")
            });
            app.manage(Etat {
                enfant: Mutex::new(None),
                adopte: Mutex::new(false),
                jeton: jeton_persistant(&donnees),
                serveur,
                donnees,
                port,
                zoom: Mutex::new(1.0),
                acces: Mutex::new(None),
            });
            construire_menu(&handle)?;
            let h2 = handle.clone();
            std::thread::spawn(move || demarrer_serveur(&h2.state::<Etat>()));
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App(format!("index.html?port={port}").into()))
                .title("NLA MANAGEMENT SYSTEM – Nouvelle Laverie Africaine")
                .inner_size(1360.0, 860.0)
                .min_inner_size(1000.0, 640.0)
                .maximized(true)
                .build()?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("erreur au lancement de NLA MANAGEMENT SYSTEM");

    app.run(|app, ev| {
        if matches!(ev, RunEvent::ExitRequested { .. } | RunEvent::Exit) {
            arreter_serveur(&app.state::<Etat>());
        }
    });
}
