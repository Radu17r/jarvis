// Pictograma Jarvis: pornește serverul fără fereastră neagră, deschide interfața și stă lângă ceas.
// Interfața se deschide în Edge, fiindcă doar browserul complet are recunoașterea vocii și vocile românești.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Jarvis")]
[assembly: AssemblyProduct("Jarvis")]
[assembly: AssemblyVersion("1.0.0.0")]

static class Pornire
{
    const string RUN = @"Software\Microsoft\Windows\CurrentVersion\Run";
    static readonly string Aici = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Date = Environment.GetEnvironmentVariable("JARVIS_DATE") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".jarvis");
    static readonly string FisierPort = Path.Combine(Date, "port.txt"), Jurnal = Path.Combine(Date, "jarvis.log");
    static Process server; static volatile bool oprire; static int reporniri; static readonly object lacat = new object();

    [STAThread]
    static void Main(string[] argumente)
    {
        bool ascuns = Array.IndexOf(argumente, "--ascuns") >= 0, opreste = Array.IndexOf(argumente, "--opreste") >= 0, primul, nou;
        using (var unic = new Mutex(true, "JarvisAplicatie", out primul))
        using (var semnal = new EventWaitHandle(false, EventResetMode.AutoReset, "JarvisOpreste", out nou))
        {
            if (opreste) { unic.Close(); if (!primul) { semnal.Set(); for (int i = 0; i < 40; i++) { Thread.Sleep(250); Mutex m; if (!Mutex.TryOpenExisting("JarvisAplicatie", out m)) break; m.Dispose(); } } return; }
            if (!primul) { if (!ascuns) Deschide(); return; }
            Directory.CreateDirectory(Date);
            if (File.Exists(Jurnal) && new FileInfo(Jurnal).Length > 1000000) File.Delete(Jurnal);
            PornesteServerul();
            if (!ascuns) ThreadPool.QueueUserWorkItem(delegate { Deschide(); });

            Application.EnableVisualStyles();
            var meniu = new ContextMenuStrip();
            meniu.Items.Add("Deschide Jarvis", null, delegate { Deschide(); });
            var cuWindows = new ToolStripMenuItem("Pornește odată cu Windows") { Checked = LaPornire() };
            cuWindows.Click += delegate { SchimbaPornirea(!cuWindows.Checked); cuWindows.Checked = LaPornire(); };
            meniu.Items.Add(cuWindows); meniu.Items.Add(new ToolStripSeparator());
            meniu.Items.Add("Oprește Jarvis", null, delegate { Application.Exit(); });
            using (var tava = new NotifyIcon { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath), Text = "Jarvis", ContextMenuStrip = meniu, Visible = true })
            {
                tava.DoubleClick += delegate { Deschide(); };
                var asteapta = new Thread(delegate () { semnal.WaitOne(); Application.Exit(); }) { IsBackground = true }; asteapta.Start();
                Application.Run();
                tava.Visible = false;
            }
            Opreste();
        }
    }

    static void PornesteServerul()
    {
        try { File.Delete(FisierPort); } catch { }
        var p = new ProcessStartInfo(Path.Combine(Aici, "node", "node.exe"), "--no-warnings \"" + Path.Combine(Aici, "server.mjs") + "\"")
        { WorkingDirectory = Aici, UseShellExecute = false, CreateNoWindow = true, RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true };
        p.EnvironmentVariables["JARVIS_PORNITOR"] = "1";
        server = new Process { StartInfo = p, EnableRaisingEvents = true };
        server.OutputDataReceived += Scrie; server.ErrorDataReceived += Scrie;
        server.Exited += delegate { if (!oprire && reporniri++ < 5) { Thread.Sleep(1500); if (!oprire) PornesteServerul(); } };
        server.Start(); server.BeginOutputReadLine(); server.BeginErrorReadLine();
    }
    static void Scrie(object _, DataReceivedEventArgs e) { if (e.Data == null) return; lock (lacat) { try { File.AppendAllText(Jurnal, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss ") + e.Data + "\r\n"); } catch { } } }

    // Închiderea intrării îi spune serverului să termine frumos. Oprim doar procesul pornit de noi, niciodată aplicațiile deschise prin Jarvis.
    static void Opreste() { oprire = true; try { server.StandardInput.Close(); if (!server.WaitForExit(4000)) server.Kill(); } catch { } }

    static void Deschide()
    {
        string adresa = null;
        for (int i = 0; i < 80 && adresa == null; i++)
        {
            try
            {
                string a = "http://127.0.0.1:" + File.ReadAllText(FisierPort).Trim() + "/"; var c = (HttpWebRequest)WebRequest.Create(a); c.Timeout = 2000; c.Proxy = null;
                using (c.GetResponse()) adresa = a;
            }
            catch { Thread.Sleep(250); }
        }
        if (adresa == null) { MessageBox.Show("Jarvis nu a pornit. Detaliile sunt în " + Jurnal, "Jarvis", MessageBoxButtons.OK, MessageBoxIcon.Warning); return; }
        foreach (var exe in new[] { "msedge.exe", "chrome.exe" })
        {
            string cale = null; foreach (var r in new[] { Registry.CurrentUser, Registry.LocalMachine }) using (var k = r.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + exe)) if (cale == null && k != null) cale = k.GetValue("") as string;
            if (cale != null && File.Exists(cale.Trim('"'))) { Process.Start(new ProcessStartInfo(cale.Trim('"'), "--app=" + adresa + " --window-size=1320,860") { UseShellExecute = false }); return; }
        }
        Process.Start(adresa);
    }

    static bool LaPornire() { using (var k = Registry.CurrentUser.OpenSubKey(RUN)) return k != null && k.GetValue("Jarvis") != null; }
    static void SchimbaPornirea(bool da) { using (var k = Registry.CurrentUser.CreateSubKey(RUN)) if (da) k.SetValue("Jarvis", "\"" + Application.ExecutablePath + "\" --ascuns"); else k.DeleteValue("Jarvis", false); }
}
