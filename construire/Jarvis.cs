// Pictograma Jarvis: pornește serverul fără fereastră neagră, deschide interfața și stă lângă ceas.
// Interfața se deschide în Edge, fiindcă doar browserul complet are recunoașterea vocii și vocile românești.
// Tot ea ține tastele globale (paleta de comenzi, „Ce e pe ecran”, dictarea și rescrierea), fereastra paletei deasupra celorlalte și intrările din meniu pentru modul HUD.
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
    static readonly string FisierTaste = Path.Combine(Date, "taste.json"), FisierDictare = Path.Combine(Date, "dictare.json");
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
        for (int i = 0; i < 720 && adresa == null; i++) // până la 3 minute: primele porniri după instalare pot dura cât Windows verifică fișierele noi
        {
            try
            {
                // Serverul e viu când dă un fișier al paginii; pagina însăși cere cheia (R1).
                string a = "http://127.0.0.1:" + File.ReadAllText(FisierPort).Trim() + "/"; var c = (HttpWebRequest)WebRequest.Create(a + "icoane/icon-192.png"); c.Timeout = 2000; c.Proxy = null;
                using (c.GetResponse()) adresa = a;
            }
            catch { Thread.Sleep(250); }
        }
        if (adresa == null) { MessageBox.Show("Jarvis nu a pornit. Detaliile sunt în " + Jurnal, "Jarvis", MessageBoxButtons.OK, MessageBoxIcon.Warning); return; }
        string b = Browser(), intrare = Intrare(adresa.TrimEnd('/'), "/"); if (intrare == null) { MessageBox.Show("Lipsește cheia lui Jarvis. Detaliile sunt în " + Jurnal, "Jarvis", MessageBoxButtons.OK, MessageBoxIcon.Warning); return; }
        if (b != null) { Process.Start(new ProcessStartInfo(b, "--app=" + intrare + " --window-size=1320,860" + Profil()) { UseShellExecute = false }); return; }
        Process.Start(intrare);
    }
    // Cheia serverului local, din dosarul privat (o face serverul la prima pornire). Pagina o primește o dată, ca cookie, prin /intra.
    static string Cheie() { try { var m = System.Text.RegularExpressions.Regex.Match(File.ReadAllText(Path.Combine(Date, "acces.json")), "\"cheie\"\\s*:\\s*\"([0-9a-f]{64})\""); return m.Success ? m.Groups[1].Value : null; } catch { return null; } }
    // Adresa nu poartă cheia: poartă un semn care expiră în două minute și merge o singură dată (HMAC-SHA256 cu cheia peste „intra:<t>”, ca în acces-local.mjs).
    static string Intrare(string baza, string spre)
    {
        string k = Cheie(); if (k == null) return null;
        long t = (long)(DateTime.UtcNow - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds;
        string s; using (var h = new HMACSHA256(Encoding.UTF8.GetBytes(k))) s = BitConverter.ToString(h.ComputeHash(Encoding.UTF8.GetBytes("intra:" + t))).Replace("-", "").ToLowerInvariant();
        return baza + "/intra?t=" + t + "&s=" + s + "&spre=" + Uri.EscapeDataString(spre);
    }
    // Fereastra lui Jarvis are profilul ei de browser: extensiile din profilul obișnuit nu o pot citi și nu pot chema serverul cu cookie-ul ei (M15).
    static string Profil() { return " --user-data-dir=\"" + Path.Combine(Date, "pagina-profil") + "\" --no-first-run --no-default-browser-check --disable-extensions --disable-sync --disable-features=msImplicitSignin,msEdgeSyncConsent --lang=ro"; } // profil curat: fără extensiile și sincronizarea contului din Edge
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
            var c = (HttpWebRequest)WebRequest.Create(a + cale); c.Method = "POST"; c.ContentType = "application/json"; c.Headers["x-jarvis"] = "1"; string k = Cheie(); if (k != null) c.Headers["x-jarvis-cheie"] = k; c.Timeout = 20000; c.Proxy = null;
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
        string a = Adresa(), b = Browser(); if (a == null || b == null) return; string intrare = Intrare(a, "/paleta.html"); if (intrare == null) return;
        var zona = Screen.FromPoint(Cursor.Position).WorkingArea; int l = Math.Min(720, zona.Width - 40), h = 380;
        Process.Start(new ProcessStartInfo(b, "--app=" + intrare + semn + " --window-size=" + l + "," + h + " --window-position=" + (zona.Left + (zona.Width - l) / 2) + "," + (zona.Top + zona.Height / 6) + Profil()) { UseShellExecute = false });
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
        DateTime citit = DateTime.MinValue, cititD = DateTime.MinValue; string acum = null; readonly List<int> luate = new List<int>();
        public Taste() { CreateHandle(new CreateParams()); }
        /// Întoarce true dacă s-a schimbat ceva (tastele sau limba).
        public bool Citeste()
        {
            try
            {
                var la = File.Exists(FisierTaste) ? File.GetLastWriteTimeUtc(FisierTaste) : DateTime.MinValue; var laD = File.Exists(FisierDictare) ? File.GetLastWriteTimeUtc(FisierDictare) : DateTime.MinValue;
                if (la == citit && laD == cititD) return false; citit = la; cititD = laD;
                string textD = laD == DateTime.MinValue ? "{}" : File.ReadAllText(FisierDictare), textT = la == DateTime.MinValue ? "{}" : File.ReadAllText(FisierTaste), text = textT + "\n" + textD; if (text == acum) return false; acum = text;
                var o = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(textT) ?? new Dictionary<string, object>();
                object l; if (o.TryGetValue("limba", out l) && l is string) limba = (string)l;
                var od = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(textD) ?? new Dictionary<string, object>();
                Elibereaza(); numeTaste = new string[5];
                if (Environment.GetEnvironmentVariable("JARVIS_FARA_TASTE") != null) return true;
                Ia(1, o, "paleta"); Ia(2, o, "ecran"); Ia(3, od, "dictare"); Ia(4, od, "rescrie");
                return true;
            }
            catch (Exception e) { Scrie(null, "Tastele globale: " + e.Message); return false; }
        }
        void Ia(int id, Dictionary<string, object> o, string cheie)
        {
            object v; if (!o.TryGetValue(cheie, out v)) return; var t = v as Dictionary<string, object>; if (t == null) return;
            int mod = Convert.ToInt32(t["mod"]), vk = Convert.ToInt32(t["vk"]); string nume = Convert.ToString(t["nume"]);
            if (RegisterHotKey(Handle, id, (uint)mod | 0x4000, (uint)vk)) { luate.Add(id); numeTaste[id] = nume; if (id == 3) Dictare.Tasta = vk; Scrie(null, "Tasta globală " + nume + " (" + cheie + ") e a lui Jarvis."); } // MOD_NOREPEAT
            else Scrie(null, "Tasta globală " + nume + " (" + cheie + ") e folosită de alt program. Alege alta din Setări.");
        }
        public void Elibereaza() { foreach (int id in luate) UnregisterHotKey(Handle, id); luate.Clear(); }
        protected override void WndProc(ref Message m)
        {
            if (m.Msg == 0x0312) // WM_HOTKEY
            {
                int id = (int)m.WParam;
                if (id == 3) Dictare.Porneste(Dictare.Dicteaza); else if (id == 4) Dictare.Porneste(Dictare.Rescrie);
                else { string ce = id == 1 ? "paleta" : "ecran"; ThreadPool.QueueUserWorkItem(delegate { Fa(ce); }); }
            }
            base.WndProc(ref m);
        }
    }

    /* ---------- Dictarea oriunde și rescrierea pe loc ---------- */
    // Sunetul se înregistrează cu MCI (din Windows) cât e ținută tasta și pleacă la serverul local; textul se lipește prin clipboard, apoi clipboardul e pus la loc.
    // În câmpurile de parolă nu se scrie nimic. Rescrierea copiază selecția, întreabă stilul dintr-un meniu lângă cursor și lipește textul nou (Ctrl+Z îl anulează).
    static class Dictare
    {
        public static volatile int Tasta; static int ocupat;
        public static void Porneste(Action fa)
        {
            if (Interlocked.CompareExchange(ref ocupat, 1, 0) != 0) return;
            var f = new Thread(delegate () { try { fa(); } catch (Exception e) { Scrie(null, "Dictare: " + e.Message); } finally { Interlocked.Exchange(ref ocupat, 0); } }) { IsBackground = true };
            f.SetApartmentState(ApartmentState.STA); f.Start(); // clipboardul și meniul cer un fir STA
        }
        static string Mci(string c) { var r = new StringBuilder(256); int e = mciSendString(c, r, 256, IntPtr.Zero); if (e != 0) throw new Exception("MCI " + e + ": " + c.Split(' ')[0]); return r.ToString(); }
        // M11: produsul și numele original din fișierul programului (un manager de parole redenumit rămâne recunoscut).
        static string Produsul(IntPtr f) { try { uint p; GetWindowThreadProcessId(f, out p); var v = Process.GetProcessById((int)p).MainModule.FileVersionInfo; return ((v.ProductName ?? "") + " | " + (v.FileDescription ?? "") + " | " + (v.OriginalFilename ?? "")).Substring(0, Math.Min(200, ((v.ProductName ?? "") + " | " + (v.FileDescription ?? "") + " | " + (v.OriginalFilename ?? "")).Length)); } catch { return ""; } }
        static string Aplicatia(IntPtr f) { try { uint p; GetWindowThreadProcessId(f, out p); return Process.GetProcessById((int)p).ProcessName; } catch { return ""; } }
        /// Câmpul în care se scrie e unul de parolă? (doar câmpurile Win32 obișnuite spun asta)
        static bool Parola(IntPtr f)
        {
            uint p; var gi = new GUITHREADINFO(); gi.cbSize = Marshal.SizeOf(gi);
            if (!GetGUIThreadInfo(GetWindowThreadProcessId(f, out p), ref gi) || gi.hwndFocus == IntPtr.Zero) return false;
            return (GetWindowLong(gi.hwndFocus, -16) & 0x20) != 0; // GWL_STYLE, ES_PASSWORD
        }
        static void AsteaptaModificatorii() { for (int i = 0; i < 60; i++) { bool apasat = false; foreach (int k in new[] { 0x10, 0x11, 0x12, 0x5B, 0x5C }) if ((GetAsyncKeyState(k) & 0x8000) != 0) apasat = true; if (!apasat) return; Thread.Sleep(50); } }
        static void Apasa(byte tasta) { keybd_event(0x11, 0, 0, UIntPtr.Zero); keybd_event(tasta, 0, 0, UIntPtr.Zero); keybd_event(tasta, 0, 2, UIntPtr.Zero); keybd_event(0x11, 0, 2, UIntPtr.Zero); } // Ctrl + tasta
        /// Ce era în clipboard (text, imagine sau fișiere), ca să fie pus la loc după lipire.
        sealed class Pastrat { string text; Image poza; System.Collections.Specialized.StringCollection fisiere;
            public Pastrat() { try { if (Clipboard.ContainsText()) text = Clipboard.GetText(); else if (Clipboard.ContainsImage()) poza = Clipboard.GetImage(); else if (Clipboard.ContainsFileDropList()) fisiere = Clipboard.GetFileDropList(); } catch { } }
            public void PuneLaLoc() { try { if (text != null) Clipboard.SetText(text); else if (poza != null) Clipboard.SetImage(poza); else if (fisiere != null) Clipboard.SetFileDropList(fisiere); else Clipboard.Clear(); } catch { } } }
        static void Lipeste(IntPtr f, string text)
        {
            var vechi = new Pastrat(); AsteaptaModificatorii();
            for (int i = 0; i < 5; i++) { try { Clipboard.SetText(text); break; } catch { Thread.Sleep(60); } }
            InFata(f); Thread.Sleep(80); Apasa(0x56); Thread.Sleep(350); vechi.PuneLaLoc(); // Ctrl+V
        }
        static string Titlu(IntPtr f) { try { var t = new StringBuilder(200); GetWindowText(f, t, 200); return t.ToString(); } catch { return ""; } }
        static Dictionary<string, object> Trimite(string cale, byte[] corp, string tip, string aplicatie, string titlu)
        {
            string a = Adresa(); if (a == null) throw new Exception("serverul nu e pornit");
            var c = (HttpWebRequest)WebRequest.Create(a + cale); c.Method = "POST"; c.ContentType = tip; c.Headers["x-jarvis"] = "1"; string k = Cheie(); if (k != null) c.Headers["x-jarvis-cheie"] = k; c.Headers["x-aplicatie"] = aplicatie; c.Headers["x-titlu"] = Uri.EscapeDataString(titlu ?? ""); c.Headers["x-produs"] = Uri.EscapeDataString(Produsul(GetForegroundWindow())); c.Timeout = 90000; c.Proxy = null; // cheia serverului local (R1), ca la celelalte cereri ale pictogramei
            using (var s = c.GetRequestStream()) s.Write(corp, 0, corp.Length);
            HttpWebResponse r; try { r = (HttpWebResponse)c.GetResponse(); } catch (WebException e) { r = e.Response as HttpWebResponse; if (r == null) throw; }
            using (r) using (var t = new StreamReader(r.GetResponseStream(), Encoding.UTF8)) return new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(t.ReadToEnd()) ?? new Dictionary<string, object>();
        }
        static void Spune(string ce) { Scrie(null, "Dictare: " + ce); }
        public static void Dicteaza()
        {
            IntPtr f = GetForegroundWindow(); if (Parola(f)) { Spune(T("câmpul e de parolă, nu scriu în el", "password field, nothing typed")); return; }
            string wav = Path.Combine(Path.GetTempPath(), "jarvis-dictare-" + Guid.NewGuid().ToString("N") + ".wav"), aplicatie = Aplicatia(f), titlu = Titlu(f);
            try
            {
                Mci("open new type waveaudio alias jdictare");
                try
                {
                    Mci("set jdictare time format ms bitspersample 16 channels 1 samplespersec 16000 bytespersec 32000 alignment 2"); Mci("record jdictare");
                    var ceas = Stopwatch.StartNew(); int vk = Tasta;
                    while (ceas.ElapsedMilliseconds < 60000 && vk != 0 && (GetAsyncKeyState(vk) & 0x8000) != 0) Thread.Sleep(40);
                    Thread.Sleep(150); Mci("stop jdictare"); Mci("save jdictare \"" + wav + "\"");
                }
                finally { try { Mci("close jdictare"); } catch { } }
                var r = Trimite("/api/atelier/sunet", File.ReadAllBytes(wav), "audio/wav", aplicatie, titlu);
                object text; if (r.TryGetValue("text", out text) && !string.IsNullOrEmpty(text as string)) Lipeste(f, (string)text + " ");
                else { object e; if (r.TryGetValue("eroare", out e)) Spune(Convert.ToString(e)); }
            }
            finally { try { File.Delete(wav); } catch { } }
        }
        public static void Rescrie()
        {
            IntPtr f = GetForegroundWindow(); if (Parola(f)) return; string aplicatie = Aplicatia(f), titlu = Titlu(f);
            var vechi = new Pastrat(); AsteaptaModificatorii();
            string selectat = null; try { Clipboard.Clear(); } catch { }
            Apasa(0x43); for (int i = 0; i < 20 && selectat == null; i++) { Thread.Sleep(50); try { if (Clipboard.ContainsText()) selectat = Clipboard.GetText(); } catch { } } // Ctrl+C
            vechi.PuneLaLoc(); if (string.IsNullOrWhiteSpace(selectat)) { Spune(T("nu e niciun text selectat", "no text selected")); return; }
            string stil = null; var meniu = new ContextMenuStrip();
            foreach (var x in new[] { new[] { "politicos", T("Mai politicos", "More polite") }, new[] { "scurt", T("Mai scurt", "Shorter") }, new[] { "profesional", T("Profesional", "Professional") }, new[] { "corecteaza", T("Corectează", "Fix spelling") }, new[] { "engleza", T("În engleză", "In English") }, new[] { "romana", T("În română", "In Romanian") } })
            { string cheie = x[0]; meniu.Items.Add(x[1], null, delegate { stil = cheie; }); }
            meniu.Closed += delegate { Application.ExitThread(); };
            meniu.Show(Cursor.Position); meniu.Focus(); Application.Run();
            meniu.Dispose(); if (stil == null) return;
            var j = new JavaScriptSerializer().Serialize(new Dictionary<string, object> { { "text", selectat }, { "stil", stil }, { "aplicatie", aplicatie }, { "titlu", titlu }, { "produs", Produsul(f) } });
            var r = Trimite("/api/atelier/rescrie", Encoding.UTF8.GetBytes(j), "application/json", aplicatie, titlu);
            object nou; if (r.TryGetValue("text", out nou) && !string.IsNullOrEmpty(nou as string)) Lipeste(f, (string)nou); else { object e; if (r.TryGetValue("eroare", out e)) Spune(Convert.ToString(e)); }
        }
    }
    [StructLayout(LayoutKind.Sequential)] struct GUITHREADINFO { public int cbSize, flags; public IntPtr hwndActive, hwndFocus, hwndCapture, hwndMenuOwner, hwndMoveSize, hwndCaret; public int l, t, r, b; }
    [DllImport("winmm.dll", CharSet = CharSet.Unicode)] static extern int mciSendString(string comanda, StringBuilder raspuns, int lungime, IntPtr fereastra);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int vk);
    [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint cum, UIntPtr extra);
    [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint fir, ref GUITHREADINFO info);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr f, int index);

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
