// Calliope --check <folder>: opens the curtain, plays a song with the speakers held at zero, reads the sound, saves pictures, a file and a printed page, and quits.
// Its windows are never seen and never take the keyboard or the mouse: see native::unseen.
// It also chooses Sing with Skydive from the menu. Nothing is opened, copied or changed outside the folder: see outside.rs.
// --pretend-old, after the folder, checks the message for a macOS that is too old.
use crate::{native, outside, skydive, voice};
use block2::RcBlock;
use objc2::{AnyThread, MainThreadMarker, runtime::AnyObject};
use objc2_app_kit::{NSApplication, NSBitmapImageFileType, NSBitmapImageRep, NSImage};
use objc2_foundation::{NSDictionary, NSError, NSString};
use objc2_web_kit::WKContentWorld;
use std::{
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock, mpsc},
    thread::sleep,
    time::{Duration, Instant},
};
use tauri::{Manager, WebviewWindow};

pub const PAPER: &str = "sheet.pdf";
static FOLDER: OnceLock<Option<PathBuf>> = OnceLock::new();
static WOULD: Mutex<Vec<String>> = Mutex::new(Vec::new());

pub fn read_arguments() {
    let mut rest = std::env::args().skip_while(|a| a != "--check").skip(1);
    let asked = std::env::args().any(|a| a == "--check");
    let folder = PathBuf::from(rest.next().unwrap_or_else(|| ".".into()));
    let _ = FOLDER.set(asked.then(|| std::path::absolute(&folder).unwrap_or(folder)));
}
pub fn folder() -> Option<&'static Path> {
    FOLDER.get()?.as_deref()
}
pub fn pretend_old() -> bool {
    std::env::args().any(|a| a == "--pretend-old")
}
/// In a check, writes down what the app was about to do outside its window, and answers true so it is not done.
pub fn instead(what: String) -> bool {
    if folder().is_none() {
        return false;
    }
    println!("WOULD {what}");
    WOULD.lock().unwrap().push(what);
    true
}

pub const MUTE: &str = "window.checkErrors = []; { const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { this.muted = true; return play.call(this) } } addEventListener('error', (e) => checkErrors.push(e.message)); addEventListener('unhandledrejection', (e) => checkErrors.push(String(e.reason)))
{ const real = AudioNode.prototype.connect, outs = new Map(); AudioNode.prototype.connect = function (to, ...rest) {
  if (!(to instanceof AudioDestinationNode) || !(to.context instanceof AudioContext)) return real.call(this, to, ...rest)
  let g = outs.get(to.context); if (!g) { g = to.context.createGain(); g.gain.value = 0; real.call(g, to); outs.set(to.context, g) } real.call(this, g, ...rest); return to } }";

const SING: &str = "
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f) => { for (let i = 0; i < 100; i++) { if (f()) return true; await wait(100) } return false }
await until(() => window.parlor); document.querySelector('#cover button:last-of-type').click()
const running = await until(() => parlor.engine.ctx?.state === 'running'); await until(() => document.getElementById('cover').hidden)
await parlor.room.sing('Silent Night'); let peak = 0; for (let i = 0; i < 40; i++) { await wait(100); peak = Math.max(peak, parlor.engine.level('master')) }
const playing = parlor.room.playing, words = document.getElementById('s-words').innerText.slice(0, 80)
parlor.room.stop(); await wait(1500); const after = parlor.engine.level('master')
return JSON.stringify({ running, playing, peak, after, words, listens: !!(window.SpeechRecognition ?? window.webkitSpeechRecognition), microphone: !!navigator.mediaDevices?.getUserMedia, midi: !!navigator.requestMIDIAccess, errors: checkErrors, agent: navigator.userAgent })";

const LEAVE: &str = "
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), press = (o) => { const a = Object.assign(document.createElement('a'), o); document.body.append(a); a.click(); a.remove() }
press({ href: URL.createObjectURL(new Blob(['saved'], { type: 'text/plain' })), download: 'calliope-check.txt' }); await wait(800)
press({ href: 'https://example.com/calliope-check', target: '_blank' }); await wait(300)
const yes = confirm('calliope-check'); alert('calliope-check')
document.getElementById('s-sheet').click(); await wait(1000); document.getElementById('s-print').click(); await wait(300)
return JSON.stringify({ yes, printed: !!document.getElementById('print'), view: document.getElementById('sing').className, said: document.getElementById('s-say').innerText, errors: checkErrors })";

