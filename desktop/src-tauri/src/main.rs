// Application de bureau NLA : fenêtre native qui ouvre l'interface servie par le serveur local
// (http://localhost:3000 par défaut, ou l'adresse du serveur du siège sur un autre poste).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("erreur au lancement de NLA MANAGEMENT SYSTEM");
}
