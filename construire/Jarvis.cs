// Pictograma Jarvis: pornește serverul fără fereastră neagră, deschide interfața și stă lângă ceas.
// Interfața se deschide în Edge, fiindcă doar browserul complet are recunoașterea vocii și vocile românești.
// Tot ea ține tastele globale (paleta de comenzi și „Ce e pe ecran”), fereastra paletei deasupra celorlalte și intrările din meniu pentru modul HUD.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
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
    // Cu alt folder de date (la probe) e alt Jarvis: are numele lui, ca să nu se încurce cu cel instalat.
    static readonly string Sufix = Environment.GetEnvironmentVariable("JARVIS_DATE") == null ? "" : "-" + BitConverter.ToString(SHA1.Create().ComputeHash(Encoding.UTF8.GetBytes(Date.ToLowerInvariant())), 0, 4).Replace("-", "");
    static readonly string FisierTaste = Path.Combine(Date, "taste.json");
    static string limba = "ro";
    static string T(string ro, string en) { return limba == "en" ? en : ro; }

    [STAThread]
    static void Main(string[] argumente)
    {
        bool ascuns = Array.IndexOf(argumente, "--ascuns") >= 0, opreste = Array.IndexOf(argumente, "--opreste") >= 0, primul, nou;
        using (var unic = new Mutex(true, "JarvisAplicatie" + Sufix, out primul))
        using (var semnal = new EventWaitHandle(false, EventResetMode.AutoReset, "JarvisOpreste" + Sufix, out nou))
        {
            if (opreste) { unic.Close(); if (!primul) { semnal.Set(); for (int i = 0; i < 40; i++) { Thread.Sleep(250); Mutex m; if (!Mutex.TryOpenExisting("JarvisAplicatie" + Sufix, out m)) break; m.Dispose(); } } return; }
            // „Jarvis.exe --paleta”, „--ecran” sau „--hud”: îi spune lui Jarvis cel pornit să le deschidă (așa le cheamă și serverul, și o scurtătură).
            string cerut = null; foreach (var c in new[] { "paleta", "ecran", "hud" }) if (Array.IndexOf(argumente, "--" + c) >= 0) cerut = c;
            if (!primul) { if (cerut != null) { EventWaitHandle e; if (EventWaitHandle.TryOpenExisting("Jarvis-" + cerut + Sufix, out e)) { e.Set(); e.Dispose(); } } else if (!ascuns) Deschide(); return; }
            Directory.CreateDirectory(Date);
            if (File.Exists(Jurnal) && new FileInfo(Jurnal).Length > 1000000) File.Delete(Jurnal);
            PornesteServerul();
            if (!ascuns && cerut == null) ThreadPool.QueueUserWorkItem(delegate { Deschide(); });
            if (cerut != null) { string ce = cerut; ThreadPool.QueueUserWorkItem(delegate { Fa(ce); }); }

            Application.EnableVisualStyles();
            var meniu = new ContextMenuStrip();
            var mDeschide = meniu.Items.Add("", null, delegate { Deschide(); });
            var mPaleta = meniu.Items.Add("", null, delegate { ThreadPool.QueueUserWorkItem(delegate { Fa("paleta"); }); });
            var mEcran = meniu.Items.Add("", null, delegate { ThreadPool.QueueUserWorkItem(delegate { Fa("ecran"); }); });
            var mHud = meniu.Items.Add("", null, delegate { ThreadPool.QueueUserWorkItem(delegate { Fa("hud"); }); });
            meniu.Items.Add(new ToolStripSeparator());
            var cuWindows = new ToolStripMenuItem("") { Checked = LaPornire() };
            cuWindows.Click += delegate { SchimbaPornirea(!cuWindows.Checked); cuWindows.Checked = LaPornire(); };
            meniu.Items.Add(cuWindows); meniu.Items.Add(new ToolStripSeparator());
            var mOpreste = meniu.Items.Add("", null, delegate { Application.Exit(); });
            // Textele meniului urmează limba din Setări și arată tastele de acum.
            Action texte = delegate {
                mDeschide.Text = T("Deschide Jarvis", "Open Jarvis"); cuWindows.Text = T("Pornește odată cu Windows", "Start with Windows"); mOpreste.Text = T("Oprește Jarvis", "Stop Jarvis");
                mPaleta.Text = T("Paleta de comenzi", "Command palette") + CuTasta(1); mEcran.Text = T("Ce e pe ecran", "What is on screen") + CuTasta(2); mHud.Text = T("Mod HUD (al doilea monitor)", "HUD mode (second monitor)");
            };
            var taste = new Taste(); taste.Citeste(); texte();
            var ceasTaste = new System.Windows.Forms.Timer { Interval = 2000 }; ceasTaste.Tick += delegate { if (taste.Citeste()) texte(); }; ceasTaste.Start();
            foreach (var c in new[] { "paleta", "ecran", "hud" }) { string ce = c; var ev = new EventWaitHandle(false, EventResetMode.AutoReset, "Jarvis-" + ce + Sufix); new Thread(delegate () { for (;;) { ev.WaitOne(); Fa(ce); } }) { IsBackground = true }.Start(); }
            using (var tava = new NotifyIcon { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath), Text = "Jarvis", ContextMenuStrip = meniu, Visible = true })
            {
                tava.DoubleClick += delegate { Deschide(); };
                var asteapta = new Thread(delegate () { semnal.WaitOne(); Application.Exit(); }) { IsBackground = true }; asteapta.Start();
                Application.Run();
                tava.Visible = false; ceasTaste.Stop(); taste.Elibereaza();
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
        string b = Browser();
        if (b != null) { Process.Start(new ProcessStartInfo(b, "--app=" + adresa + " --window-size=1320,860") { UseShellExecute = false }); return; }
        Process.Start(adresa);
    }
    static string Browser()
    {
        foreach (var exe in new[] { "msedge.exe", "chrome.exe" })
        {
            string cale = null; foreach (var r in new[] { Registry.CurrentUser, Registry.LocalMachine }) using (var k = r.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + exe)) if (cale == null && k != null) cale = k.GetValue("") as string;
            if (cale != null && File.Exists(cale.Trim('"'))) return cale.Trim('"');
        }
        return null;
    }

    /* ---------- Paleta de comenzi, „Ce e pe ecran” și modul HUD ---------- */
    const string TITLU_PALETA = "Jarvis · Palet";
    static readonly object unulOdata = new object();
    static string[] numeTaste = new string[3];
    static string CuTasta(int id) { return string.IsNullOrEmpty(numeTaste[id]) ? "" : "\t" + numeTaste[id]; }
    static string Adresa() { try { return "http://127.0.0.1:" + File.ReadAllText(FisierPort).Trim(); } catch { return null; } }
    /// O comandă către serverul local, ca din pagină. Întoarce false dacă serverul nu a răspuns bine.
    static bool Cere(string cale, string json)
    {
        try
        {
            string a = Adresa(); if (a == null) return false;
            var c = (HttpWebRequest)WebRequest.Create(a + cale); c.Method = "POST"; c.ContentType = "application/json"; c.Headers["x-jarvis"] = "1"; c.Timeout = 20000; c.Proxy = null;
            byte[] corp = Encoding.UTF8.GetBytes(json); using (var s = c.GetRequestStream()) s.Write(corp, 0, corp.Length);
            using (c.GetResponse()) return true;
        }
        catch (Exception e) { Scrie(null, e.Message); return false; }
    }
    static void Scrie(object _, string linie) { lock (lacat) { try { File.AppendAllText(Jurnal, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss ") + linie + "\r\n"); } catch { } } }
    static void Fa(string ce)
    {
        if (!Monitor.TryEnter(unulOdata)) return; // o apăsare cât încă se deschide fereastra nu deschide două
        try
        {
            if (ce == "hud") { Cere("/api/interfata/hud", "{}"); return; }
            IntPtr veche = Fereastra(TITLU_PALETA);
            if (ce == "paleta")
            {
                // A doua apăsare o închide, dacă e chiar în față; altfel o aduce în față.
                if (veche != IntPtr.Zero) { if (GetForegroundWindow() == veche) PostMessage(veche, 0x0010, IntPtr.Zero, IntPtr.Zero); else InFata(veche); return; }
                DeschidePaleta("");
            }
            else if (ce == "ecran")
            {
                // Întâi poza (serverul o face pe loc, cu regulile lui), apoi fereastra în care apare răspunsul: așa paleta nu ajunge în poză.
                if (veche != IntPtr.Zero) { PostMessage(veche, 0x0010, IntPtr.Zero, IntPtr.Zero); Thread.Sleep(150); }
                string id = Guid.NewGuid().ToString();
                if (Cere("/api/ecran", "{\"id\":\"" + id + "\"}")) { Thread.Sleep(350); DeschidePaleta("#ecran=" + id); } else DeschidePaleta("");
            }
        }
        finally { Monitor.Exit(unulOdata); }
    }
    static void DeschidePaleta(string semn)
    {
        string a = Adresa(), b = Browser(); if (a == null || b == null) return;
        var zona = Screen.FromPoint(Cursor.Position).WorkingArea; int l = Math.Min(720, zona.Width - 40), h = 380;
        Process.Start(new ProcessStartInfo(b, "--app=" + a + "/paleta.html" + semn + " --window-size=" + l + "," + h + " --window-position=" + (zona.Left + (zona.Width - l) / 2) + "," + (zona.Top + zona.Height / 6)) { UseShellExecute = false });
        for (int i = 0; i < 60; i++) { Thread.Sleep(100); IntPtr f = Fereastra(TITLU_PALETA); if (f != IntPtr.Zero) { InFata(f); return; } }
    }
    /// Fereastra paletei rămâne deasupra celorlalte și primește tastele.
    static void InFata(IntPtr f)
    {
        SetWindowPos(f, new IntPtr(-1), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0040); // HWND_TOPMOST, fără mutare și fără redimensionare
        // Windows lasă în față doar fereastra programului care a primit ultima tastă: ne legăm o clipă de firul ferestrei din față.
        uint alt, eu = GetCurrentThreadId(), fata = GetWindowThreadProcessId(GetForegroundWindow(), out alt);
        if (fata != eu) AttachThreadInput(eu, fata, true);
        SetForegroundWindow(f); BringWindowToTop(f);
        if (fata != eu) AttachThreadInput(eu, fata, false);
    }
    static IntPtr Fereastra(string inceput)
    {
        IntPtr gasita = IntPtr.Zero;
        EnumWindows(delegate (IntPtr f, IntPtr _) { if (!IsWindowVisible(f)) return true; var t = new StringBuilder(200); GetWindowText(f, t, 200); if (t.ToString().StartsWith(inceput, StringComparison.Ordinal)) { gasita = f; return false; } return true; }, IntPtr.Zero);
        return gasita;
    }

    /// Tastele globale: citite din taste.json (îl scrie serverul din Setări) și ținute cât rulează pictograma. La ieșire se eliberează toate.
    sealed class Taste : NativeWindow
    {
        DateTime citit = DateTime.MinValue; string acum = null; readonly List<int> luate = new List<int>();
        public Taste() { CreateHandle(new CreateParams()); }
        /// Întoarce true dacă s-a schimbat ceva (tastele sau limba).
        public bool Citeste()
        {
            try
            {
                var la = File.Exists(FisierTaste) ? File.GetLastWriteTimeUtc(FisierTaste) : DateTime.MinValue; if (la == citit) return false; citit = la;
                string text = la == DateTime.MinValue ? "{}" : File.ReadAllText(FisierTaste); if (text == acum) return false; acum = text;
                var o = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(text) ?? new Dictionary<string, object>();
                object l; if (o.TryGetValue("limba", out l) && l is string) limba = (string)l;
                Elibereaza(); numeTaste = new string[3];
                if (Environment.GetEnvironmentVariable("JARVIS_FARA_TASTE") != null) return true;
                Ia(1, o, "paleta"); Ia(2, o, "ecran");
                return true;
            }
            catch (Exception e) { Scrie(null, "Tastele globale: " + e.Message); return false; }
        }
        void Ia(int id, Dictionary<string, object> o, string cheie)
        {
            object v; if (!o.TryGetValue(cheie, out v)) return; var t = v as Dictionary<string, object>; if (t == null) return;
            int mod = Convert.ToInt32(t["mod"]), vk = Convert.ToInt32(t["vk"]); string nume = Convert.ToString(t["nume"]);
            if (RegisterHotKey(Handle, id, (uint)mod | 0x4000, (uint)vk)) { luate.Add(id); numeTaste[id] = nume; Scrie(null, "Tasta globală " + nume + " (" + cheie + ") e a lui Jarvis."); } // MOD_NOREPEAT
            else Scrie(null, "Tasta globală " + nume + " (" + cheie + ") e folosită de alt program. Alege alta din Setări.");
        }
        public void Elibereaza() { foreach (int id in luate) UnregisterHotKey(Handle, id); luate.Clear(); }
        protected override void WndProc(ref Message m)
        {
            if (m.Msg == 0x0312) { string ce = (int)m.WParam == 1 ? "paleta" : "ecran"; ThreadPool.QueueUserWorkItem(delegate { Fa(ce); }); } // WM_HOTKEY
            base.WndProc(ref m);
        }
    }

    delegate bool LaFereastra(IntPtr f, IntPtr p);
    [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr f, int id, uint mod, uint vk);
    [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr f, int id);
    [DllImport("user32.dll")] static extern bool EnumWindows(LaFereastra f, IntPtr p);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr f, StringBuilder t, int max);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr f);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr f, IntPtr dupa, int x, int y, int l, int h, uint cum);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr f);
    [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr f);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr f, out uint proces);
    [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool leaga);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr f, uint mesaj, IntPtr w, IntPtr l);
    [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();

    static bool LaPornire() { using (var k = Registry.CurrentUser.OpenSubKey(RUN)) return k != null && k.GetValue("Jarvis") != null; }
    static void SchimbaPornirea(bool da) { using (var k = Registry.CurrentUser.CreateSubKey(RUN)) if (da) k.SetValue("Jarvis", "\"" + Application.ExecutablePath + "\" --ascuns"); else k.DeleteValue("Jarvis", false); }
}
