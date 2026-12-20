import AppKit
import WebKit

let base = URL(string: "http://127.0.0.1:18745")!
let began = Date().timeIntervalSince1970 * 1000

final class App: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    var window: NSWindow!
    var web: WKWebView!
    var worker: Process?
    var loaded = false
    var closing = false
    var polling = false
    var seen = Set<String>()
    var toast: NSPanel?
    var toastKey: String?
    var updateItem: NSMenuItem!
    var attempts = 0
    var restarted = Date.distantPast
    let background = CommandLine.arguments.contains("--background")

    func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let url = action.request.url, url.absoluteString == "https://t.me/xiangzhang1" {
            if action.navigationType == .linkActivated { NSWorkspace.shared.open(url) }
            decisionHandler(.cancel)
        } else {
            decisionHandler(.allow)
        }
    }

    func applicationDidFinishLaunching(_ note: Notification) {
        let menu = NSMenu()
        let first = NSMenuItem()
        menu.addItem(first)
        let commands = NSMenu()
        commands.addItem(withTitle:"Show Squeeze Radar", action:#selector(showWindow), keyEquivalent:"0").target=self
        commands.addItem(withTitle:"Hide", action:#selector(NSApplication.hide(_:)), keyEquivalent:"h")
        commands.addItem(withTitle:"Close Window and Keep Monitoring", action:#selector(NSWindow.performClose(_:)), keyEquivalent:"w")
        updateItem = commands.addItem(withTitle:"Update on Launch", action:#selector(toggleUpdates), keyEquivalent:"")
        updateItem.target=self
        updateItem.state=Update.enabled ? .on : .off
        commands.addItem(.separator())
        commands.addItem(withTitle:"Quit Squeeze Radar", action:#selector(NSApplication.terminate(_:)), keyEquivalent:"q")
        first.submenu = commands
        let edit = NSMenuItem()
        menu.addItem(edit)
        let editMenu = NSMenu(title:"Edit")
        for (label,selector,key) in [("Copy","copy:","c"),("Paste","paste:","v"),("Select All","selectAll:","a")] {
            editMenu.addItem(withTitle:label, action:Selector(selector), keyEquivalent:key)
        }
        edit.submenu=editMenu
        NSApp.mainMenu=menu
        let size=NSScreen.main?.visibleFrame.size ?? NSSize(width:1280,height:850)
        let rect=NSRect(x:0,y:0,width:min(1390,size.width*0.94),height:min(960,size.height*0.9))
        window=NSWindow(contentRect:rect,styleMask:[.titled,.closable,.miniaturizable,.resizable],backing:.buffered,defer:false)
        window.title="Squeeze Radar · Community"
        window.isReleasedWhenClosed=false
        window.minSize=NSSize(width:760,height:540)
        window.appearance=NSAppearance(named:.darkAqua)
        let config=WKWebViewConfiguration()
        config.applicationNameForUserAgent="SqueezeRadarMac"
        web=WKWebView(frame:rect,configuration:config)
        web.underPageBackgroundColor=NSColor(srgbRed:0.067,green:0.071,blue:0.082,alpha:1)
        web.navigationDelegate=self
        window.contentView=web
        window.center()
        window.setFrameAutosaveName("SqueezeRadar")
        message("Connecting to the local market service…")
        if !background {showWindow()}
        message("Checking for updates…")
        DispatchQueue.global(qos:.userInitiated).async {
            let installed = (try? Update.installIfNewer()) ?? false
            DispatchQueue.main.async {
                if installed { NSApp.terminate(nil); return }
                self.message("Connecting to the local market service…")
                self.startWorker()
            }
        }
        Timer.scheduledTimer(withTimeInterval:2,repeats:true){ [weak self] _ in self?.poll() }
    }

    @objc func toggleUpdates() {
        try? Update.toggle()
        updateItem.state=Update.enabled ? .on : .off
    }

    func message(_ text:String) {
        web.loadHTMLString("<body style='background:#111215;color:#b6bbc5;font:14px -apple-system;padding:8%'><h2 style='color:#edf0f6'>Squeeze Radar</h2>\(text)</body>",baseURL:nil)
    }

    func startWorker() {
        if closing || worker?.isRunning==true {return}
        if Date().timeIntervalSince(restarted)>180 {attempts=0}
        if attempts>=3 {
            message("Service unavailable. Check port 18745 and restart the app.")
            return
        }
        restarted=Date()
        attempts+=1
        let job=Process()
        job.executableURL=Bundle.main.resourceURL!.appendingPathComponent("service/squeeze-service")
        job.standardOutput=FileHandle.nullDevice
        job.standardError=FileHandle.nullDevice
        job.terminationHandler={ [weak self] _ in
            DispatchQueue.main.asyncAfter(deadline:.now()+3) {
                guard let self=self, !self.closing else{return}
                self.loaded=false
                self.startWorker()
            }
        }
        worker=job
        do {try job.run()} catch {message("Could not start the market service. Check the app installation.")}
    }

    func poll() {
        guard !polling,let task=worker,task.isRunning else{return}
        polling=true
        let path=loaded ? "/api/events" : "/health"
        var req=URLRequest(url:base.appendingPathComponent(path))
        req.timeoutInterval=4
        req.cachePolicy = .reloadIgnoringLocalCacheData
        URLSession.shared.dataTask(with:req){ [weak self] data,_,_ in
            DispatchQueue.main.async {
                guard let self=self else{return}
                self.polling=false
                guard let d=data,let obj=try? JSONSerialization.jsonObject(with:d) else{return}
                if !self.loaded,let health=obj as? [String:Any],health["pid"] as? Int32 == task.processIdentifier {
                    self.loaded=true
                    self.web.load(URLRequest(url:base.appendingPathComponent("signals")))
                } else if let events=obj as? [[String:Any]] {
                    self.notify(events)
                }
            }
        }.resume()
    }

    func notify(_ events:[[String:Any]]) {
        let now=Date().timeIntervalSince1970*1000
        var lines=[String]()
        let zh = web.url?.query == "lang=zh"
        for event in events {
            guard let id=event["id"] as? String,let t=event["created"] as? Double,
                  let name=event["symbol"] as? String,let detail=event[zh ? "zh" : "text"] as? String,
                  let isLive=event["live"] as? Bool, t>=began,now-t<15000,!seen.contains(id) else{continue}
            if lines.isEmpty { toastKey = id }
            seen.insert(id)
            lines.append("\(isLive ? (zh ? "盘中未确认" : "Live / unconfirmed") : (zh ? "1H 收盘" : "1H close")) · \(name)\n\(detail)")
        }
        seen.formIntersection(Set(events.compactMap{$0["id"] as? String}))
        guard !lines.isEmpty else{return}
        toast?.orderOut(nil)
        let panel=NSPanel(contentRect:NSRect(x:0,y:0,width:396,height:132), styleMask:[.nonactivatingPanel,.borderless],backing:.buffered,defer:false)
        panel.level = .floating
        panel.isOpaque=false
        panel.backgroundColor = .clear
        panel.collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary,.transient]
        let view=NSView(frame:panel.contentView!.bounds)
        view.wantsLayer=true
        view.layer?.backgroundColor=NSColor(srgbRed:0.115,green:0.12,blue:0.14,alpha:0.98).cgColor
        view.layer?.cornerRadius=10
        view.layer?.borderWidth=1
        view.layer?.borderColor=NSColor.white.withAlphaComponent(0.14).cgColor
        let more=lines.count==1 ? "" : " · Total \(lines.count) alerts"
        let label=NSTextField(wrappingLabelWithString:"Squeeze Radar\(more)\n"+lines[0])
        label.font = .systemFont(ofSize:14,weight:.medium)
        label.textColor = .white
        label.frame=NSRect(x:16,y:9,width:364,height:111)
        view.addSubview(label)
        view.addGestureRecognizer(NSClickGestureRecognizer(target:self,action:#selector(openAlert)))
        panel.contentView=view
        if let r=NSScreen.main?.visibleFrame {panel.setFrameTopLeftPoint(NSPoint(x:r.maxX-414,y:r.maxY-14))}
        toast=panel
        panel.orderFrontRegardless()
        DispatchQueue.main.asyncAfter(deadline:.now()+7){ [weak panel] in panel?.orderOut(nil) }
    }

    @objc func openAlert() {
        showWindow()
        toast?.orderOut(nil)
        guard let key = toastKey, let bytes = try? JSONEncoder().encode(key),
              let arg = String(data:bytes,encoding:.utf8) else {return}
        web.evaluateJavaScript("window.openAlert?.(" + arg + ")")
    }

    @objc func showWindow() {
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
    }
    func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows flag:Bool)->Bool {
        showWindow()
        return true
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool {false}
    func applicationWillTerminate(_ note:Notification) {
        closing=true
        if worker?.isRunning==true {worker?.terminate()}
    }
}
let app=NSApplication.shared
let delegate=App()
app.setActivationPolicy(.regular)
app.delegate=delegate
app.run()
