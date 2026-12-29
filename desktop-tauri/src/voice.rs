// Kai's live voice on the person's own OpenAI or Azure key. The key is kept in the Mac's Keychain. The page never sees it:
// it sends its offer to connect, and this trades the offer for an answer, the way cloud/api does for the online copy.
use crate::{check, native, outside};
use security_framework::passwords;
use serde_json::{Value, json};
use std::{
    io::Write,
    process::{Command, Stdio},
    sync::{Mutex, OnceLock},
};
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder};

pub const MENU: &str = "Kai's Voice…";
const SIZE: (f64, f64) = (500.0, 610.0);
const OPENAI: &str = "https://api.openai.com";
const PLACE: (&str, &str) = ("Calliope", "Kai's voice"); // Its name in Keychain Access.
const PROFILES: &str = include_str!("../build/profiles.json"); // Who Kai is and what she can do, written by build.sh from cloud/profiles.mjs.
static APP: OnceLock<AppHandle> = OnceLock::new();
static IN_CHECK: Mutex<Option<String>> = Mutex::new(None); // A check never touches the Keychain.

#[derive(Clone, Debug, PartialEq)]
struct Own {
    service: String,
    endpoint: String,
    key: String,
    voice: String,
    mind: String,
}

impl Own {
    /// What was typed, tidied, or what is wrong with it in plain words. An empty key keeps the one already saved for the same address.
    fn typed(form: &Value, before: Option<&Own>, local: bool) -> Result<Own, &'static str> {
        let field = |name: &str| form[name].as_str().unwrap_or_default().trim().to_string();
        let service = field("service");
        let endpoint = match service.as_str() {
            "OpenAI" => OPENAI.into(),
            "Azure" => address(&field("endpoint"), local).ok_or("The endpoint should look like https://your-resource.openai.azure.com.")?,
            _ => return Err("Choose OpenAI or Azure."),
        };
        let mut key = field("key");
        if key.is_empty() {
            key = before.filter(|b| b.endpoint == endpoint).map(|b| b.key.clone()).ok_or("Paste your key first.")?;
        }
        if !key.chars().all(|c| c.is_ascii_graphic()) {
            return Err("That key has a space or an odd character in it. Copy it again.");
        }
        let (voice, mind) = (field("voice"), field("mind"));
        if voice.is_empty() || mind.is_empty() {
            return Err("Fill in both model names.");
        }
        Ok(Own { service, endpoint, key, voice, mind })
    }
    fn json(&self) -> Value {
        json!({ "service": self.service, "endpoint": self.endpoint, "key": self.key, "voice": self.voice, "mind": self.mind })
    }
    fn header(&self) -> String {
        match self.service.as_str() {
            "Azure" => format!("api-key: {}", self.key),
            _ => format!("Authorization: Bearer {}", self.key),
        }
    }
    fn address(&self, path: &str) -> String {
        let base = if self.service == "Azure" { "/openai/v1/" } else { "/v1/" };
        format!("{}{base}{path}", self.endpoint)
    }
}

/// Only the site itself, and only over https, so the key cannot be sent in the clear. A check may use a stand-in on this Mac.
fn address(typed: &str, local: bool) -> Option<String> {
    let url = Url::parse(typed).ok()?;
    let here = local && url.scheme() == "http" && url.host_str() == Some("127.0.0.1");
    let plain = url.username().is_empty() && url.password().is_none();
    (plain && url.host_str().is_some() && (url.scheme() == "https" || here)).then(|| url.origin().ascii_serialization())
}

