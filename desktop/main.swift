// Calliope in a window of its own on a Mac. The page inside is the one-file gift, so it needs no server and no internet.
// The window adds only what a page cannot do by itself: saving a file, choosing one, printing, and the microphone question.
import Cocoa
import WebKit

final class App: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, WKScriptMessageHandler {
  var window: NSWindow!, web: WKWebView!
  let check = CommandLine.arguments.firstIndex(of: "--check").map { CommandLine.arguments.dropFirst($0 + 1).first ?? "." }

  func applicationDidFinishLaunching(_ note: Notification) {
    let config = WKWebViewConfiguration(), user = config.userContentController
    config.mediaTypesRequiringUserActionForPlayback = []
    if check != nil { config.websiteDataStore = .nonPersistent(); user.addUserScript(WKUserScript(source: App.mute, injectionTime: .atDocumentStart, forMainFrameOnly: true)) }
    user.add(self, name: "print")
    user.addUserScript(WKUserScript(source: "window.print = () => webkit.messageHandlers.print.postMessage('')", injectionTime: .atDocumentStart, forMainFrameOnly: true))
    web = WKWebView(frame: .zero, configuration: config); web.navigationDelegate = self; web.uiDelegate = self
    window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 860), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
    window.title = "Calliope"; window.minSize = NSSize(width: 390, height: 640); window.backgroundColor = NSColor(red: 0.09, green: 0.03, blue: 0.04, alpha: 1)
    window.isReleasedWhenClosed = false; window.contentView = web; window.center(); if check == nil { window.setFrameAutosaveName("Calliope") }
    window.makeKeyAndOrderFront(nil); if check == nil { NSApp.activate(ignoringOtherApps: true) }
    let page = Bundle.main.url(forResource: "Calliope", withExtension: "html")!
    web.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
  }
  func applicationShouldTerminateAfterLastWindowClosed(_ app: NSApplication) -> Bool { true }

  // An older Mac may not know how to load the page. Say so in plain words instead of showing an empty stage.
  func webView(_ web: WKWebView, didFinish nav: WKNavigation!) {
    web.evaluateJavaScript("!!(self.HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports('importmap') && self.AudioWorkletNode)") { ok, _ in
      if ok as? Bool != true { self.tell("This Mac needs a newer macOS for Calliope.", "Everything still works in Chrome on this Mac, or on your phone."); return }
      if let out = self.check { self.runCheck(out) }
    }
  }
  func webViewWebContentProcessDidTerminate(_ web: WKWebView) { web.reload() }
  // Links stay out of the window: a web address opens in the usual browser.
  func webView(_ web: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
    if action.shouldPerformDownload { return decisionHandler(.download) }
    if let u = action.request.url, ["http", "https", "mailto"].contains(u.scheme ?? "") { NSWorkspace.shared.open(u); return decisionHandler(.cancel) }
    decisionHandler(.allow)
  }

  // Saving goes to Downloads, under a name that is not taken, and is shown in Finder.
  func webView(_ web: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
  var saving: [ObjectIdentifier: URL] = [:]
  func download(_ d: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename name: String, completionHandler: @escaping (URL?) -> Void) {
    let base = check.map { URL(fileURLWithPath: $0) } ?? FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask)[0], n = name as NSString
    var to = base.appendingPathComponent(name), i = 2
    while FileManager.default.fileExists(atPath: to.path) { to = base.appendingPathComponent("\(n.deletingPathExtension) \(i)" + (n.pathExtension.isEmpty ? "" : ".\(n.pathExtension)")); i += 1 }
    saving[ObjectIdentifier(d)] = to; completionHandler(to)
  }
  func downloadDidFinish(_ d: WKDownload) { if let u = saving.removeValue(forKey: ObjectIdentifier(d)), check == nil { NSWorkspace.shared.activateFileViewerSelecting([u]) } }
  func download(_ d: WKDownload, didFailWithError error: Error, resumeData: Data?) { saving[ObjectIdentifier(d)] = nil; tell("That did not save.", error.localizedDescription) }

  func webView(_ web: WKWebView, runOpenPanelWith p: WKOpenPanelParameters, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
    let o = NSOpenPanel(); o.allowsMultipleSelection = p.allowsMultipleSelection; o.canChooseDirectories = p.allowsDirectories
    o.beginSheetModal(for: window) { completionHandler($0 == .OK ? o.urls : nil) }
  }
  func webView(_ web: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame f: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
    decisionHandler(type == .microphone ? .grant : .prompt) // macOS still asks once, in its own window. The page has already asked too.
  }
  func webView(_ web: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping () -> Void) { tell("Calliope", m); completionHandler() }
  func webView(_ web: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
    let a = NSAlert(); a.messageText = m; a.addButton(withTitle: "OK"); a.addButton(withTitle: "Cancel"); completionHandler(a.runModal() == .alertFirstButtonReturn)
  }
  func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
    let info = NSPrintInfo.shared.copy() as! NSPrintInfo; info.horizontalPagination = .fit; info.verticalPagination = .automatic
    let op = web.printOperation(with: info); op.view?.frame = NSRect(origin: .zero, size: info.paperSize); op.runModal(for: window, delegate: nil, didRun: nil, contextInfo: nil)
  }
  func tell(_ title: String, _ text: String) {
    if check != nil { print("TOLD: \(title) \(text)"); return }
    let a = NSAlert(); a.messageText = title; a.informativeText = text; a.runModal()
  }

  // Calliope --check <folder>: opens the curtain, plays a song with the speakers held at zero, reads the sound, saves a picture and a file, and quits.
  static let mute = """
    { const real = AudioNode.prototype.connect, outs = new Map(); AudioNode.prototype.connect = function (to, ...rest) {
      if (!(to instanceof AudioDestinationNode) || !(to.context instanceof AudioContext)) return real.call(this, to, ...rest)
      let g = outs.get(to.context); if (!g) { g = to.context.createGain(); g.gain.value = 0; real.call(g, to); outs.set(to.context, g) } real.call(this, g, ...rest); return to } }
    """
  static let script = """
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f) => { for (let i = 0; i < 100; i++) { if (f()) return true; await wait(100) } return false }
    const errors = []; addEventListener('error', (e) => errors.push(e.message)); addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)))
    await until(() => window.parlor); document.querySelector('#cover button:last-of-type').click()
    const running = await until(() => parlor.engine.ctx?.state === 'running'); await until(() => document.getElementById('cover').hidden)
    await parlor.room.sing('Silent Night'); let peak = 0; for (let i = 0; i < 40; i++) { await wait(100); peak = Math.max(peak, parlor.engine.level('master')) }
    const playing = parlor.room.playing, words = document.getElementById('s-words').innerText.slice(0, 80)
    parlor.room.stop(); await wait(1500); const after = parlor.engine.level('master')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['saved'], { type: 'text/plain' })); a.download = 'calliope-check.txt'; a.click(); await wait(800)
    return JSON.stringify({ running, playing, peak, after, words, listens: !!(window.SpeechRecognition ?? window.webkitSpeechRecognition), microphone: !!navigator.mediaDevices?.getUserMedia, midi: !!navigator.requestMIDIAccess, errors, agent: navigator.userAgent })
    """
  func runCheck(_ out: String) {
    web.callAsyncJavaScript(App.script, arguments: [:], in: nil, in: .page) { r in
      switch r { case .success(let v): print(v); case .failure(let e): print("FAILED: \(e)") }
      self.web.takeSnapshot(with: nil) { image, _ in
        if let t = image?.tiffRepresentation, let png = NSBitmapImageRep(data: t)?.representation(using: .png, properties: [:]) { try? png.write(to: URL(fileURLWithPath: out).appendingPathComponent("desktop.png")) }
        NSApp.terminate(nil)
      }
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + 45) { print("FAILED: took too long"); exit(1) }
  }
}

let app = NSApplication.shared, delegate = App()
app.delegate = delegate; app.setActivationPolicy(.regular)
let bar = NSMenu()
func menu(_ title: String, _ items: [(String, Selector?, String)]) {
  let m = NSMenu(title: title)
  for (t, s, k) in items { if t == "-" { m.addItem(.separator()) } else { m.addItem(withTitle: t, action: s, keyEquivalent: k) } }
  let i = NSMenuItem(); i.submenu = m; bar.addItem(i)
}
menu("Calliope", [("Hide Calliope", #selector(NSApplication.hide(_:)), "h"), ("-", nil, ""), ("Quit Calliope", #selector(NSApplication.terminate(_:)), "q")])
menu("Edit", [("Undo", Selector(("undo:")), "z"), ("Redo", Selector(("redo:")), "Z"), ("-", nil, ""), ("Cut", #selector(NSText.cut(_:)), "x"), ("Copy", #selector(NSText.copy(_:)), "c"), ("Paste", #selector(NSText.paste(_:)), "v"), ("Select All", #selector(NSText.selectAll(_:)), "a")])
menu("Window", [("Close", #selector(NSWindow.performClose(_:)), "w"), ("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"), ("Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f")])
app.mainMenu = bar
app.run()
