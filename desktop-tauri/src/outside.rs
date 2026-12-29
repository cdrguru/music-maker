// Everything the app does outside its own window goes through here: links, other apps, the clipboard, Finder and messages.
// During a check nothing leaves. Each one is written down instead, so the check can read what would have happened.
use crate::check;
use block2::RcBlock;
use objc2::MainThreadMarker;
use objc2_app_kit::{
    NSAlert, NSAlertFirstButtonReturn, NSPasteboard, NSPasteboardTypeString, NSRunningApplication, NSWorkspace,
    NSWorkspaceOpenConfiguration,
};
use objc2_foundation::{NSArray, NSError, NSString, NSURL};
use std::path::{Path, PathBuf};

pub fn open_link(url: &str) {
    if check::instead(format!("LINK {url}")) {
        return;
    }
    if let Some(url) = NSURL::URLWithString(&NSString::from_str(url)) {
        NSWorkspace::sharedWorkspace().openURL(&url);
    }
}

pub fn open_app(path: &Path) {
    if check::instead(format!("APP {}", path.display())) {
        return;
    }
    let done = RcBlock::new(|_: *mut NSRunningApplication, error: *mut NSError| {
        if !error.is_null() {
            eprintln!("That app did not open: {}", unsafe { &*error }.localizedDescription());
        }
    });
    NSWorkspace::sharedWorkspace().openApplicationAtURL_configuration_completionHandler(
        &file_url(path),
        &NSWorkspaceOpenConfiguration::configuration(),
        Some(&done),
    );
}

pub fn copy(text: &str) {
    if check::instead(format!("COPY {text}")) {
        return;
    }
    let board = NSPasteboard::generalPasteboard();
    board.clearContents();
    board.setString_forType(&NSString::from_str(text), unsafe { NSPasteboardTypeString });
}

pub fn show_in_finder(file: &Path) {
    if check::instead(format!("SAVED {}", file.display())) {
        return;
    }
    NSWorkspace::sharedWorkspace().activateFileViewerSelectingURLs(&NSArray::from_retained_slice(&[file_url(file)]));
}

pub fn tell(title: &str, text: &str) {
    message(title, text, false);
}
/// A message box. With `ask` it has OK and Cancel, and the answer is whether the person chose OK.
pub fn message(title: &str, text: &str, ask: bool) -> bool {
    if check::instead(format!("TOLD {title} {text}")) {
        return true;
    }
    let Some(main) = MainThreadMarker::new() else { return false };
    let alert = NSAlert::new(main);
    alert.setMessageText(&NSString::from_str(title));
    alert.setInformativeText(&NSString::from_str(text));
    if ask {
        alert.addButtonWithTitle(&NSString::from_str("OK"));
        alert.addButtonWithTitle(&NSString::from_str("Cancel"));
    }
    let answer = alert.runModal();
    !ask || answer == NSAlertFirstButtonReturn
}

pub fn file_url(path: &Path) -> objc2::rc::Retained<NSURL> {
    NSURL::fileURLWithPath(&NSString::from_str(&path.to_string_lossy()))
}

/// Where a download goes. Tauri offers a place in Downloads, and when the name is taken it writes "(1)" at the first dot of the name.
/// This goes back to the name the page asked for, and counts the way the Swift app does: "Song 2.m4a".
pub fn free_place(offered: &Path) -> PathBuf {
    let folder = check::folder().or(offered.parent()).unwrap_or(Path::new("/"));
    let name = offered.file_name().unwrap_or_default().to_string_lossy();
    let asked = asked_for(&name).filter(|n| offered.with_file_name(n).exists());
    free_name(folder, asked.as_deref().unwrap_or(&name))
}
fn asked_for(name: &str) -> Option<String> {
    let (start, rest) = name.split_once('.').map_or((name, String::new()), |(a, b)| (a, format!(".{b}")));
    let (stem, count) = start.strip_suffix(')')?.rsplit_once(" (")?;
    count.parse::<u32>().ok()?;
    Some(format!("{stem}{rest}"))
}
fn free_name(folder: &Path, name: &str) -> PathBuf {
    let (stem, end) = match name.rsplit_once('.') {
        Some((stem, end)) if !stem.is_empty() => (stem, format!(".{end}")),
        _ => (name, String::new()),
    };
    let mut place = folder.join(name);
    let mut count = 2;
    while place.exists() {
        place = folder.join(format!("{stem} {count}{end}"));
        count += 1;
    }
    place
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_taken_name_gets_a_number_before_its_ending() {
        let folder = std::env::temp_dir().join(format!("calliope-names-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        let named = |n: &str| free_place(&folder.join(n)).file_name().unwrap().to_string_lossy().into_owned();
        assert_eq!(named("St. Nick.m4a"), "St. Nick.m4a");
        std::fs::write(folder.join("St. Nick.m4a"), "").unwrap();
        assert_eq!(named("St. Nick.m4a"), "St. Nick 2.m4a");
        assert_eq!(named("St (1). Nick.m4a"), "St. Nick 2.m4a"); // What Tauri offers when the name is taken.
        std::fs::write(folder.join("St. Nick 2.m4a"), "").unwrap();
        assert_eq!(named("St (1). Nick.m4a"), "St. Nick 3.m4a");
        assert_eq!(named("Take (1).m4a"), "Take (1).m4a"); // The page's own name, with no Take.m4a beside it.
        assert_eq!(named("card"), "card");
        std::fs::remove_dir_all(&folder).unwrap();
    }
}
