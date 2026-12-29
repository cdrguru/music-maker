// What a page cannot do by itself and Tauri has no call for: message boxes, choosing a file, the microphone question, printing and remembering the window.
use crate::{check, outside, voice};
use block2::DynBlock;
use objc2::{
    MainThreadMarker, MainThreadOnly, define_class, msg_send,
    rc::Retained,
    runtime::{Bool, NSObject, NSObjectProtocol, ProtocolObject},
    sel,
};
use objc2_app_kit::{
    NSModalResponse, NSModalResponseOK, NSOpenPanel, NSPrintInfo, NSPrintJobSavingURL, NSPrintSaveJob, NSPrintingPaginationMode, NSWindow,
    NSWindowStyleMask,
};
use objc2_foundation::{NSArray, NSCopying, NSPoint, NSRect, NSSize, NSString, NSURL};
use objc2_web_kit::{
    WKFrameInfo, WKMediaCaptureType, WKOpenPanelParameters, WKPermissionDecision, WKScriptMessage, WKScriptMessageHandler,
    WKSecurityOrigin, WKUIDelegate, WKUserContentController, WKWebView,
};
use std::{cell::RefCell, path::Path, ptr::null_mut};
use tauri::webview::PlatformWebview;

pub const SIZE: (f64, f64) = (1280.0, 860.0);
pub const LEAST: (f64, f64) = (390.0, 640.0);
thread_local! { static HELPER: RefCell<Option<Retained<Helper>>> = const { RefCell::new(None) }; } // WebKit does not keep it, so this does.

pub fn view(of: &PlatformWebview) -> &WKWebView {
    unsafe { &*of.inner().cast() }
}

fn frame(of: &PlatformWebview) -> &NSWindow {
    unsafe { &*of.ns_window().cast() }
}

/// How tall the window's view is. The page should be laid out to exactly this, or a strip of it is hidden or empty.
pub fn height(platform: &PlatformWebview) -> f64 {
    view(platform).frame().size.height
}

/// Tauri runs its page up underneath the title bar. This ends it below the title bar, so the page gets the whole size it was given.
pub fn below_title_bar(platform: &PlatformWebview, (wide, high): (f64, f64)) {
    let window = frame(platform);
    window.setStyleMask(window.styleMask() & !NSWindowStyleMask::FullSizeContentView);
    window.setContentSize(NSSize::new(wide, high));
    window.makeFirstResponder(Some(view(platform)));
}

/// A check's windows are open but never seen: clear as glass, behind everything, and never given the keyboard or the mouse.
/// WebKit stops drawing a page nobody can see, so it is told not to look. The check asks the page whether it was drawing.
pub fn unseen(platform: &PlatformWebview) {
    let web = view(platform);
    let look = sel!(_setWindowOcclusionDetectionEnabled:); // Not a public call, so it is made only if it is there, and only in a check.
    if web.respondsToSelector(look) {
        let _: () = unsafe { msg_send![web, _setWindowOcclusionDetectionEnabled: false] };
    }
    let window = frame(platform);
    window.setAlphaValue(0.0);
    window.setIgnoresMouseEvents(true);
    window.orderBack(None);
}

pub fn start(platform: &PlatformWebview, page: &Path, remember: bool) {
    below_title_bar(platform, SIZE);
    frame(platform).setContentMinSize(NSSize::new(LEAST.0, LEAST.1));
    frame(platform).center();
    let web = view(platform);
    let main = MainThreadMarker::new().expect("the window opens on the main thread");
    let helper: Retained<Helper> = unsafe { msg_send![Helper::alloc(main), init] };
    unsafe {
        web.setUIDelegate(Some(ProtocolObject::from_ref(&*helper)));
        web.configuration()
            .userContentController()
            .addScriptMessageHandler_name(ProtocolObject::from_ref(&*helper), &NSString::from_str("print"));
    }
    HELPER.set(Some(helper));
    listen(platform, "voice");
    if remember {
        frame(platform).setFrameAutosaveName(&NSString::from_str("Calliope"));
    }
    if check::folder().is_some() {
        unseen(platform);
    }
    let folder = page.parent().unwrap_or(page);
    unsafe { web.loadFileURL_allowingReadAccessToURL(&outside::file_url(page), &outside::file_url(folder)) };
}

/// Lets a page of ours send this app messages under a name. See didReceiveScriptMessage below.
pub fn listen(platform: &PlatformWebview, name: &str) {
    HELPER.with_borrow(|helper| {
        if let Some(helper) = helper {
            let pages = unsafe { view(platform).configuration().userContentController() };
            unsafe { pages.addScriptMessageHandler_name(ProtocolObject::from_ref(&**helper), &NSString::from_str(name)) };
        }
    })
}