// A tone stands in for the microphone, so nobody is asked and nothing in the room is heard. The stand-in answers with a tone of its own and one request, to bring in the drums.
const TALK: &str = "
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f) => { for (let i = 0; i < 100; i++) { if (f()) return true; await wait(100) } return false }
document.querySelector('#cover button').click(); await until(() => parlor.engine.ctx?.state === 'running'); await until(() => document.getElementById('cover').hidden)
MediaDevices.prototype.getUserMedia = async () => { const c = parlor.engine.ctx, o = c.createOscillator(), d = c.createMediaStreamDestination(); o.connect(d); o.start(); return d.stream }
let pc; const Real = RTCPeerConnection; globalThis.RTCPeerConnection = class extends Real { constructor(...a) { super(...a); pc = this } }
await parlor.room.sing('Silent Night'); await until(() => parlor.room.playing); await parlor.mate.send('stop the drums'); const before = parlor.room.band.some((t) => t.id === 'drums')
document.getElementById('s-kai').click(); await wait(300); const asked = document.getElementById('ask-mic').innerText; document.querySelector('#ask-mic button.on')?.click()
const connected = await until(() => pc?.connectionState === 'connected'); let heard = 0
for (let i = 0; i < 40; i++) { await wait(100); for (const r of pc?.getReceivers() ?? []) heard = Math.max(heard, r.getSynchronizationSources?.()[0]?.audioLevel ?? 0) }
const drums = !before && parlor.room.band.some((t) => t.id === 'drums'), said = document.getElementById('s-say').innerText; document.getElementById('s-kai').click(); await wait(600); parlor.room.stop()
return JSON.stringify({ connected, heard, before, drums, asked, said, closed: pc?.connectionState === 'closed' })";

pub fn run(window: WebviewWindow, can_run: bool) {
    static ONCE: OnceLock<()> = OnceLock::new(); // The page starts again when Kai's voice is turned on.
    if ONCE.set(()).is_err() {
        return;
    }
    std::thread::spawn(|| {
        sleep(Duration::from_secs(120));
        println!("FAILED: took too long");
        std::process::exit(1)
    });
    std::thread::spawn(move || {
        let here = window.clone();
        let failed = steps(&window, can_run, folder().unwrap());
        for what in &failed {
            println!("FAILED: {what}");
        }
        if !failed.is_empty() {
            println!("NOT PASSED");
            std::process::exit(1)
        }
        println!("PASSED. Closing the window, which should quit the app.");
        let _ = window.run_on_main_thread(move || drop(here.close()));
        sleep(Duration::from_secs(10));
        println!("FAILED: the app did not quit with its window");
        std::process::exit(1)
    });
}

