using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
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
    static long Now() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    [STAThread]
    static int Main(string[] args)
    {
        bool test = Array.IndexOf(args, "--smoke") >= 0;
        using (var mutex = new Mutex(true, Single, out bool first))
        using (var show = new EventWaitHandle(false, EventResetMode.AutoReset, Single + ".Show"))
        {
            if (!first) { if (!test) show.Set(); return test ? 2 : 0; }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            using (var app = new Radar(show, test, Array.IndexOf(args, "--background") >= 0))
                Application.Run(app);
            return Environment.ExitCode;
        }
    }

    Radar(EventWaitHandle show, bool test, bool hidden)
    {
        smoke = test;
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
        tray.Icon = Icon;
        tray.ContextMenuStrip = new ContextMenuStrip();
        tray.ContextMenuStrip.Items.Add("Open Squeeze Radar", null, (s,e) => Reveal());
        tray.ContextMenuStrip.Items.Add("Quit", null, (s,e) => Quit());
        tray.DoubleClick += (s,e) => Reveal();
        tray.BalloonTipClicked += (s,e) => Reveal();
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

    async Task StartAsync()
    {
        try {
            Directory.CreateDirectory(folder);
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
            var binary = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "service", "squeeze-service.exe");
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
            core.Navigate(Origin+"/signals");
            if (smoke) {
                for (int i=0; i<100; ++i) {
                    await Task.Delay(200);
                    if (await core.ExecuteScriptAsync("Boolean(document.querySelector('#search') && document.querySelector('#pages button') && typeof render==='function')") == "true")
                    { Quit(); return; }
                }
                throw new IOException("Scanner view failed to load.");
            }
            if (background) Hide();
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
        tray.ShowBalloonTip(7000, first.symbol + (first.live ? " · Unconfirmed" : " · 1H close"),
            first.text + (fresh.Count > 1 ? "  (+" + (fresh.Count-1) + ")" : ""), ToolTipIcon.Info);
    }
}