fn saved() -> Option<Own> {
    let text = match check::folder() {
        Some(_) => IN_CHECK.lock().unwrap().clone()?,
        None => String::from_utf8(passwords::get_generic_password(PLACE.0, PLACE.1).ok()?).ok()?,
    };
    let v: Value = serde_json::from_str(&text).ok()?;
    let field = |name: &str| v[name].as_str().map(String::from);
    Some(Own { service: field("service")?, endpoint: field("endpoint")?, key: field("key")?, voice: field("voice")?, mind: field("mind")? })
}
fn keep(own: &Own) -> bool {
    let text = own.json().to_string();
    if check::instead("KEEP the key".into()) {
        *IN_CHECK.lock().unwrap() = Some(text);
        return true;
    }
    passwords::set_generic_password(PLACE.0, PLACE.1, text.as_bytes()).is_ok()
}
fn forget() -> bool {
    if check::instead("FORGET the key".into()) {
        *IN_CHECK.lock().unwrap() = None;
        return true;
    }
    passwords::delete_generic_password(PLACE.0, PLACE.1).is_ok() || saved().is_none()
}

/// Asks the service with the Mac's own curl. Everything goes in through its input, because anyone on this Mac can read a command line.
/// It follows no redirect, so the key goes nowhere else. Gives the status and the body, or nothing when there was no answer.
fn ask(own: &Own, path: &str, body: Option<&Value>) -> Option<(u16, String)> {
    let quoted = |s: &str| s.replace('\\', "\\\\").replace('"', "\\\"");
    let mut config = format!(
        "url = \"{}\"\nheader = \"{}\"\nheader = \"Content-Type: application/json\"\nproto = \"=https,http\"\nmax-time = 25\nsilent\nwrite-out = \"\\n%{{http_code}}\"\n",
        quoted(&own.address(path)),
        quoted(&own.header())
    );
    if let Some(body) = body {
        config += &format!("data-raw = \"{}\"\n", quoted(&body.to_string()));
    }
    let mut curl = Command::new("/usr/bin/curl")
        .args(["-q", "--config", "-"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .ok()?;
    curl.stdin.take()?.write_all(config.as_bytes()).ok()?;
    let out = String::from_utf8_lossy(&curl.wait_with_output().ok()?.stdout).into_owned();
    let (body, status) = out.rsplit_once('\n')?;
    status.parse().ok().filter(|s| *s > 0).map(|s| (s, body.to_string()))
}

/// Looks at the list of models, which starts no session. An error means the key cannot work. Otherwise it gives what to tell the person.
/// Some good keys may not read the list, so only a key the service does not know is refused.
fn look(own: &Own) -> Result<String, String> {
    let on = "Kai's voice is on. Tap her in Calliope, and talk.";
    match ask(own, "models", None) {
        None => Err("I could not reach that service. Check the internet and the endpoint.".into()),
        Some((401, _)) => Err(format!("{} did not accept that key.", own.service)),
        Some((404, _)) if own.service == "Azure" => Err("Nothing answers at that endpoint. Copy it again from Azure.".into()),
        Some((200, list)) if own.service == "OpenAI" => {
            let list: Value = serde_json::from_str(&list).unwrap_or_default();
            let has = |name: &str| list["data"].as_array().is_none_or(|l| l.iter().any(|m| m["id"] == name));
            Ok([&own.voice, &own.mind].into_iter().find(|m| !has(m)).map_or(on.into(), |m| format!("Saved, but your account does not list {m}. If Kai cannot connect, change that name.")))
        }
        Some(_) => Ok(on.into()),
    }
}

/// The same request cloud/api/src/connect.js makes.
fn request(own: &Own, sdp: &str) -> Value {
    let kai = &serde_json::from_str::<Value>(PROFILES).expect("build.sh wrote this")["kai"];
    json!({ "transport": { "type": "webrtc", "sdp": sdp }, "session": {
        "model": own.voice, "instructions": kai["voice"], "audio": { "output": { "voice": "marin" } },
        "delegation": { "type": "responses", "responses": {
            "model": own.mind, "instructions": kai["mind"], "reasoning": { "effort": "medium" }, "max_output_tokens": 1500,
            "tools": kai["tools"], "tool_choice": "auto", "parallel_tool_calls": true } } } })
}
fn connect(sdp: &str) -> Result<String, String> {
    let own = saved().ok_or("I need your key again. Open Kai's Voice in the Calliope menu.")?;
    match ask(&own, "live/sessions", Some(&request(&own, sdp))) {
        None => Err("I could not reach my voice service. The buttons still work.".into()),
        Some((200..=299, body)) => {
            let answer = serde_json::from_str::<Value>(&body).ok().and_then(|v| v["transport"]["sdp"].as_str().map(String::from));
            answer.ok_or("My voice service gave an answer I do not understand.".into())
        }
        Some((401 | 403, _)) => Err(format!("{} did not accept your key. Check Kai's Voice in the Calliope menu.", own.service)),
        Some((429, _)) => Err(format!("{} says your account is at its limit. Check your plan there.", own.service)),
        Some((400 | 404, _)) => Err("Your service does not know those model names. Check Kai's Voice in the Calliope menu.".into()),
        Some(_) => Err("My voice service is having trouble. The buttons still work.".into()),
    }
}

pub fn ready(app: &AppHandle) {
    let _ = APP.set(app.clone());
}

/// The menu item.
pub fn open(app: &AppHandle) {
    if let Err(problem) = card(app) {
        outside::tell("Kai's Voice did not open.", &problem.to_string());
    }
}
fn card(app: &AppHandle) -> tauri::Result<()> {
    if let Some(window) = app.get_webview_window("voice") {
        return window.set_focus();
    }
    let checking = check::folder().is_some();
    let window = WebviewWindowBuilder::new(app, "voice", WebviewUrl::External("about:blank".parse().unwrap()))
        .title("Kai's Voice")
        .inner_size(SIZE.0, SIZE.1)
        .resizable(false)
        .center()
        .focused(!checking)
        .visible(!checking)
        .incognito(true)
        .on_navigation(|url| url.as_str() == "about:blank")
        .build()?;
    window.with_webview(move |view| {
        native::below_title_bar(&view, SIZE);
        native::listen(&view, "voice");
        if checking {
            native::unseen(&view);
        }
        native::show(&view, include_str!("voice.html"));
    })
}

/// What the page or the card sent. The work is done beside the app, because the Keychain and the service can both take a while.
pub fn heard(text: String) {
    std::thread::spawn(move || {
        let (Some(app), Ok(m)) = (APP.get(), serde_json::from_str::<Value>(&text)) else { return };
        let run = |window: &str, script: String| {
            if let Some(w) = app.get_webview_window(window) {
                let _ = w.eval(script);
            }
        };
        let say = |text: &str| run("voice", format!("say({})", json!(text)));
        // The page looks for this when it starts, so it starts again.
        let again = |who: Option<&str>| {
            let mark = who.map_or("localStorage.removeItem('calliope.voice')".into(), |w| format!("localStorage.setItem('calliope.voice', {})", json!(w)));
            run("main", format!("{mark}; location.reload()"))
        };
        if let Some(sdp) = m["sdp"].as_str() {
            let answer = connect(sdp).map_or_else(|error| json!({ "error": error }), |sdp| json!({ "sdp": sdp }));
            run("main", format!("CALLIOPE_ANSWER({}, {answer})", m["id"].as_u64().unwrap_or(0)));
        } else if m["ready"] == true {
            let now = saved().map(|own| {
                let mut shown = own.json();
                shown.as_object_mut().unwrap().remove("key"); // The card says that there is one, and never shows it.
                shown
            });
            run("voice", format!("fill({})", json!(now)));
        } else if m["save"].is_object() {
            match Own::typed(&m["save"], saved().as_ref(), check::folder().is_some()) {
                Err(why) => say(why),
                Ok(own) => match look(&own) {
                    Err(why) => say(&why),
                    Ok(_) if !keep(&own) => say("This Mac's Keychain would not keep the key."),
                    Ok(good) => {
                        say(&good);
                        let mut shown = own.json();
                        shown.as_object_mut().unwrap().remove("key");
                        run("voice", format!("fill({shown})"));
                        again(Some(if own.service == "Azure" { "Microsoft" } else { "OpenAI" }));
                    }
                },
            }
        } else if m["remove"] == true {
            if forget() {
                again(None);
                run("voice", "document.getElementById('remove').hidden = true; fill(null); say('The key is gone from this Mac. Kai still works without it.')".into());
            } else {
                say("This Mac's Keychain would not remove the key.");
            }
        } else if m["close"] == true {
            if let Some(w) = app.get_webview_window("voice") {
                let _ = w.close();
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn form(service: &str, endpoint: &str, key: &str) -> Value {
        json!({ "service": service, "endpoint": endpoint, "key": key, "voice": "v", "mind": "m" })
    }
    #[test]
    fn a_key_only_goes_to_a_safe_address() {
        assert_eq!(address("https://a.openai.azure.com/openai/v1/?x=1", false).as_deref(), Some("https://a.openai.azure.com"));
        for bad in ["http://a.openai.azure.com", "a.openai.azure.com", "https://me:pw@a.com", "file:///etc", "http://127.0.0.1:1", ""] {
            assert_eq!(address(bad, false), None, "{bad}");
        }
        assert!(address("http://127.0.0.1:1", true).is_some());
        assert!(address("http://10.0.0.1:1", true).is_none());
    }
    #[test]
    fn a_saved_key_is_kept_only_for_its_own_address() {
        let one = Own::typed(&form("Azure", "https://a.com", " k1 "), None, false).unwrap();
        assert_eq!(one.key, "k1");
        assert_eq!(Own::typed(&form("Azure", "https://a.com/", ""), Some(&one), false).unwrap().key, "k1");
        assert!(Own::typed(&form("Azure", "https://b.com", ""), Some(&one), false).is_err());
        assert!(Own::typed(&form("OpenAI", "", ""), Some(&one), false).is_err());
        assert!(Own::typed(&form("OpenAI", "", "a\nb"), None, false).is_err());
    }
    #[test]
    fn each_service_gets_its_own_address_and_header() {
        let azure = Own::typed(&form("Azure", "https://a.com", "k"), None, false).unwrap();
        assert_eq!((azure.address("models"), azure.header()), ("https://a.com/openai/v1/models".into(), "api-key: k".into()));
        let open = Own::typed(&form("OpenAI", "https://evil.com", "k"), None, false).unwrap();
        assert_eq!((open.address("models"), open.header()), ("https://api.openai.com/v1/models".into(), "Authorization: Bearer k".into()));
    }
    #[test]
    fn kai_brings_her_tools() {
        let own = Own::typed(&form("OpenAI", "", "k"), None, false).unwrap();
        let r = request(&own, "v=0");
        assert!(r["session"]["delegation"]["responses"]["tools"].as_array().unwrap().len() > 20);
        assert!(!r.to_string().contains("\"k\""));
    }
    // Run by hand, because they reach outside this folder: cargo test -- --ignored
    #[test]
    #[ignore]
    fn openai_itself_refuses_a_made_up_key() {
        let own = Own::typed(&form("OpenAI", "", "sk-made-up-for-a-test"), None, false).unwrap();
        assert_eq!(look(&own), Err("OpenAI did not accept that key.".into()));
    }
    #[test]
    #[ignore]
    fn the_keychain_keeps_and_forgets() {
        let (service, account) = ("Calliope test", "made up");
        passwords::set_generic_password(service, account, b"one").unwrap();
        passwords::set_generic_password(service, account, b"two").unwrap();
        assert_eq!(passwords::get_generic_password(service, account).unwrap(), b"two");
        passwords::delete_generic_password(service, account).unwrap();
        assert!(passwords::get_generic_password(service, account).is_err());
    }
}