// Runs beside the app, so it can wait for one step before it starts the next.
fn steps(window: &WebviewWindow, can_run: bool, folder: &Path) -> Vec<&'static str> {
    let mut failed = Vec::new();
    let mut expect = |ok: bool, what| {
        if !ok {
            failed.push(what)
        }
    };
    if pretend_old() {
        expect(
            !can_run && would("TOLD This Mac needs a newer macOS"),
            "the message for an older macOS",
        );
        return failed;
    }
    expect(can_run, "this macOS can run the page");
    let _ = std::fs::remove_file(folder.join(PAPER)); // An earlier check's page must not pass for this one's.

    let (tell, hear) = mpsc::channel();
    let _ = window.with_webview(move |platform| tell.send(native::height(&platform)).unwrap_or_default());
    let tall = hear.recv_timeout(Duration::from_secs(10)).unwrap_or_default();
    let page = js(window, "return JSON.stringify([innerHeight, document.visibilityState])");
    println!("HEIGHT view {tall}, page {page}");
    expect(page[0].as_f64() == Some(tall), "the page fills its window");
    expect(page[1] == "visible", "the page is drawing, though nobody can see it");

    let song = js(window, SING);
    println!("SONG {song}");
    expect(song["running"] == true && song["playing"] == true, "the song plays");
    expect(song["peak"].as_f64().unwrap_or(0.0) > 0.001, "the song makes a sound");
    expect(song["after"].as_f64().unwrap_or(1.0) < 0.001, "Stop is silent");
    expect(song["words"].as_str().is_some_and(|w| !w.is_empty()), "the words are on the screen");
    expect(song["listens"] == true && song["microphone"] == true, "the page can listen");
    expect(picture(window, &folder.join("desktop.png")), "a picture of the window");

    let left = js(window, LEAVE);
    println!("LEAVE {left}");
    expect(saved(), "saving a file");
    expect(would("LINK https://example.com/calliope-check"), "a link goes to the browser");
    expect(left["yes"] == true && would("TOLD Calliope calliope-check"), "message boxes");
    expect(
        left["printed"] == true && until(|| pdf(&folder.join(PAPER))) && sheet(folder),
        "printing",
    );
    expect(left["errors"].as_array().is_some_and(Vec::is_empty), "no errors in the page");

    // The real menu item, chosen the way a person's click chooses it.
    let app = window.app_handle();
    choose(app, skydive::MENU);
    expect(
        until(|| app.get_webview_window("skydive").is_some()),
        "Sing with Skydive opens its card",
    );
    let Some(card) = app.get_webview_window("skydive") else {
        return failed;
    };
    let shown = |state: &str| until(|| js(&card, "return JSON.stringify(document.documentElement.className)") == state);
    let press = |what: &str| {
        js(
            &card,
            &format!("document.querySelector(`#${{document.documentElement.className}} a[href='calliope:{what}']`).click(); return '1'"),
        )
    };
    let now = skydive::now();
    println!("CARD {}", now.name());
    expect(shown(now.name()), "the card for this Mac");
    expect(
        would("APP ") == matches!(now, skydive::Now::Ready(_)),
        "ChatGPT is opened only when it is here",
    );
    let _ = skydive::card(app, &skydive::Now::Ready(PathBuf::new()));
    expect(
        shown("ready") && picture(&card, &folder.join("skydive.png")),
        "the card with ChatGPT",
    );
    press("copy");
    expect(until(|| would(&format!("COPY {}", skydive::ASK))), "Copy the request");
    let _ = skydive::card(app, &skydive::Now::NoChatGpt);
    expect(
        shown("missing") && picture(&card, &folder.join("skydive-missing.png")),
        "the card with no ChatGPT",
    );
    press("download");
    expect(
        until(|| would(&format!("LINK {}", skydive::DOWNLOAD))),
        "the way to OpenAI's download page",
    );
    let _ = skydive::card(app, &skydive::Now::OldMac);
    expect(
        shown("old") && picture(&card, &folder.join("skydive-old.png")),
        "the card on an older macOS",
    );
    press("close");
    expect(until(|| app.get_webview_window("skydive").is_none()), "Close");

    choose(app, crate::SPOTIFY_MENU);
    sleep(Duration::from_millis(500));
    println!("SPOTIFY in the menu: {}", crate::spotify());
    expect(
        would(&format!("LINK {}", crate::spotify_page().unwrap_or_default())) == crate::spotify(),
        "Find a Song on Spotify opens its page in the browser, or is not in the public app",
    );

    choose(app, voice::MENU);
    expect(until(|| app.get_webview_window("voice").is_some()), "Kai's Voice opens its card");
    let Some(card) = app.get_webview_window("voice") else {
        return failed;
    };
    let said = |text: &str| until(|| js(&card, "return JSON.stringify(document.getElementById('said')?.textContent ?? '')").as_str().is_some_and(|s| s.contains(text)));
    let fill = |endpoint: &str, key: &str| {
        let script = format!("const $ = (i) => document.getElementById(i); $('service').value = 'Azure'; $('service').onchange(); $('endpoint').value = '{endpoint}'; $('key').value = '{key}'; $('voice').value = 'talks'; $('mind').value = 'thinks'; $('save').click(); return '1'");
        js(&card, &script);
    };
    expect(until(|| js(&card, "return JSON.stringify(!!window.fill)") == true), "the card is ready");
    expect(picture(&card, &folder.join("voice.png")), "a picture of Kai's Voice");
    fill("http://example.com", "k");
    expect(said("should look like https://"), "an address that is not safe is refused");
    expect(js(window, "return JSON.stringify(parlor.engine.ctx !== undefined && !globalThis.CALLIOPE_LIVE)") == true, "no live voice without a key");
    // A stand-in for the service, on this Mac: tests/browser/voice-stand-in.mjs. Without it, the check stops here.
    if let Ok(stand_in) = std::env::var("CALLIOPE_VOICE_STAND_IN") {
        fill(&stand_in, "wrong");
        expect(said("did not accept"), "a wrong key is refused");
        expect(!would("KEEP"), "a wrong key is not kept");
        fill(&stand_in, "right-key");
        expect(said("voice is on") && would("KEEP the key"), "a right key is kept");
        expect(js(&card, "return JSON.stringify(document.getElementById('key').value === '' && !document.documentElement.outerHTML.includes('right-key'))") == true, "the card does not show the key again");
        expect(until(|| js(window, "return JSON.stringify(!!(globalThis.CALLIOPE_LIVE && globalThis.parlor))") == true), "the page starts again with a live Kai");
        expect(picture(&card, &folder.join("voice-on.png")), "a picture with the key saved");
        let talk = js(window, TALK);
        println!("TALK {talk}");
        expect(talk["asked"].as_str().is_some_and(|a| a.contains("a voice service at Microsoft")), "Kai asks before the microphone is on, and names the company");
        expect(talk["connected"] == true, "Kai connects");
        expect(talk["closed"] == true, "a second tap ends it");
        expect(talk["drums"] == true, "Kai works the band");
        expect(talk["heard"].as_f64().unwrap_or(0.0) > 0.0, "Kai's voice arrives");
        js(&card, "document.getElementById('remove').click(); return '1'");
        expect(said("gone from this Mac") && would("FORGET the key"), "Remove key");
        expect(until(|| js(window, "return JSON.stringify(!!globalThis.parlor && !globalThis.CALLIOPE_LIVE)") == true), "the page goes back to the Kai who needs no key");
    } else {
        println!("NOT RUN: a conversation, because CALLIOPE_VOICE_STAND_IN is not set");
    }
    js(&card, "document.getElementById('close').click(); return '1'");
    expect(until(|| app.get_webview_window("voice").is_none()), "Close, on Kai's Voice");
    failed
}

