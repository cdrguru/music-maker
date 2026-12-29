// Calliope in a window of its own on a Mac, in Rust with Tauri. The page inside is the one-file gift, so it needs no server and no internet.
// Tauri makes the window, the menu and the downloads. native.rs asks macOS for what Tauri has no call for. The page can ask for two things: to print, and to start Kai's live voice.
mod check;
mod native;
mod outside;
mod skydive;
mod voice;

use std::{
    collections::HashMap,
    path::PathBuf,
    sync::{LazyLock, Mutex},
};
use tauri::{
    App, AppHandle, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent,
    menu::{Menu, MenuItem, PredefinedMenuItem as Item, Submenu},
    webview::{DownloadEvent, PageLoadEvent},
    window::Color,
};

const PRINT: &str = "window.print = () => webkit.messageHandlers.print.postMessage('')";
const CAN_RUN: &str =
    "!!(self.HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports('importmap') && self.AudioWorkletNode)";
// Spotify is found on its own web page, in the usual browser. The connection stays there: this app never holds it, and Kai never sees it.
// build.sh gives the address of the site that has the page. Without one there is no menu item.
pub fn spotify_page() -> Option<String> {
    option_env!("CALLIOPE_SITE").filter(|s| s.starts_with("https://")).map(|s| format!("{s}/spotify"))
}
pub const SPOTIFY_MENU: &str = "Find a Song on Spotify";
/// Spotify lets only five people on the app's list connect, so build-public.sh leaves the menu item out.
pub fn spotify() -> bool {
    option_env!("CALLIOPE_SPOTIFY") == Some("yes") && spotify_page().is_some()
}
static SAVING: LazyLock<Mutex<HashMap<String, PathBuf>>> = LazyLock::new(Default::default); // Where each download is going, by its address.

fn main() {
    check::read_arguments();
    tauri::Builder::default()
        .menu(menu)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "skydive" => skydive::open(app),
            "voice" => voice::open(app),
            "spotify" => {
                if let Some(page) = spotify_page() {
                    outside::open_link(&page)
                }
            }
            "full" => {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.set_fullscreen(!w.is_fullscreen().unwrap_or(false));
                }
            }
            _ => {}
        })
        .on_window_event(|window, event| {
            if window.label() == "main" && matches!(event, WindowEvent::Destroyed) {
                window.app_handle().exit(0)
            }
        })
        .on_web_content_process_terminate(|page| {
            let _ = page.reload();
        })
        .setup(|app| Ok(open(app)?))
        .run(tauri::generate_context!())
        .expect("Calliope could not start");
}

fn open(app: &mut App) -> tauri::Result<()> {
    voice::ready(app.handle());
    let checking = check::folder().is_some();
    if checking {
        app.set_activation_policy(tauri::ActivationPolicy::Accessory); // A check never takes the keyboard from the person using the Mac.
    }
    let page = app.path().resource_dir()?.join("Calliope.html");
    let mut window = WebviewWindowBuilder::new(app, "main", WebviewUrl::External("about:blank".parse().unwrap()))
        .title("Calliope")
        .inner_size(native::SIZE.0, native::SIZE.1)
        .min_inner_size(native::LEAST.0, native::LEAST.1)
        .center()
        .background_color(Color(23, 8, 10, 255))
        .focused(!checking)
        .visible(!checking) // native::unseen opens it for a check.
        .incognito(checking)
        .disable_drag_drop_handler() // The page takes a dropped picture itself.
        .initialization_script(PRINT)
        // Links stay out of the window: a web address opens in the usual browser.
        .on_navigation(|url| {
            let web = matches!(url.scheme(), "http" | "https" | "mailto");
            if web {
                outside::open_link(url.as_str());
            }
            !web
        })
        .on_download(|_, event| {
            saving(event);
            true
        })
        .on_page_load(|window, load| {
            if load.event() == PageLoadEvent::Finished && load.url().scheme() == "file" {
                loaded(window)
            }
        });
    if checking {
        window = window.initialization_script(check::MUTE);
        if check::pretend_old() {
            window = window.initialization_script("HTMLScriptElement.supports = undefined");
        }
    }
    let window = window.build()?;
    window.with_webview(move |view| native::start(&view, &page, !checking))
}

// An older Mac may not know how to load the page. Say so in plain words instead of showing an empty stage.
fn loaded(window: tauri::WebviewWindow) {
    let here = window.clone();
    let _ = window.eval_with_callback(CAN_RUN, move |answer| {
        if answer != "true" {
            outside::tell(
                "This Mac needs a newer macOS for Calliope.",
                "Everything still works in Chrome on this Mac, or on your phone.",
            );
        }
        if check::folder().is_some() {
            check::run(here.clone(), answer == "true");
        }
    });
}

// Saving goes to Downloads, under a name that is not taken, and is shown in Finder.
fn saving(event: DownloadEvent) {
    match event {
        DownloadEvent::Requested { url, destination } => {
            *destination = outside::free_place(destination);
            SAVING.lock().unwrap().insert(url.to_string(), destination.clone());
        }
        DownloadEvent::Finished { url, success, .. } => {
            let file = SAVING.lock().unwrap().remove(url.as_str()); // On its own line, so the list is free while a message waits.
            match file {
                Some(file) if success => outside::show_in_finder(&file),
                _ if success => {}
                _ => outside::tell(
                    "That did not save.",
                    "Check that this Mac has room, and that Calliope may use your Downloads folder in System Settings, Privacy & Security. Then try again.",
                ),
            }
        }
        _ => {}
    }
}

fn menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let line = || Item::separator(app);
    let menu = Menu::with_items(
        app,
        &[
            &Submenu::with_items(
                app,
                "Calliope",
                true,
                &[
                    &MenuItem::with_id(app, "voice", voice::MENU, true, None::<&str>)?,
                    &MenuItem::with_id(app, "skydive", skydive::MENU, true, None::<&str>)?,
                    &line()?,
                    &Item::hide(app, Some("Hide Calliope"))?,
                    &line()?,
                    &Item::quit(app, Some("Quit Calliope"))?,
                ],
            )?,
            &Submenu::with_items(
                app,
                "Edit",
                true,
                &[
                    &Item::undo(app, None)?,
                    &Item::redo(app, None)?,
                    &line()?,
                    &Item::cut(app, None)?,
                    &Item::copy(app, None)?,
                    &Item::paste(app, None)?,
                    &Item::select_all(app, None)?,
                ],
            )?,
            &Submenu::with_items(
                app,
                "Window",
                true,
                &[
                    &Item::close_window(app, Some("Close"))?,
                    &Item::minimize(app, None)?,
                    &MenuItem::with_id(app, "full", "Full Screen", true, Some("Cmd+F"))?,
                ],
            )?,
        ],
    )?;
    if let (true, Some(first)) = (spotify(), menu.items()?.first().and_then(|m| m.as_submenu().cloned())) {
        first.insert(&MenuItem::with_id(app, "spotify", SPOTIFY_MENU, true, None::<&str>)?, 2)?;
    }
    Ok(menu)
}
