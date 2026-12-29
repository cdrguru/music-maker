// Sing with Skydive. Skydive is OpenAI's own helper, inside OpenAI's ChatGPT app. Nothing of it is in here.
// OpenAI documents no way for another program to start it, so this opens ChatGPT and shows the person how to start it.
use crate::{check, native, outside};
use objc2_app_kit::NSWorkspace;
use objc2_foundation::{NSProcessInfo, NSString};
use std::path::PathBuf;
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder};

pub const MENU: &str = "Sing with Skydive";
pub const ASK: &str = "In Calliope, play Silent Night and turn the drums off.";
pub const DOWNLOAD: &str = "https://chatgpt.com/download/"; // The address OpenAI's own setup guide gives.
const CHATGPT: &str = "com.openai.codex"; // The ChatGPT app that has Skydive. The older ChatGPT Classic does not.
const SIZE: (f64, f64) = (430.0, 460.0);
const NEEDS: isize = 26; // The first macOS that Skydive runs on.

pub enum Now {
    Ready(PathBuf),
    NoChatGpt,
    OldMac,
}
impl Now {
    pub fn name(&self) -> &'static str {
        match self {
            Now::Ready(_) => "ready",
            Now::NoChatGpt => "missing",
            Now::OldMac => "old",
        }
    }
}

pub fn now() -> Now {
    let version = NSProcessInfo::processInfo().operatingSystemVersion().majorVersion;
    if version < NEEDS {
        return Now::OldMac;
    }
    let app = NSWorkspace::sharedWorkspace().URLForApplicationWithBundleIdentifier(&NSString::from_str(CHATGPT));
    match app.and_then(|url| url.path()) {
        Some(path) => Now::Ready(path.to_string().into()),
        None => Now::NoChatGpt,
    }
}

/// The menu item.
pub fn open(app: &AppHandle) {
    let now = now();
    if let Now::Ready(path) = &now {
        outside::open_app(path);
    }
    if let Err(problem) = card(app, &now) {
        outside::tell("Skydive's card did not open.", &problem.to_string());
    }
}

/// The card stays in front of ChatGPT, so the steps can be read while they are followed.
pub fn card(app: &AppHandle, now: &Now) -> tauri::Result<()> {
    let page = include_str!("skydive.html").replace("STATE", now.name()).replace("REQUEST", ASK);
    let window = match app.get_webview_window("skydive") {
        Some(window) => window,
        None => {
            let (wide, high) = SIZE;
            let here = app.clone();
            let mut card = WebviewWindowBuilder::new(app, "skydive", WebviewUrl::External("about:blank".parse().unwrap()))
                .title(MENU)
                .inner_size(wide, high)
                .resizable(false)
                .always_on_top(true)
                .focused(false)
                .visible(check::folder().is_none())
                .incognito(true)
                .on_navigation(move |url| pressed(&here, url));
            // The top right corner, clear of Skydive's button at the bottom left of ChatGPT.
            if let Some(screen) = app.primary_monitor()? {
                let size = screen.size().to_logical::<f64>(screen.scale_factor());
                card = card.position((size.width - wide - 24.0).max(0.0), 60.0);
            }
            card.build()?
        }
    };
    window.with_webview(move |view| {
        native::below_title_bar(&view, SIZE);
        if check::folder().is_some() {
            native::unseen(&view);
        }
        unsafe { native::view(&view).loadHTMLString_baseURL(&NSString::from_str(&page), None) };
    })
}

// The card's buttons are links that only this app understands.
fn pressed(app: &AppHandle, url: &Url) -> bool {
    match url.as_str() {
        "calliope:copy" => {
            outside::copy(ASK);
            if let Some(card) = app.get_webview_window("skydive") {
                let _ = card.eval("document.getElementById('copy').textContent = 'Copied'");
            }
        }
        "calliope:download" => outside::open_link(DOWNLOAD),
        "calliope:close" => {
            if let Some(card) = app.get_webview_window("skydive") {
                let _ = card.close();
            }
        }
        "about:blank" => return true,
        _ => {}
    }
    false
}
