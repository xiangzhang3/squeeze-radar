using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal sealed class Radar : Form
{
    const string Origin = "http://127.0.0.1:18745";
    const string Contact = "https://t.me/xiangzhang1";
    const string Single = @"Local\SqueezeRadar.Community";
    readonly WebView2 web = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.FromArgb(17,18,21) };
    readonly NotifyIcon tray = new NotifyIcon { Text = "Squeeze Radar" };
    readonly HttpClient http = new HttpClient(new HttpClientHandler { UseProxy = false, AllowAutoRedirect = false })
        { BaseAddress = new Uri(Origin), Timeout = TimeSpan.FromSeconds(3) };
    readonly JavaScriptSerializer json = new JavaScriptSerializer();
    readonly Dictionary<string,long> seen = new Dictionary<string,long>();
    readonly long started = Now();
    readonly bool smoke, background;
    readonly string folder;
    readonly EventWaitHandle wake;
    Process worker;
    bool quitting;
    readonly bool skipUpdate;
    string pending;
    string lastAlert;
    readonly Label loading = new Label {
        Text = "Squeeze Radar    /    Connecting…", Dock = DockStyle.Fill,
        TextAlign = ContentAlignment.MiddleCenter, ForeColor = Color.Gainsboro
    };
    static long Now() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    [STAThread]
    static int Main(string[] args)
    {
        bool test = Array.IndexOf(args, "--smoke") >= 0;
        string installer = null;
        bool hidden = Array.IndexOf(args, "--background") >= 0;
        bool skip = Array.IndexOf(args, "--updated") >= 0;
        using (var mutex = new Mutex(true, Single, out bool first))
        using (var show = new EventWaitHandle(false, EventResetMode.AutoReset, Single + ".Show"))
        {
            if (!first) { if (!test) show.Set(); return test ? 2 : 0; }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            using (var app = new Radar(show, test, hidden, skip)) {
                Application.Run(app);
                installer = app.pending;
            }
            mutex.ReleaseMutex();
        }
        if (installer != null) {
            try {
                string options = "/SILENT /NORESTART /SP- /RADARUPDATE=1" + (hidden ? " /BACKGROUND=1" : "");
                Process.Start(new ProcessStartInfo(installer,options) { UseShellExecute=true });
            } catch (Exception) {
                Process.Start(Application.ExecutablePath, "--updated" + (hidden ? " --background" : ""));
            }
        }
        return Environment.ExitCode;
    }

    Radar(EventWaitHandle show, bool test, bool hidden, bool skip)
    {
        smoke = test;
        skipUpdate = skip;
        wake = show;
        background = hidden;
        folder = test ? Path.Combine(Path.GetTempPath(), "RadarTest-" + Guid.NewGuid()) :
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Squeeze Radar Community");
        Text = "Squeeze Radar · Community";
        BackColor = web.DefaultBackgroundColor;
        StartPosition = FormStartPosition.CenterScreen;
        var area = Screen.PrimaryScreen.WorkingArea;
        Size = new Size(Math.Min(1400, area.Width * 94/100), Math.Min(980, area.Height * 9/10));
        MinimumSize = new Size(760,540);
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        Controls.Add(web);
        Controls.Add(loading);
        loading.BringToFront();
        tray.Icon = Icon;
        tray.ContextMenuStrip = new ContextMenuStrip();
        tray.ContextMenuStrip.Items.Add("Open Squeeze Radar", null, (s,e) => Reveal());
        var off = Path.Combine(folder,"updates-off");
        var toggle = new ToolStripMenuItem("Update on launch") { Checked = !File.Exists(off), CheckOnClick = true };
        toggle.Click += (s,e) => {
            try {
                if (toggle.Checked) File.Delete(off);
                else File.WriteAllText(off, "");
            } catch (Exception) { toggle.Checked = !File.Exists(off); }
        };
        tray.ContextMenuStrip.Items.Add(toggle);
        tray.ContextMenuStrip.Items.Add("Quit", null, (s,e) => Quit());
        tray.DoubleClick += (s,e) => Reveal();
        tray.BalloonTipClicked += async (s,e) => {
            Reveal();
            if (lastAlert != null && web.CoreWebView2 != null && !quitting) {
                try { await web.CoreWebView2.ExecuteScriptAsync("window.openAlert?.(" + json.Serialize(lastAlert) + ")"); }
                catch (InvalidOperationException) { }
            }
        };
        tray.Visible = !test;
        FormClosing += (s,e) => {
            if (!quitting && e.CloseReason == CloseReason.UserClosing)
            { e.Cancel = true; Hide(); }
        };
        FormClosed += (s,e) => {
            quitting = true;
            tray.Visible = false;
            tray.Dispose();
            http.Dispose();
            if (worker != null) {
                try { if (!worker.HasExited) { worker.Kill(); worker.WaitForExit(3000); } }
                catch (InvalidOperationException) { }
                worker.Dispose();
            }
        };
        Shown += async (s,e) => await StartAsync();
    }

    void Reveal() { Show(); if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal; Activate(); }
    void Quit() { quitting = true; Close(); }

    string CheckRelease(string binary)
    {
        try {
            var current = typeof(Radar).Assembly.GetName().Version.ToString(3);
            using (var proc = Process.Start(new ProcessStartInfo(binary, "--check-release " + current) {
                UseShellExecute=false, RedirectStandardOutput=true, CreateNoWindow=true
            })) {
                if (!proc.WaitForExit(105000)) { proc.Kill(); return null; }
                if (proc.ExitCode != 0) return null;
                var pkg = json.Deserialize<Dictionary<string,string>>(proc.StandardOutput.ReadToEnd());
                if (pkg == null || !Regex.IsMatch(pkg["version"],@"^\d+\.\d+\.\d+$") ||
                    new Version(pkg["version"]) <= new Version(current) ||
                    pkg["name"] != "Squeeze-Radar-" + pkg["version"] + "-Windows-x64-Setup.exe") return null;
                var path = Path.Combine(folder,"Updates",pkg["name"]);
                using (var file = File.OpenRead(path))
                using (var hash = SHA256.Create()) {
                    var actual = BitConverter.ToString(hash.ComputeHash(file)).Replace("-","").ToLowerInvariant();
                    return actual == pkg["sha256"] ? path : null;
                }
            }
        } catch (Exception) { return null; }
    }

    async Task StartAsync()
    {
        try {
            Directory.CreateDirectory(folder);
            if (background) Hide();
            var binary = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "service", "squeeze-service.exe");
            var off = Path.Combine(folder,"updates-off");
            if (!smoke && !skipUpdate && !File.Exists(off)) {
                loading.Text = "Squeeze Radar    /    Checking for updates…";
                var candidate = await Task.Run(() => CheckRelease(binary));
                if (quitting) return;
                if (candidate != null && !File.Exists(off)) { pending = candidate; Quit(); return; }
                loading.Text = "Squeeze Radar    /    Connecting…";
            }
            var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(folder, "WebView2"));
            await web.EnsureCoreWebView2Async(env);
            if (quitting) return;
            var core = web.CoreWebView2;
            core.Settings.UserAgent += " SqueezeRadarWindows";
            core.Settings.AreHostObjectsAllowed = false;
            core.Settings.IsWebMessageEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.NewWindowRequested += (s,e) => {
                e.Handled = true;
                if (e.IsUserInitiated && e.Uri == Contact)
                    Process.Start(new ProcessStartInfo(Contact) { UseShellExecute = true });
            };
            core.NavigationStarting += (s,e) => {
                if (e.Uri != Origin+"/signals" && e.Uri != Origin+"/signals?lang=zh") e.Cancel = true;
            };
            core.PermissionRequested += (s,e) => e.State = CoreWebView2PermissionState.Deny;
            string args = "--parent " + Process.GetCurrentProcess().Id;
            if (smoke) args += " --offline --db \"" + Path.Combine(folder, "test.db") + "\"";
            worker = Process.Start(new ProcessStartInfo(binary, args) {
                CreateNoWindow=true, UseShellExecute=false, WorkingDirectory=Path.GetDirectoryName(binary)
            });
            bool ready = false;
            for (int i=0; i<100 && !quitting; ++i) {
                if (worker.HasExited) break;
                try {
                    var info = json.Deserialize<Dictionary<string,object>>(await http.GetStringAsync("/health"));
                    if ((string)info["name"]=="squeeze-radar" && Convert.ToInt32(info["pid"])==worker.Id)
                    { ready = true; break; }
                } catch (HttpRequestException) { } catch (TaskCanceledException) { }
                await Task.Delay(250);
            }
            if (quitting) return;
            if (!ready) throw new IOException("Check that local port 18745 is free.");
            loading.Visible = false;
            core.Navigate(Origin+"/signals");
            if (smoke) {
                for (int i=0; i<100; ++i) {
                    await Task.Delay(200);
                    if (await core.ExecuteScriptAsync("Boolean(document.querySelector('#search') && document.querySelector('#pages button') && typeof render==='function' && typeof window.openAlert==='function' && typeof fieldPanel==='function')") == "true")
                    { Quit(); return; }
                }
                throw new IOException("Scanner view failed to load.");
            }
            while (!quitting) {
                if (wake.WaitOne(0)) Reveal();
                if (worker.HasExited) throw new IOException("The market process stopped. Restart the app.");
                try {
                    var events = json.Deserialize<List<Alert>>(await http.GetStringAsync("/api/events"));
                    if (!quitting) Notify(events);
                } catch (HttpRequestException) { } catch (TaskCanceledException) { }
                await Task.Delay(1500);
            }
        } catch (Exception ex) {
            if (quitting) return;
            Environment.ExitCode = 1;
            var message = ex is WebView2RuntimeNotFoundException ? "Install Microsoft Edge WebView2 Runtime and reopen Squeeze Radar." : ex.Message;
            if (smoke) File.WriteAllText(Path.Combine(Path.GetTempPath(),"Radar-smoke-error.txt"),ex.ToString());
            else MessageBox.Show(message,"Squeeze Radar", MessageBoxButtons.OK,MessageBoxIcon.Error);
            Quit();
        }
    }

    public sealed class Alert {
        public string id { get; set; }
        public string symbol { get; set; }
        public string zh { get; set; }
        public string text { get; set; }
        public long created { get; set; }
        public bool live { get; set; }
    }

    void Notify(List<Alert> events)
    {
        var now = Now();
        foreach (var id in new List<string>(seen.Keys))
            if (now-seen[id] >= 15000) seen.Remove(id);
        var fresh = events.FindAll(x => x.created >= started && now >= x.created &&
            now-x.created < 15000 && !seen.ContainsKey(x.id));
        if (fresh.Count == 0) return;
        foreach (var item in fresh) seen[item.id] = item.created;
        var first = fresh[0];
        lastAlert = first.id;
        bool chinese = web.Source?.Query == "?lang=zh";
        string stage = first.live ? (chinese ? " · 盘中未确认" : " · Unconfirmed") : (chinese ? " · 1H 收盘" : " · 1H close");
        tray.ShowBalloonTip(7000, first.symbol + stage,
            (chinese ? first.zh : first.text) + (fresh.Count > 1 ? "  (+" + (fresh.Count-1) + ")" : ""), ToolTipIcon.Info);
    }
}
