import Foundation
import CryptoKit

enum Update {
    static let storage = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("Squeeze Radar Community", isDirectory: true)
    static let disabled = storage.appendingPathComponent("updates-off")
    static var enabled: Bool { !FileManager.default.fileExists(atPath: disabled.path) }

    static func toggle() throws {
        let fm = FileManager.default
        if enabled {
            try fm.createDirectory(at: storage, withIntermediateDirectories: true)
            try Data().write(to: disabled, options: .atomic)
        } else { try fm.removeItem(at: disabled) }
    }

    private static func run(_ program: String, _ args: [String]) throws -> Data {
        let task = Process(), pipe = Pipe()
        task.executableURL = URL(fileURLWithPath: program)
        task.arguments = args
        task.standardOutput = pipe
        task.standardError = FileHandle.nullDevice
        try task.run()
        let result = pipe.fileHandleForReading.readDataToEndOfFile()
        task.waitUntilExit()
        guard task.terminationStatus == 0 else { throw CocoaError(.fileReadUnknown) }
        return result
    }

    // A disk image, a read-only install or an unavailable release must never block startup.
    static func installIfNewer() throws -> Bool {
        let fm = FileManager.default, app = Bundle.main.bundleURL
        let parent = app.deletingLastPathComponent()
        guard enabled, !CommandLine.arguments.contains("--updated"),
              ["/Applications", fm.homeDirectoryForCurrentUser.appendingPathComponent("Applications").path].contains(parent.path),
              fm.isWritableFile(atPath: parent.path), fm.isWritableFile(atPath: app.path),
              let current = Bundle.main.object(forInfoDictionaryKey:"CFBundleShortVersionString") as? String,
              let tool = Bundle.main.resourceURL?.appendingPathComponent("service/squeeze-service").path
            else { return false }
        let input = try run(tool, ["--check-release",current])
        guard let pkg = try JSONSerialization.jsonObject(with:input,options:[.fragmentsAllowed]) as? [String:String],
              let version = pkg["version"], version.range(of:#"^\d+\.\d+\.\d+$"#,options:.regularExpression) != nil,
              current.compare(version,options:.numeric) == .orderedAscending,
              let name = pkg["name"], name == "Squeeze-Radar-\(version)-macOS-arm64.dmg", enabled else { return false }
        let file = storage.appendingPathComponent("Updates").appendingPathComponent(name)
        let hash = SHA256.hash(data: try Data(contentsOf:file,options:.mappedIfSafe))
        guard hash.map({String(format:"%02x",$0)}).joined() == pkg["sha256"] else { return false }
        let staging = try fm.url(for:.itemReplacementDirectory,in:.userDomainMask,appropriateFor:app,create:true)
        let mount = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try fm.createDirectory(at:mount,withIntermediateDirectories:false)
        defer { try? fm.removeItem(at:staging) }
        _ = try run("/usr/bin/hdiutil",["attach","-readonly","-nobrowse","-noautoopen","-mountpoint",mount.path,file.path])
        defer {
            if (try? run("/usr/bin/hdiutil",["detach",mount.path])) != nil { try? fm.removeItem(at:mount) }
        }
        let candidate = staging.appendingPathComponent("Squeeze Radar.app")
        _ = try run("/usr/bin/ditto",[mount.appendingPathComponent("Squeeze Radar.app").path,candidate.path])
        _ = try run("/usr/bin/codesign",["--verify","--deep","--strict",candidate.path])
        guard let bundle = Bundle(url:candidate), bundle.bundleIdentifier == Bundle.main.bundleIdentifier,
              bundle.object(forInfoDictionaryKey:"CFBundleShortVersionString") as? String == version, enabled else { return false }
        let backup = ".Squeeze-Radar-" + UUID().uuidString + ".app"
        let old = parent.appendingPathComponent(backup)
        _ = try fm.replaceItemAt(app,withItemAt:candidate,backupItemName:backup,options:[.withoutDeletingBackupItem])
        do {
            let extra = CommandLine.arguments.contains("--background") ? ["--background"] : []
            _ = try run("/usr/bin/open",["-n",app.path,"--args","--updated"] + extra)
            try? fm.removeItem(at:old)
            return true
        } catch {
            _ = try fm.replaceItemAt(app, withItemAt:old)
            return false
        }
    }
}
