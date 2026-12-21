//! Descargas de la ventana principal: avisa al frontend dónde quedó cada archivo y deja abrir su carpeta.
//!
//! Solo se puede mostrar en el Explorador un archivo que esta misma sesión descargó: el frontend no puede pedir
//! abrir rutas arbitrarias del equipo.

use serde::Serialize;
use std::{
    collections::HashSet,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{webview::DownloadEvent, Emitter, Manager, Webview};

/// Archivos descargados en esta sesión.
#[derive(Default)]
pub struct Downloads(Mutex<HashSet<PathBuf>>);

impl Downloads {
    pub fn register(&self, path: PathBuf) {
        if let Ok(mut paths) = self.0.lock() {
            paths.insert(path);
        }
    }

    pub fn reveal_allowed(&self, path: &Path) -> bool {
        self.0
            .lock()
            .map(|paths| paths.contains(path))
            .unwrap_or(false)
    }
}

#[derive(Clone, Serialize)]
struct Finished {
    ruta: String,
    nombre: String,
}

/// Se engancha a la ventana principal. No cambia a dónde se descarga: siempre deja seguir la descarga.
pub fn on_download<R: tauri::Runtime>(webview: Webview<R>, event: DownloadEvent<'_>) -> bool {
    if let DownloadEvent::Finished {
        path: Some(path),
        success: true,
        ..
    } = event
    {
        let nombre = path
            .file_name()
            .map(|name| name.to_string_lossy().into_owned())
            .unwrap_or_default();
        let ruta = path.to_string_lossy().into_owned();
        webview.state::<Downloads>().register(path);
        let _ = webview.emit("descarga-terminada", Finished { ruta, nombre });
    }
    true
}

/// Abre el Explorador con el archivo descargado seleccionado.
#[tauri::command]
pub fn show_download(
    window: tauri::WebviewWindow,
    state: tauri::State<'_, Downloads>,
    ruta: String,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Ventana no autorizada".into());
    }
    let path = PathBuf::from(ruta);
    if !state.reveal_allowed(&path) || !path.is_file() {
        return Err("Archivo no reconocido".into());
    }
    reveal(&path)
}

#[cfg(windows)]
fn reveal(path: &Path) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    let explorer = std::env::var_os("SystemRoot")
        .map(|root| PathBuf::from(root).join("explorer.exe"))
        .unwrap_or_else(|| PathBuf::from("explorer.exe"));
    // `/select,"ruta"` va sin escapar a propósito: el Explorador no entiende el argumento entero entre comillas.
    // Una ruta de Windows no puede contener comillas, así que no se puede salir del argumento.
    std::process::Command::new(explorer)
        .raw_arg(format!("/select,\"{}\"", path.display()))
        .spawn()
        .map(|_| ())
        .map_err(|error| format!("No se pudo abrir la carpeta: {error}"))
}

#[cfg(not(windows))]
fn reveal(_path: &Path) -> Result<(), String> {
    Err("Abrir la carpeta solo está disponible en Windows".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn solo_deja_mostrar_archivos_descargados_en_la_sesion() {
        let downloads = Downloads::default();
        let descargado = PathBuf::from(r"C:\Users\caja\Downloads\recuento-mensual-2026-11.xlsx");
        downloads.register(descargado.clone());

        assert!(downloads.reveal_allowed(&descargado));
        assert!(!downloads.reveal_allowed(Path::new(r"C:\Windows\System32\cmd.exe")));
        assert!(!downloads.reveal_allowed(Path::new(
            r"C:\Users\caja\Downloads\recuento-mensual-2026-10.xlsx"
        )));
    }
}