/// A card: a small page of ours, given as text.
pub fn show(platform: &PlatformWebview, page: &str) {
    unsafe { view(platform).loadHTMLString_baseURL(&NSString::from_str(page), None) };
}

define_class!(
    #[unsafe(super(NSObject))]
    #[thread_kind = MainThreadOnly]
    struct Helper;

    unsafe impl NSObjectProtocol for Helper {}

    unsafe impl WKUIDelegate for Helper {
        #[unsafe(method(webView:runOpenPanelWithParameters:initiatedByFrame:completionHandler:))]
        fn choose_file(
            &self,
            web: &WKWebView,
            wanted: &WKOpenPanelParameters,
            _: &WKFrameInfo,
            answer: &DynBlock<dyn Fn(*mut NSArray<NSURL>)>,
        ) {
            let panel = NSOpenPanel::openPanel(self.mtm());
            unsafe {
                panel.setAllowsMultipleSelection(wanted.allowsMultipleSelection());
                panel.setCanChooseDirectories(wanted.allowsDirectories());
            }
            let answer = answer.copy();
            let chosen = panel.clone();
            let done = block2::RcBlock::new(move |button: NSModalResponse| {
                let files = (button == NSModalResponseOK).then(|| chosen.URLs());
                answer.call((files.as_ref().map_or(null_mut(), |f| Retained::as_ptr(f).cast_mut()),));
            });
            match web.window() {
                Some(window) => panel.beginSheetModalForWindow_completionHandler(&window, &done),
                None => panel.beginWithCompletionHandler(&done),
            }
        }

        // macOS still asks once, in its own window. The page has already asked too.
        #[unsafe(method(webView:requestMediaCapturePermissionForOrigin:initiatedByFrame:type:decisionHandler:))]
        fn microphone(
            &self,
            _: &WKWebView,
            _: &WKSecurityOrigin,
            _: &WKFrameInfo,
            kind: WKMediaCaptureType,
            answer: &DynBlock<dyn Fn(WKPermissionDecision)>,
        ) {
            let microphone = kind == WKMediaCaptureType::Microphone;
            answer.call((if microphone {
                WKPermissionDecision::Grant
            } else {
                WKPermissionDecision::Prompt
            },));
        }

        #[unsafe(method(webView:runJavaScriptAlertPanelWithMessage:initiatedByFrame:completionHandler:))]
        fn alert(&self, _: &WKWebView, text: &NSString, _: &WKFrameInfo, done: &DynBlock<dyn Fn()>) {
            outside::tell("Calliope", &text.to_string());
            done.call(());
        }

        #[unsafe(method(webView:runJavaScriptConfirmPanelWithMessage:initiatedByFrame:completionHandler:))]
        fn confirm(&self, _: &WKWebView, text: &NSString, _: &WKFrameInfo, answer: &DynBlock<dyn Fn(Bool)>) {
            answer.call((Bool::new(outside::message(&text.to_string(), "", true)),));
        }
    }

    unsafe impl WKScriptMessageHandler for Helper {
        #[unsafe(method(userContentController:didReceiveScriptMessage:))]
        fn heard(&self, _: &WKUserContentController, message: &WKScriptMessage) {
            if unsafe { message.name() }.to_string() == "voice" {
                if let Ok(text) = unsafe { message.body() }.downcast::<NSString>() {
                    voice::heard(text.to_string());
                }
            } else if let Some(web) = unsafe { message.webView() } {
                print(&web);
            }
        }
    }
);

// A check prints to a file, with no window to ask about it.
fn print(web: &WKWebView) {
    let Some(window) = web.window() else { return };
    let info = NSPrintInfo::sharedPrintInfo().copy();
    info.setHorizontalPagination(NSPrintingPaginationMode::Fit);
    info.setVerticalPagination(NSPrintingPaginationMode::Automatic);
    if let Some(folder) = check::folder() {
        unsafe {
            info.setJobDisposition(NSPrintSaveJob);
            let file = outside::file_url(&folder.join(check::PAPER));
            let _: () = msg_send![&info.dictionary(), setObject: &*file, forKey: NSPrintJobSavingURL];
        }
    }
    let job = unsafe { web.printOperationWithPrintInfo(&info) };
    if check::folder().is_some() {
        job.setShowsPrintPanel(false);
        job.setShowsProgressPanel(false);
    }
    if let Some(paper) = job.view() {
        paper.setFrame(NSRect::new(NSPoint::ZERO, info.paperSize()));
    }
    unsafe { job.runOperationModalForWindow_delegate_didRunSelector_contextInfo(&window, None, None, null_mut()) };
}