fn choose(app: &tauri::AppHandle, item: &'static str) {
    let _ = app.run_on_main_thread(move || {
        let bar = MainThreadMarker::new().and_then(|main| NSApplication::sharedApplication(main).mainMenu());
        let Some(menu) = bar.and_then(|bar| bar.itemAtIndex(0)).and_then(|first| first.submenu()) else {
            return;
        };
        let at = menu.indexOfItemWithTitle(&NSString::from_str(item));
        if at >= 0 {
            menu.performActionForItemAtIndex(at);
        }
    });
}

fn would(what: &str) -> bool {
    WOULD.lock().unwrap().iter().any(|w| w.starts_with(what))
}
fn until(mut ready: impl FnMut() -> bool) -> bool {
    let end = Instant::now() + Duration::from_secs(10);
    while Instant::now() < end {
        if ready() {
            return true;
        }
        sleep(Duration::from_millis(100));
    }
    false
}
fn saved() -> bool {
    let list = WOULD.lock().unwrap();
    let file = list.iter().find_map(|w| w.strip_prefix("SAVED "));
    file.is_some_and(|f| std::fs::read_to_string(f).is_ok_and(|text| text == "saved"))
}
fn pdf(file: &Path) -> bool {
    std::fs::read(file).is_ok_and(|data| data.starts_with(b"%PDF") && data.len() > 2000)
}

// The printed page as a picture, so a blank one does not pass.
fn sheet(folder: &Path) -> bool {
    let paper = NSImage::initWithContentsOfURL(NSImage::alloc(), &outside::file_url(&folder.join(PAPER)));
    paper.is_some_and(|paper| write(&paper, &folder.join("sheet.png")))
}

/// Runs a script that returns JSON, and waits for it. A script that fails answers with its error.
fn js(window: &WebviewWindow, script: &str) -> serde_json::Value {
    let (tell, hear) = mpsc::channel();
    let script = script.to_string();
    let _ = window.with_webview(move |platform| {
        let done = RcBlock::new(move |value: *mut AnyObject, error: *mut NSError| {
            let text = unsafe { value.as_ref() }
                .and_then(|v| v.downcast_ref::<NSString>())
                .map(|v| v.to_string());
            let problem = unsafe { error.as_ref() }.map(|e| format!("{} {:?}", e.localizedDescription(), e.userInfo()));
            let _ = tell.send(text.ok_or(problem.unwrap_or_default()));
        });
        unsafe {
            native::view(&platform).callAsyncJavaScript_arguments_inFrame_inContentWorld_completionHandler(
                &NSString::from_str(&script),
                None,
                None,
                &WKContentWorld::pageWorld(MainThreadMarker::new().unwrap()),
                Some(&done),
            )
        }
    });
    match hear.recv_timeout(Duration::from_secs(45)) {
        Ok(Ok(text)) => serde_json::from_str(&text).unwrap_or_default(),
        Ok(Err(problem)) => serde_json::json!({ "problem": problem }),
        Err(_) => serde_json::json!({ "problem": "no answer" }),
    }
}

/// Saves what a window shows. False when WebKit gives no picture, or one with nothing drawn on it.
fn picture(window: &WebviewWindow, file: &Path) -> bool {
    sleep(Duration::from_millis(500));
    let (tell, hear) = mpsc::channel();
    let to = file.to_path_buf();
    let _ = window.with_webview(move |platform| {
        let done = RcBlock::new(move |image: *mut NSImage, _: *mut NSError| {
            let _ = tell.send(unsafe { image.as_ref() }.is_some_and(|image| write(image, &to)));
        });
        unsafe { native::view(&platform).takeSnapshotWithConfiguration_completionHandler(None, &done) }
    });
    hear.recv_timeout(Duration::from_secs(20)).unwrap_or(false)
}
fn write(image: &NSImage, file: &Path) -> bool {
    let Some(bitmap) = image
        .TIFFRepresentation()
        .and_then(|data| NSBitmapImageRep::initWithData(NSBitmapImageRep::alloc(), &data))
    else {
        return false;
    };
    let png = unsafe { bitmap.representationUsingType_properties(NSBitmapImageFileType::PNG, &NSDictionary::new()) };
    let (wide, high) = (bitmap.pixelsWide(), bitmap.pixelsHigh());
    let mut colours = std::collections::HashSet::new();
    for (x, y) in (0..150).flat_map(|x| (0..150).map(move |y| (x * wide / 150, y * high / 150))) {
        if let Some(c) = bitmap.colorAtX_y(x, y) {
            colours.insert([c.redComponent(), c.greenComponent(), c.blueComponent(), c.alphaComponent()].map(|v| (v * 255.0) as u8));
        }
    }
    println!("PICTURE {} {wide}x{high}, {} colours", file.display(), colours.len());
    colours.len() > 2 && png.is_some_and(|data| data.writeToURL_atomically(&outside::file_url(file), true))
}

#[cfg(test)]
mod tests {
    use super::*;

    // One page, 612 by 792, with these marks on it.
    fn paper(marks: &str) -> Vec<u8> {
        let parts = [
            "<</Type/Catalog/Pages 2 0 R>>".into(),
            "<</Type/Pages/Kids[3 0 R]/Count 1>>".into(),
            "<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R>>".into(),
            format!("<</Length {}>>stream\n{marks}\nendstream", marks.len()),
        ];
        let (mut pdf, mut places) = (String::from("%PDF-1.4\n"), String::new());
        for (i, part) in parts.iter().enumerate() {
            places += &format!("{:010} 00000 n \n", pdf.len());
            pdf += &format!("{} 0 obj{part}endobj\n", i + 1);
        }
        let start = pdf.len();
        pdf += &format!("xref\n0 5\n0000000000 65535 f \n{places}trailer<</Size 5/Root 1 0 R>>\nstartxref\n{start}\n%%EOF");
        pdf.into_bytes()
    }

    #[test]
    fn a_blank_printed_page_does_not_pass() {
        let folder = std::env::temp_dir().join(format!("calliope-paper-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(folder.join(PAPER), paper("")).unwrap();
        assert!(!sheet(&folder));
        std::fs::write(folder.join(PAPER), paper("0 g 100 100 300 300 re f 1 0 0 rg 200 200 90 90 re f")).unwrap();
        assert!(sheet(&folder));
        std::fs::remove_dir_all(&folder).unwrap();
    }
}
