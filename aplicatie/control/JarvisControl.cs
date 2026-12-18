// Mâinile și ochii lui Jarvis pe Windows: citește ferestrele prin UI Automation, apasă, scrie, face capturi și desenează peste ecran ce urmează să facă.
// Proces separat, pornit de serverul local (pc-executor.mjs). Primește comenzi JSON pe intrare, câte una pe rând, și răspunde la fel pe ieșire.
// Nu hotărăște nimic: lista de blocaj, acordurile și limitele sunt în pc-control.mjs. Aici sunt doar pașii și două apărări care nu pot sta în altă parte:
// nu scrie într-un câmp de parolă și nu trimite taste altei ferestre decât cea cerută.
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Automation;
using System.Windows.Forms;

[assembly: AssemblyTitle("Jarvis Control")]
[assembly: AssemblyProduct("Jarvis")]
[assembly: AssemblyVersion("1.0.0.0")]

static class W
{
    [StructLayout(LayoutKind.Sequential)] public struct POINT { public int x, y; }
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int l, t, r, b; }
    [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx, dy; public uint mouseData, dwFlags, time; public IntPtr dwExtraInfo; }
    [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort wVk, wScan; public uint dwFlags, time; public IntPtr dwExtraInfo; }
    [StructLayout(LayoutKind.Explicit)] public struct UNIUNE { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
    [StructLayout(LayoutKind.Sequential)] public struct INPUT { public uint type; public UNIUNE u; }
    [StructLayout(LayoutKind.Sequential)] public struct MSLL { public POINT pt; public uint mouseData, flags, time; public IntPtr dwExtraInfo; }
    [StructLayout(LayoutKind.Sequential)] public struct KBDLL { public uint vkCode, scanCode, flags, time; public IntPtr dwExtraInfo; }
    public delegate bool EnumProc(IntPtr h, IntPtr l);
    public delegate IntPtr HookProc(int cod, IntPtr w, IntPtr l);

    [DllImport("wtsapi32.dll")] public static extern bool WTSQuerySessionInformationW(IntPtr server, int sesiune, int clasa, out IntPtr date, out int octeti);
    [DllImport("wtsapi32.dll")] public static extern void WTSFreeMemory(IntPtr p);
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr l);
    [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr p, EnumProc f, IntPtr l);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
    [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint f);
    [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int i);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
    [DllImport("user32.dll")] public static extern uint SendInput(uint n, INPUT[] i, int marime);
    [DllImport("user32.dll")] public static extern short VkKeyScan(char c);
    [DllImport("user32.dll")] public static extern int GetSystemMetrics(int i);
    [DllImport("user32.dll")] public static extern bool RegisterHotKey(IntPtr h, int id, uint mod, uint vk);
    [DllImport("user32.dll")] public static extern bool UnregisterHotKey(IntPtr h, int id);
    [DllImport("user32.dll")] public static extern IntPtr SetWindowsHookEx(int fel, HookProc f, IntPtr modul, uint fir);
    [DllImport("user32.dll")] public static extern bool UnhookWindowsHookEx(IntPtr h);
    [DllImport("user32.dll")] public static extern IntPtr CallNextHookEx(IntPtr h, int cod, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] public static extern bool SetWindowDisplayAffinity(IntPtr h, uint a);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr c);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr dupa, int x, int y, int w, int hh, uint f);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr GetModuleHandle(string n);
    [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int n);
    [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int n);

    public static readonly IntPtr SEMN = new IntPtr(0x4A5256); // intrările trimise de Jarvis poartă semnul acesta, ca să nu fie luate drept ale omului
}

static class Nucleu
{
    static StreamWriter iesire; static readonly object lacat = new object();
    static readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 64 };
    static readonly BlockingCollection<Dictionary<string, object>> coada = new BlockingCollection<Dictionary<string, object>>();
    static Peste peste;
    // Starea rulării: armat = urmărim dacă omul pune mâna; anulat = oprit de om, pasul în curs se întrerupe.
    public static volatile bool armat, anulat, cuOverlay; public static int armatDe;
    static IntPtr carligMouse = IntPtr.Zero, carligTaste = IntPtr.Zero; static W.HookProc fMouse, fTaste;
    static int mx0, my0, mt0; static bool tastaPusa;
    // Unde lucrează Jarvis acum: fereastra ultimului pas și locul din ea. Doar ce face omul acolo înseamnă că a pus mâna; în altă fereastră își vede de treabă.
    static IntPtr tinta = IntPtr.Zero; static Rectangle zona = Rectangle.Empty; static readonly object lacatTinta = new object();
    static readonly HashSet<string> CU_TINTA = new HashSet<string> { "focus", "arbore", "clic", "scrie", "taste", "deruleaza", "trage" };
    // Ultimul arbore citit: pașii următori aleg elementele după locul lor în lista aceasta.
    static List<AutomationElement> ultime = new List<AutomationElement>(); static int instantaneu;

    [STAThread]
    static void Main()
    {
        try { W.SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch { try { W.SetProcessDPIAware(); } catch { } }
        iesire = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true };
        Application.EnableVisualStyles();
        peste = new Peste(); var h = peste.Handle; // fereastra există de la început, dar se arată doar cât lucrează Jarvis
        new Thread(Citeste) { IsBackground = true }.Start();
        new Thread(Lucreaza) { IsBackground = true }.Start();
        Application.Run();
    }

    public static void Trimite(object o) { lock (lacat) { try { iesire.WriteLine(json.Serialize(o)); } catch { } } }
    static Dictionary<string, object> R(bool ok) { return new Dictionary<string, object> { { "ok", ok } }; }
    static Dictionary<string, object> Rau(string cod, string mesaj) { var r = R(false); r["cod"] = cod; r["mesaj"] = mesaj; return r; }
    class Refuz : Exception { public string Cod; public Refuz(string cod, string mesaj) : base(mesaj) { Cod = cod; } }

    static string S(Dictionary<string, object> d, string k) { object v; return d.TryGetValue(k, out v) && v != null ? Convert.ToString(v) : null; }
    static long L(Dictionary<string, object> d, string k, long lipsa) { object v; if (!d.TryGetValue(k, out v) || v == null) return lipsa; try { return Convert.ToInt64(Convert.ToDouble(v)); } catch { return lipsa; } }
    static bool B(Dictionary<string, object> d, string k) { object v; return d.TryGetValue(k, out v) && v is bool && (bool)v; }
    static bool Are(Dictionary<string, object> d, string k) { object v; return d.TryGetValue(k, out v) && v != null; }

    /* ---------- Intrarea: comenzile de stare se aplică pe loc, pașii intră la rând ---------- */
    static void Citeste()
    {
        var intrare = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false)); string linie;
        while ((linie = intrare.ReadLine()) != null)
        {
            Dictionary<string, object> c; try { c = json.Deserialize<Dictionary<string, object>>(linie); } catch { continue; }
            if (c == null) continue;
            string cmd = S(c, "cmd"); object id; c.TryGetValue("id", out id);
            try
            {
                if (cmd == "anuleaza") { anulat = true; armat = false; Raspunde(id, R(true)); }
                else if (cmd == "armeaza") { anulat = false; armatDe = Environment.TickCount + (int)L(c, "dupa", 0); mt0 = 0; armat = true; Raspunde(id, R(true)); }
                else if (cmd == "dezarmeaza") { armat = false; Raspunde(id, R(true)); }
                else if (cmd == "pilula") { peste.Pune(S(c, "text")); Raspunde(id, R(true)); }
                else if (cmd == "inceput") { anulat = false; cuOverlay = B(c, "overlay"); object bl; if (c.TryGetValue("blocate", out bl) && bl is System.Collections.ArrayList) { var l = new List<string>(); foreach (var x in (System.Collections.ArrayList)bl) if (x is string) l.Add((string)x); blocateUtilizator = l.ToArray(); } var r = R(true); r["tasta"] = (bool)peste.Invoke(new Func<bool>(() => Porneste(S(c, "tasta")))); peste.Pune(cuOverlay ? S(c, "text") : null); Raspunde(id, r); }
                else if (cmd == "sfarsit") { armat = false; peste.Invoke(new Action(Opreste)); peste.Pune(null); peste.Sterge(); Raspunde(id, R(true)); }
                else coada.Add(c);
            }
            catch (Exception e) { Raspunde(id, Rau("eroare", e.Message)); }
        }
        Environment.Exit(0); // serverul a plecat
    }
    static void Raspunde(object id, Dictionary<string, object> r) { r["id"] = id; Trimite(r); }

    static void Lucreaza()
    {
        foreach (var c in coada.GetConsumingEnumerable())
        {
            object id; c.TryGetValue("id", out id); Dictionary<string, object> r;
            try { r = Executa(S(c, "cmd"), c); }
            catch (Refuz e) { r = Rau(e.Cod, e.Message); }
            catch (ElementNotAvailableException) { r = Rau("ecran-schimbat", "Elementul nu mai există. Citește din nou ecranul."); }
            catch (Exception e) { r = Rau("esuat", e.GetType().Name + ": " + e.Message); }
            Raspunde(id, r);
        }
    }

    static Dictionary<string, object> Executa(string cmd, Dictionary<string, object> c)
    {
        if (cmd != null && CU_TINTA.Contains(cmd) && Are(c, "hwnd")) { var h = new IntPtr(L(c, "hwnd", 0)); if (W.IsWindow(h)) { var rad = Radacina(h); lock (lacatTinta) { if (rad != tinta) zona = Rectangle.Empty; tinta = rad; } } }
        if (cmd != null && CU_TINTA.Contains(cmd) && cmd != "focus") PazaBlocaj(Are(c, "hwnd") ? new IntPtr(L(c, "hwnd", 0)) : IntPtr.Zero, cmd != "arbore" || !Are(c, "hwnd"));
        switch (cmd)
        {
            // Pentru probe: ar însemna „omul a pus mâna” un clic la punctul acesta sau o tastă apăsată acum? Nu schimbă nimic.
            case "ar-prelua": { var r = R(true); r["preia"] = S(c, "fel") == "tasta" ? TastaInTinta() : InTinta((int)L(c, "x", 0), (int)L(c, "y", 0)); r["tinta"] = tinta.ToInt64(); return r; }
            case "salut": { var r = R(true); r["versiune"] = 1; return r; }
            case "ferestre": return Ferestre();
            case "focus": { var h = Hwnd(c); if (!AduInFata(h)) throw new Refuz("esuat", "Nu am putut aduce fereastra în față."); return R(true); }
            case "inchide": { var h = Hwnd(c); W.PostMessage(h, 0x0010, IntPtr.Zero, IntPtr.Zero); return R(true); }
            case "arbore": return Arbore(Hwnd(c), (int)L(c, "max", 1500));
            case "element-la": return ElementLa((int)L(c, "x", 0), (int)L(c, "y", 0));
            case "focalizat": return Focalizat();
            case "clic": return Clic(c);
            case "scrie": return Scrie(c);
            case "taste": return Taste(c);
            case "deruleaza": return Deruleaza(c);
            case "trage": return Trage(c);
            case "clipboard-citeste": { var r = R(true); r["text"] = PeSTA(() => Clipboard.ContainsText() ? Clipboard.GetText() : ""); return r; }
            case "clipboard-scrie": { string t = S(c, "text") ?? ""; PeSTA(() => { if (t.Length == 0) Clipboard.Clear(); else Clipboard.SetText(t); return ""; }); return R(true); }
            case "captura": return Captura(c);
            case "cursor": { W.POINT p; W.GetCursorPos(out p); var r = ElementLa(p.x, p.y); r["x"] = p.x; r["y"] = p.y; return r; }
            default: throw new Refuz("necunoscut", "Comandă necunoscută.");
        }
    }

    /* ---------- Ferestre ---------- */
    static IntPtr Hwnd(Dictionary<string, object> c) { var h = new IntPtr(L(c, "hwnd", 0)); if (h == IntPtr.Zero || !W.IsWindow(h)) throw new Refuz("lipsa", "Fereastra nu mai există."); return h; }
    static string Titlu(IntPtr h) { var s = new StringBuilder(512); W.GetWindowText(h, s, 512); return s.ToString(); }
    static string Clasa(IntPtr h) { var s = new StringBuilder(256); W.GetClassName(h, s, 256); return s.ToString(); }
    static uint Pid(IntPtr h) { uint p; W.GetWindowThreadProcessId(h, out p); return p; }
    static string Proces(uint pid) { try { return Process.GetProcessById((int)pid).ProcessName; } catch { return ""; } }
    static W.RECT Cadru(IntPtr h) { W.RECT r; if (W.DwmGetWindowAttribute(h, 9, out r, 16) != 0 || r.r <= r.l) W.GetWindowRect(h, out r); return r; }
    static IntPtr Radacina(IntPtr h) { var r = W.GetAncestor(h, 2); return r == IntPtr.Zero ? h : r; }
    // A doua apărare, aceeași regulă ca în pc-control.mjs: în ferestrele care rulează comenzi (terminal, Run, registry, Task Manager) se lucrează doar cu pasul aprobat pe card.
    static readonly HashSet<string> CONSOLE = new HashSet<string> { "cmd", "powershell", "powershell_ise", "pwsh", "windowsterminal", "wt", "conhost", "openconsole", "wsl", "wslhost", "bash", "mintty", "regedit", "regedt32", "taskmgr", "mmc", "mshta", "wscript", "cscript", "putty", "alacritty", "wezterm-gui", "cmder", "conemu", "conemu64" };
    static bool EConsola(IntPtr h)
    {
        if (h == IntPtr.Zero) return false; h = Radacina(h); string cl = Clasa(h);
        if (cl == "ConsoleWindowClass" || cl == "CASCADIA_HOSTING_WINDOW_CLASS") return true;
        uint pid = Pid(h); string p = Proces(pid).ToLowerInvariant(); if (CONSOLE.Contains(p)) return true;
        if (p == "applicationframehost") { string i = ProcesInterior(h, pid); if (i != null && CONSOLE.Contains(i.ToLowerInvariant())) return true; }
        string t = Titlu(h).Trim().ToLowerInvariant(); return cl == "#32770" && (t == "run" || t == "executare");
    }
    static void PazaConsola(Dictionary<string, object> c, IntPtr h)
    {
        if (B(c, "aprobat")) return;
        if (EConsola(h) || EConsola(W.GetForegroundWindow())) throw new Refuz("consola", "E o fereastră care rulează comenzi. Acolo lucrez doar cu acordul tău la fiecare pas.");
    }
    // Aplicațiile din Magazin stau într-o fereastră-gazdă (ApplicationFrameHost); numele adevărat e al procesului din interior.
    static string ProcesInterior(IntPtr h, uint gazda)
    {
        string gasit = null;
        W.EnumChildWindows(h, (k, l) => { uint p = Pid(k); if (p != gazda && p != 0) { gasit = Proces(p); return false; } return true; }, IntPtr.Zero);
        return gasit;
    }
    static Dictionary<string, object> DespreFereastra(IntPtr h)
    {
        uint pid = Pid(h); string proc = Proces(pid), interior = proc == "ApplicationFrameHost" ? ProcesInterior(h, pid) : null; var r = Cadru(h);
        string[] id = Identitate(interior != null ? PidInterior(h, pid) : pid);
        return new Dictionary<string, object> { { "hwnd", h.ToInt64() }, { "titlu", Titlu(h) }, { "proc", interior ?? proc }, { "gazda", interior != null ? proc : "" }, { "clasa", Clasa(h) }, { "pid", (long)pid },
            { "produs", id[0] }, { "original", id[1] }, { "min", W.IsIconic(h) }, { "r", new[] { r.l, r.t, r.r - r.l, r.b - r.t } } };
    }
    static uint PidInterior(IntPtr h, uint gazda) { uint gasit = gazda; W.EnumChildWindows(h, (k, l) => { uint p = Pid(k); if (p != gazda && p != 0) { gasit = p; return false; } return true; }, IntPtr.Zero); return gasit; }
    // M11: cine e programul după fișierul lui (produs, descriere, numele original), nu doar după numele procesului, care se schimbă cu o redenumire.
    static readonly Dictionary<uint, string[]> identitati = new Dictionary<uint, string[]>();
    static string[] Identitate(uint pid)
    {
        lock (identitati)
        {
            string[] v; if (identitati.TryGetValue(pid, out v)) return v;
            v = new[] { "", "" };
            try { var f = Process.GetProcessById((int)pid).MainModule.FileVersionInfo; v = new[] { Taie(((f.ProductName ?? "") + " " + (f.FileDescription ?? "")).Trim(), 200), Taie(f.OriginalFilename ?? "", 100) }; } catch { }
            if (identitati.Count > 500) identitati.Clear(); identitati[pid] = v; return v;
        }
    }
    // A doua apărare pentru lista de blocaj: managerii de parole și aplicațiile de bani, după proces, produs sau numele original, plus lista utilizatorului (trimisă la „inceput”).
    static readonly string[] BLOCATE_FIX = { "keepass", "keepassxc", "bitwarden", "1password", "lastpass", "dashlane", "nordpass", "enpass", "roboform", "authy", "keeper", "proton pass", "protonpass",
        "revolut", "binance", "ledger live", "exodus", "trezor", "electrum", "metatrader", "trader workstation", "coinbase", "kraken", "bitpanda", "etoro", "atomic wallet" };
    public static string[] blocateUtilizator = new string[0];
    static string Simplu(string t) { var sb = new StringBuilder(" "); foreach (char ch in (t ?? "").ToLowerInvariant().Normalize(NormalizationForm.FormD)) { var cat = System.Globalization.CharUnicodeInfo.GetUnicodeCategory(ch); if (cat == System.Globalization.UnicodeCategory.NonSpacingMark) continue; sb.Append(char.IsLetterOrDigit(ch) ? ch : ' '); } return System.Text.RegularExpressions.Regex.Replace(sb.ToString() + " ", " +", " "); }
    static bool EBlocata(IntPtr h)
    {
        if (h == IntPtr.Zero) return false; h = Radacina(h); uint pid = Pid(h); string proc = Proces(pid);
        if (proc == "ApplicationFrameHost") pid = PidInterior(h, pid);
        var id = Identitate(pid); string tot = Simplu(Proces(pid) + " " + id[0] + " " + id[1].Replace(".exe", "").Replace(".EXE", ""));
        foreach (var b in BLOCATE_FIX) if (tot.Contains(" " + b + " ")) return true;
        string totT = Simplu(Proces(pid) + " " + id[0] + " " + id[1] + " " + Titlu(h));
        foreach (var b in blocateUtilizator) { string x = Simplu(b).Trim(); if (x.Length >= 2 && totT.Contains(" " + x + " ")) return true; }
        return false;
    }
    static void PazaBlocaj(IntPtr h, bool siFata)
    {
        if (EBlocata(h) || (siFata && EBlocata(W.GetForegroundWindow()))) throw new Refuz("blocat", "Fereastra e blocată (parole, bani sau aleasă de tine). Jarvis nu lucrează în ea.");
    }
    // Calculatorul e blocat? Windows o spune pentru sesiunea de acum (WTSSessionInfoEx: semnul 0 înseamnă blocat). Pe Windows 11 ecranul de blocare e al procesului LockApp și nu apare
    // printre ferestrele obișnuite, deci nu ajunge să-i căutăm clasa. Dacă Windows nu răspunde, rămâne ce se vede: fereastra din față.
    static bool SesiuneBlocata(IntPtr fata)
    {
        try { IntPtr d; int n; if (W.WTSQuerySessionInformationW(IntPtr.Zero, -1, 25, out d, out n)) { try { if (n >= 20 && Marshal.ReadInt32(d, 0) == 1 && Marshal.ReadInt32(d, 16) == 0) return true; } finally { W.WTSFreeMemory(d); } } } catch { }
        if (fata == IntPtr.Zero) return false;
        string p = Proces(Pid(fata)).ToLowerInvariant(); return p == "lockapp" || p == "logonui";
    }
    static Dictionary<string, object> Ferestre()
    {
        var lista = new List<object>(); IntPtr fata = Radacina(W.GetForegroundWindow()); bool blocat = SesiuneBlocata(fata);
        W.EnumWindows((h, l) =>
        {
            if (!W.IsWindowVisible(h) || h == peste.Handle) return true;
            if (Clasa(h).StartsWith("LockScreen")) blocat = true; // ecranul de blocare e deasupra: mouse-ul și tastatura nu ajung la ferestre
            int ascunsa; if (W.DwmGetWindowAttribute(h, 14, out ascunsa, 4) == 0 && ascunsa != 0) return true;
            int ex = W.GetWindowLong(h, -20); string t = Titlu(h);
            if (t.Length == 0 || (ex & 0x80) != 0) return true; // fără titlu sau fereastră-unealtă
            var r = Cadru(h); if (!W.IsIconic(h) && (r.r - r.l < 40 || r.b - r.t < 30)) return true;
            var d = DespreFereastra(h); d["fata"] = h == fata; lista.Add(d); return true;
        }, IntPtr.Zero);
        var rez = R(true); rez["lista"] = lista; rez["fata"] = fata.ToInt64(); rez["blocat"] = blocat;
        if (fata != IntPtr.Zero) rez["inFata"] = DespreFereastra(fata);
        return rez;
    }
    static bool EInFata(IntPtr h) { var f = W.GetForegroundWindow(); return f == h || Radacina(f) == h || W.GetAncestor(f, 3) == h || (f != IntPtr.Zero && Pid(f) == Pid(h) && W.GetAncestor(h, 3) == W.GetAncestor(f, 3)); }
    static bool AduInFata(IntPtr h)
    {
        if (EInFata(h) && !W.IsIconic(h)) return true;
        if (W.IsIconic(h)) W.ShowWindow(h, 9);
        // Windows lasă schimbarea ferestrei din față doar după o apăsare de tastă: un Alt trimis de noi, cu semn.
        Tasta(0x12, false, false); Tasta(0x12, true, false);
        W.SetForegroundWindow(h);
        for (int i = 0; i < 10; i++) { Thread.Sleep(40); if (EInFata(h)) return true; }
        return EInFata(h);
    }

    /* ---------- Arborele UI Automation ---------- */
    static readonly AutomationProperty[] PROPRIETATI = {
        AutomationElement.NameProperty, AutomationElement.ControlTypeProperty, AutomationElement.AutomationIdProperty, AutomationElement.ClassNameProperty, AutomationElement.BoundingRectangleProperty,
        AutomationElement.IsEnabledProperty, AutomationElement.IsOffscreenProperty, AutomationElement.IsPasswordProperty, AutomationElement.HasKeyboardFocusProperty, AutomationElement.IsKeyboardFocusableProperty,
        AutomationElement.IsInvokePatternAvailableProperty, AutomationElement.IsValuePatternAvailableProperty, AutomationElement.IsTogglePatternAvailableProperty, AutomationElement.IsSelectionItemPatternAvailableProperty,
        AutomationElement.IsExpandCollapsePatternAvailableProperty, AutomationElement.IsScrollPatternAvailableProperty, AutomationElement.IsTextPatternAvailableProperty,
        ValuePattern.ValueProperty, ValuePattern.IsReadOnlyProperty, TogglePattern.ToggleStateProperty, SelectionItemPattern.IsSelectedProperty, ExpandCollapsePattern.ExpandCollapseStateProperty };
    static CacheRequest Cerere()
    {
        var c = new CacheRequest { TreeFilter = Automation.ControlViewCondition, TreeScope = TreeScope.Element | TreeScope.Children, AutomationElementMode = AutomationElementMode.Full };
        foreach (var p in PROPRIETATI) c.Add(p); return c;
    }
    static object P(AutomationElement e, AutomationProperty p) { try { var v = e.GetCachedPropertyValue(p, true); return v == AutomationElement.NotSupported ? null : v; } catch { return null; } }
    static bool PB(AutomationElement e, AutomationProperty p) { var v = P(e, p); return v is bool && (bool)v; }
    static string Taie(string s, int n) { if (s == null) return ""; return s.Length > n ? s.Substring(0, n) : s; }
    static string Tip(AutomationElement e) { var t = P(e, AutomationElement.ControlTypeProperty) as ControlType; return t == null ? "" : t.ProgrammaticName.Replace("ControlType.", ""); }

    static Dictionary<string, object> Arbore(IntPtr hwnd, int max)
    {
        var cerere = Cerere(); var noduri = new List<object>(); var elemente = new List<AutomationElement>(); var ceas = Stopwatch.StartNew(); bool trunchiat = false; int texte = 0;
        AutomationElement radacina; using (cerere.Activate()) { radacina = AutomationElement.FromHandle(hwnd).GetUpdatedCache(cerere); }
        var stiva = new Stack<KeyValuePair<AutomationElement, int>>(); stiva.Push(new KeyValuePair<AutomationElement, int>(radacina, 0));
        while (stiva.Count > 0)
        {
            if (noduri.Count >= max || ceas.ElapsedMilliseconds > 6000) { trunchiat = true; break; }
            var per = stiva.Pop(); var e = per.Key; int adancime = per.Value;
            string tip = Tip(e); bool parola = PB(e, AutomationElement.IsPasswordProperty), afara = PB(e, AutomationElement.IsOffscreenProperty);
            object rv = P(e, AutomationElement.BoundingRectangleProperty); var rect = rv is System.Windows.Rect ? (System.Windows.Rect)rv : System.Windows.Rect.Empty;
            string valoare = parola ? "" : P(e, ValuePattern.ValueProperty) as string;
            // Textul unui document (Notepad, Word) nu vine ca valoare: se citește prin TextPattern, doar începutul.
            if (!parola && !afara && string.IsNullOrEmpty(valoare) && (tip == "Document" || tip == "Edit") && PB(e, AutomationElement.IsTextPatternAvailableProperty) && texte < 4)
            { texte++; try { object tp; if (e.TryGetCurrentPattern(TextPattern.Pattern, out tp)) valoare = ((TextPattern)tp).DocumentRange.GetText(4000); } catch { } }
            var stari = new StringBuilder();
            if (!PB(e, AutomationElement.IsEnabledProperty)) stari.Append('o'); if (afara) stari.Append('a'); if (parola) stari.Append('p');
            if (PB(e, AutomationElement.HasKeyboardFocusProperty)) stari.Append('f'); if (PB(e, AutomationElement.IsKeyboardFocusableProperty)) stari.Append('k');
            if (PB(e, AutomationElement.IsInvokePatternAvailableProperty)) stari.Append('i');
            if (PB(e, AutomationElement.IsValuePatternAvailableProperty) && !PB(e, ValuePattern.IsReadOnlyProperty)) stari.Append('v');
            if (PB(e, AutomationElement.IsTogglePatternAvailableProperty)) { stari.Append('t'); var ts = P(e, TogglePattern.ToggleStateProperty); if (ts is ToggleState && (ToggleState)ts == ToggleState.On) stari.Append('B'); }
            if (PB(e, AutomationElement.IsSelectionItemPatternAvailableProperty)) { stari.Append('s'); if (PB(e, SelectionItemPattern.IsSelectedProperty)) stari.Append('S'); }
            if (PB(e, AutomationElement.IsExpandCollapsePatternAvailableProperty)) { stari.Append('e'); var es = P(e, ExpandCollapsePattern.ExpandCollapseStateProperty); if (es is ExpandCollapseState && (ExpandCollapseState)es == ExpandCollapseState.Expanded) stari.Append('E'); }
            if (PB(e, AutomationElement.IsScrollPatternAvailableProperty)) stari.Append('d');
            var n = new Dictionary<string, object> { { "d", adancime }, { "t", tip }, { "n", Taie(P(e, AutomationElement.NameProperty) as string, 300) }, { "s", stari.ToString() } };
            if (!string.IsNullOrEmpty(valoare)) n["v"] = Taie(valoare, 4000);
            string aid = P(e, AutomationElement.AutomationIdProperty) as string; if (!string.IsNullOrEmpty(aid)) n["a"] = Taie(aid, 80);
            string cls = P(e, AutomationElement.ClassNameProperty) as string; if (!string.IsNullOrEmpty(cls)) n["c"] = Taie(cls, 80);
            if (!rect.IsEmpty && !double.IsInfinity(rect.Width)) n["r"] = new[] { (int)rect.X, (int)rect.Y, (int)rect.Width, (int)rect.Height };
            noduri.Add(n); elemente.Add(e);
            // Ce e în afara ecranului (rândurile nederulate ale unei liste lungi) nu se mai desface: ar umple arborele degeaba.
            if (adancime >= 60 || (afara && adancime > 1)) continue;
            AutomationElement cu; try { using (cerere.Activate()) { cu = adancime == 0 ? e : e.GetUpdatedCache(cerere); } } catch { continue; }
            var copii = cu.CachedChildren; for (int i = copii.Count - 1; i >= 0; i--) stiva.Push(new KeyValuePair<AutomationElement, int>(copii[i], adancime + 1));
        }
        ultime = elemente; instantaneu++;
        var r = R(true); r["s"] = instantaneu; r["noduri"] = noduri; r["trunchiat"] = trunchiat; r["fereastra"] = DespreFereastra(hwnd);
        W.POINT cp; W.GetCursorPos(out cp); r["cursor"] = new[] { cp.x, cp.y };
        return r;
    }
    static AutomationElement Element(Dictionary<string, object> c)
    {
        if (L(c, "s", -1) != instantaneu) throw new Refuz("ecran-schimbat", "Ecranul a fost citit din nou între timp. Folosește numerele din ultima citire.");
        long i = L(c, "idx", -1); if (i < 0 || i >= ultime.Count) throw new Refuz("lipsa", "Elementul acesta nu există în ultima citire.");
        return ultime[(int)i];
    }
    static Dictionary<string, object> DespreElement(AutomationElement e)
    {
        var r = R(true); var i = e.Current;
        r["n"] = Taie(i.Name, 200); r["t"] = i.ControlType.ProgrammaticName.Replace("ControlType.", ""); r["a"] = Taie(i.AutomationId, 80); r["pw"] = i.IsPassword;
        return r;
    }
    static Dictionary<string, object> ElementLa(int x, int y)
    {
        var h = Radacina(W.WindowFromPoint(new W.POINT { x = x, y = y })); Dictionary<string, object> r;
        try { r = DespreElement(AutomationElement.FromPoint(new System.Windows.Point(x, y))); } catch { r = R(true); r["n"] = ""; r["t"] = ""; r["a"] = ""; r["pw"] = false; }
        r["hwnd"] = h.ToInt64(); if (h != IntPtr.Zero) r["fereastra"] = DespreFereastra(h); return r;
    }
    static Dictionary<string, object> Focalizat()
    {
        Dictionary<string, object> r; try { r = DespreElement(AutomationElement.FocusedElement); } catch { r = R(true); r["n"] = ""; r["t"] = ""; r["a"] = ""; r["pw"] = false; }
        var h = Radacina(W.GetForegroundWindow()); r["hwnd"] = h.ToInt64(); if (h != IntPtr.Zero) r["fereastra"] = DespreFereastra(h); return r;
    }

    /* ---------- Mouse și tastatură ---------- */
    static void Trimis(W.INPUT[] i) { if (W.SendInput((uint)i.Length, i, Marshal.SizeOf(typeof(W.INPUT))) == 0) throw new Refuz("esuat", "Windows nu a primit intrarea (fereastra are drepturi mai mari decât Jarvis)."); }
    static W.INPUT Mouse(uint steag, int x, int y, uint date)
    {
        var i = new W.INPUT { type = 0 }; i.u.mi = new W.MOUSEINPUT { dwFlags = steag, mouseData = date, dwExtraInfo = W.SEMN };
        if ((steag & 0x8000) != 0)
        {
            int vx = W.GetSystemMetrics(76), vy = W.GetSystemMetrics(77), vw = W.GetSystemMetrics(78), vh = W.GetSystemMetrics(79);
            i.u.mi.dx = (int)Math.Round((x - vx) * 65535.0 / Math.Max(1, vw - 1)); i.u.mi.dy = (int)Math.Round((y - vy) * 65535.0 / Math.Max(1, vh - 1));
        }
        return i;
    }
    static void Muta(int x, int y) { Trimis(new[] { Mouse(0x0001 | 0x8000 | 0x4000, x, y, 0) }); }
    static readonly HashSet<ushort> EXTINSE = new HashSet<ushort> { 0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x2D, 0x2E, 0x5B, 0x5C };
    static void Tasta(ushort vk, bool sus, bool verifica)
    {
        var i = new W.INPUT { type = 1 }; i.u.ki = new W.KEYBDINPUT { wVk = vk, dwFlags = (sus ? 2u : 0u) | (EXTINSE.Contains(vk) ? 1u : 0u), dwExtraInfo = W.SEMN };
        if (verifica) Trimis(new[] { i }); else W.SendInput(1, new[] { i }, Marshal.SizeOf(typeof(W.INPUT)));
    }
    // Apăsarea și ridicarea pleacă pe rând, nu la pachet: două litere sosite deodată ajung la unele aplicații ca aceeași literă de două ori („17” ieșea „77”).
    static void Litera(char c)
    {
        var jos = new W.INPUT { type = 1 }; jos.u.ki = new W.KEYBDINPUT { wScan = c, dwFlags = 4, dwExtraInfo = W.SEMN };
        var sus = new W.INPUT { type = 1 }; sus.u.ki = new W.KEYBDINPUT { wScan = c, dwFlags = 4 | 2, dwExtraInfo = W.SEMN };
        Trimis(new[] { jos }); Thread.Sleep(1); Trimis(new[] { sus });
    }
    static readonly Dictionary<string, ushort> TASTE = new Dictionary<string, ushort> {
        { "ctrl", 0x11 }, { "shift", 0x10 }, { "alt", 0x12 }, { "win", 0x5B }, { "enter", 0x0D }, { "tab", 0x09 }, { "esc", 0x1B }, { "space", 0x20 }, { "backspace", 0x08 }, { "delete", 0x2E }, { "insert", 0x2D },
        { "home", 0x24 }, { "end", 0x23 }, { "pageup", 0x21 }, { "pagedown", 0x22 }, { "left", 0x25 }, { "up", 0x26 }, { "right", 0x27 }, { "down", 0x28 }, { "pause", 0x13 }, { "printscreen", 0x2C }, { "menu", 0x5D } };
    static ushort Vk(string nume)
    {
        nume = nume.ToLowerInvariant(); ushort v; if (TASTE.TryGetValue(nume, out v)) return v;
        int f; if (nume.Length >= 2 && nume[0] == 'f' && int.TryParse(nume.Substring(1), out f) && f >= 1 && f <= 24) return (ushort)(0x70 + f - 1);
        if (nume.Length == 1) { char c = nume[0]; if (c >= 'a' && c <= 'z') return (ushort)(c - 32); if (c >= '0' && c <= '9') return c; short s = W.VkKeyScan(c); if (s != -1) return (ushort)(s & 0xFF); }
        throw new Refuz("gresit", "Nu cunosc tasta „" + nume + "”.");
    }
    static void CereFata(Dictionary<string, object> c)
    {
        if (!Are(c, "hwnd")) throw new Refuz("gresit", "Lipsește fereastra.");
        var h = Hwnd(c); if (!AduInFata(h)) throw new Refuz("alta-fereastra", "Fereastra cerută nu e în față și nu am putut-o aduce. Nu scriu în altă fereastră.");
    }
    static void Oprit() { if (anulat) throw new Refuz("oprit", "Oprit de utilizator."); }

    static Dictionary<string, object> Clic(Dictionary<string, object> c)
    {
        Oprit(); string buton = S(c, "buton") ?? "stanga"; bool dublu = B(c, "dublu"); int x, y; var r = R(true);
        if (Are(c, "idx"))
        {
            var e = Element(c); var rect = e.Current.BoundingRectangle; bool areRect = !rect.IsEmpty && rect.Width > 0 && !double.IsInfinity(rect.Width);
            if (areRect) peste.Arata(new Rectangle((int)rect.X, (int)rect.Y, (int)rect.Width, (int)rect.Height), (int)(rect.X + rect.Width / 2), (int)(rect.Y + rect.Height / 2));
            // Întâi pe calea aplicației (fără mouse): merge și când fereastra e acoperită și nu îi ia omului cursorul.
            if (Are(c, "hwnd")) PazaConsola(c, Hwnd(c));
            if (!B(c, "mouse") && buton == "stanga" && !dublu && e.Current.IsEnabled)
            {
                string cum = PeTipar(e); if (cum != null) { if (cuOverlay) Thread.Sleep(160); r["cum"] = cum; return r; }
            }
            if (!areRect) throw new Refuz("esuat", "Elementul nu are loc pe ecran. Derulează până la el sau alege altul.");
            System.Windows.Point p; if (e.TryGetClickablePoint(out p)) { x = (int)p.X; y = (int)p.Y; } else { x = (int)(rect.X + rect.Width / 2); y = (int)(rect.Y + rect.Height / 2); }
        }
        else { x = (int)L(c, "x", 0); y = (int)L(c, "y", 0); peste.Arata(Rectangle.Empty, x, y); }
        PuneZona(new Rectangle(x - 90, y - 90, 180, 180));
        CereFata(c); var fer = Hwnd(c); var sub = W.WindowFromPoint(new W.POINT { x = x, y = y }); PazaConsola(c, fer); if (EConsola(sub) && !B(c, "aprobat")) throw new Refuz("consola", "E o fereastră care rulează comenzi. Acolo lucrez doar cu acordul tău la fiecare pas.");
        if (Radacina(sub) != fer && Pid(sub) != Pid(fer) && W.GetAncestor(sub, 3) != fer) throw new Refuz("acoperit", "Locul acela e acoperit de altă fereastră.");
        if (cuOverlay) Thread.Sleep(160); Oprit();
        uint jos = buton == "dreapta" ? 0x0008u : buton == "mijloc" ? 0x0020u : 0x0002u, sus = buton == "dreapta" ? 0x0010u : buton == "mijloc" ? 0x0040u : 0x0004u;
        Muta(x, y); Thread.Sleep(40);
        Trimis(new[] { Mouse(jos, 0, 0, 0), Mouse(sus, 0, 0, 0) });
        if (dublu) { Thread.Sleep(70); Trimis(new[] { Mouse(jos, 0, 0, 0), Mouse(sus, 0, 0, 0) }); }
        r["cum"] = "mouse"; r["x"] = x; r["y"] = y; return r;
    }
    // Un buton care deschide un dialog ține apelul blocat până se închide dialogul: de aceea apelul stă pe alt fir, cu timp limitat.
    static string PeTipar(AutomationElement e)
    {
        object p; string cum = null; Action f = null;
        if (e.TryGetCurrentPattern(InvokePattern.Pattern, out p)) { var x = (InvokePattern)p; f = () => x.Invoke(); cum = "apasat"; }
        else if (e.TryGetCurrentPattern(TogglePattern.Pattern, out p)) { var x = (TogglePattern)p; f = () => x.Toggle(); cum = "comutat"; }
        else if (e.TryGetCurrentPattern(SelectionItemPattern.Pattern, out p)) { var x = (SelectionItemPattern)p; f = () => x.Select(); cum = "ales"; }
        else if (e.TryGetCurrentPattern(ExpandCollapsePattern.Pattern, out p)) { var x = (ExpandCollapsePattern)p; f = () => { if (x.Current.ExpandCollapseState == ExpandCollapseState.Expanded) x.Collapse(); else x.Expand(); }; cum = "desfacut"; }
        if (f == null) return null;
        Exception gresit = null; var fir = new Thread(() => { try { f(); } catch (Exception ex) { gresit = ex; } }) { IsBackground = true }; fir.Start();
        if (fir.Join(1500) && gresit != null) return null; // nu a mers așa: rămâne mouse-ul
        return cum;
    }

    static Dictionary<string, object> Scrie(Dictionary<string, object> c)
    {
        Oprit(); string text = S(c, "text") ?? ""; var r = R(true);
        if (Are(c, "hwnd")) PazaConsola(c, Hwnd(c));
        if (Are(c, "idx"))
        {
            var e = Element(c); var i = e.Current;
            if (i.IsPassword) throw new Refuz("secret", "E un câmp de parolă. Acolo scrie doar utilizatorul.");
            var rect = i.BoundingRectangle; if (!rect.IsEmpty && rect.Width > 0 && !double.IsInfinity(rect.Width)) { var loc = new Rectangle((int)rect.X, (int)rect.Y, (int)rect.Width, (int)rect.Height); peste.Arata(loc, (int)(rect.X + 12), (int)(rect.Y + rect.Height / 2)); loc.Inflate(40, 40); PuneZona(loc); }
            object p;
            if (B(c, "inlocuieste") && e.TryGetCurrentPattern(ValuePattern.Pattern, out p) && !((ValuePattern)p).Current.IsReadOnly) { ((ValuePattern)p).SetValue(text); r["cum"] = "valoare"; return r; }
            CereFata(c); try { e.SetFocus(); } catch { } Thread.Sleep(120);
        }
        else CereFata(c);
        PazaConsola(c, Hwnd(c));
        // A doua apărare: oricum ar fi ajuns focusul acolo, într-un câmp de parolă nu se scrie.
        try { if (AutomationElement.FocusedElement.Current.IsPassword) throw new Refuz("secret", "E un câmp de parolă. Acolo scrie doar utilizatorul."); } catch (Refuz) { throw; } catch { }
        if (B(c, "inlocuieste")) { Tasta(0x11, false, true); Tasta(0x41, false, true); Tasta(0x41, true, true); Tasta(0x11, true, true); Thread.Sleep(40); }
        var fer = Hwnd(c); text = text.Replace("\r\n", "\n").Replace('\r', '\n');
        // Ce era în câmp înainte, ca la sfârșit să se vadă dacă a ajuns exact ce s-a scris (unde aplicația lasă câmpul citit).
        string inainte = B(c, "inlocuieste") ? null : TextFocalizat(); bool citibil = B(c, "inlocuieste") ? TextFocalizat() != null : inainte != null;
        int scrise = Tasteaza(text, fer, 5); r["cum"] = "taste"; r["scrise"] = scrise;
        if (citibil && text.Length > 0 && text.Length <= 20000 && text.IndexOf('\t') < 0)
        {
            Thread.Sleep(90); string dupa = TextFocalizat(); bool bun = dupa != null && dupa.Contains(text);
            // O literă dublată sau pierdută pe drum: dacă s-a adăugat exact cât s-a scris, șterg bucata și o scriu încă o dată, mai rar.
            if (!bun && dupa != null && inainte != null && dupa.Length - inainte.Length == text.Length && text.IndexOf('\n') < 0)
            {
                for (int k = 0; k < text.Length; k++) { if (anulat) throw new Refuz("oprit", "Oprit de utilizator."); if ((k & 15) == 0 && !EInFata(fer)) throw new Refuz("alta-fereastra", "Fereastra s-a schimbat în timp ce corectam."); Tasta(0x08, false, true); Tasta(0x08, true, true); Thread.Sleep(4); }
                Thread.Sleep(60); Tasteaza(text, fer, 25); Thread.Sleep(120); dupa = TextFocalizat(); bun = dupa != null && dupa.Contains(text); r["rescris"] = true;
            }
            if (dupa != null) r["verificat"] = bun;
        }
        return r;
    }
    /// Scrie textul literă cu literă în fereastra din față. `ragaz` = milisecunde între litere.
    static int Tasteaza(string text, IntPtr fer, int ragaz)
    {
        int scrise = 0;
        foreach (char ch in text)
        {
            if (anulat) throw new Refuz("oprit", "Oprit de utilizator.");
            if ((scrise & 15) == 0 && !EInFata(fer)) throw new Refuz("alta-fereastra", "Fereastra s-a schimbat în timp ce scriam. M-am oprit după " + scrise + " caractere.");
            // Rând nou cu Shift+Enter: în aplicațiile de mesaje Enter simplu ar trimite.
            if (ch == '\n') { Tasta(0x10, false, true); Tasta(0x0D, false, true); Tasta(0x0D, true, true); Tasta(0x10, true, true); }
            else if (ch == '\t') { Tasta(0x09, false, true); Tasta(0x09, true, true); }
            else Litera(ch);
            // Câte o literă pe rând, cu răgaz: trimise prea repede, unele aplicații (Notepad nou) dublează o literă și pierd alta.
            Thread.Sleep((++scrise & 7) == 0 ? ragaz + 7 : ragaz);
        }
        return scrise;
    }
    /// Textul din câmpul în care e cursorul, cu rânduri „\n”; null dacă aplicația nu îl lasă citit sau e parolă.
    static string TextFocalizat()
    {
        try
        {
            var e = AutomationElement.FocusedElement; if (e == null || e.Current.IsPassword) return null; object p; string t = null;
            if (e.TryGetCurrentPattern(TextPattern.Pattern, out p)) t = ((TextPattern)p).DocumentRange.GetText(200000);
            else if (e.TryGetCurrentPattern(ValuePattern.Pattern, out p)) t = ((ValuePattern)p).Current.Value;
            return t == null ? null : t.Replace("\r\n", "\n").Replace('\r', '\n');
        }
        catch { return null; }
    }

    static Dictionary<string, object> Taste(Dictionary<string, object> c)
    {
        Oprit(); CereFata(c); object l; c.TryGetValue("taste", out l); var nume = new List<ushort>();
        var lista = l as System.Collections.IEnumerable; if (lista == null || l is string) throw new Refuz("gresit", "Lipsesc tastele.");
        foreach (var x in lista) nume.Add(Vk(Convert.ToString(x)));
        if (nume.Count == 0 || nume.Count > 5) throw new Refuz("gresit", "O combinație are între 1 și 5 taste.");
        // Tasta Windows (meniul Start, fereastra Run) și ferestrele cu comenzi: doar pasul aprobat pe card.
        if ((nume.Contains(0x5B) || nume.Contains(0x5C)) && !B(c, "aprobat")) throw new Refuz("consola", "Tasta Windows merge doar cu acordul tău pentru pasul acesta.");
        PazaConsola(c, Hwnd(c));
        // Ca la scris: în câmpul de parolă nu ajunge nicio tastă (nici lipire).
        try { if (AutomationElement.FocusedElement.Current.IsPassword) throw new Refuz("secret", "Focusul e într-un câmp de parolă. Acolo scrie doar utilizatorul."); } catch (Refuz) { throw; } catch { }
        int apasate = 0;
        try { foreach (var v in nume) { Tasta(v, false, true); apasate++; Thread.Sleep(15); } }
        finally { for (int i = apasate - 1; i >= 0; i--) Tasta(nume[i], true, false); }
        return R(true);
    }

    static Dictionary<string, object> Deruleaza(Dictionary<string, object> c)
    {
        Oprit(); string dir = S(c, "directie") ?? "jos"; int cat = (int)Math.Max(1, Math.Min(20, L(c, "cantitate", 3))); int x, y;
        if (Are(c, "idx"))
        {
            var e = Element(c); object p;
            if (e.TryGetCurrentPattern(ScrollPattern.Pattern, out p))
            {
                var sp = (ScrollPattern)p; var pas = cat >= 5 ? ScrollAmount.LargeIncrement : ScrollAmount.SmallIncrement; var inapoi = cat >= 5 ? ScrollAmount.LargeDecrement : ScrollAmount.SmallDecrement;
                int ori = cat >= 5 ? 1 : cat;
                for (int i = 0; i < ori; i++)
                {
                    if (dir == "jos" && sp.Current.VerticallyScrollable) sp.ScrollVertical(pas); else if (dir == "sus" && sp.Current.VerticallyScrollable) sp.ScrollVertical(inapoi);
                    else if (dir == "dreapta" && sp.Current.HorizontallyScrollable) sp.ScrollHorizontal(pas); else if (dir == "stanga" && sp.Current.HorizontallyScrollable) sp.ScrollHorizontal(inapoi);
                }
                var r0 = R(true); r0["cum"] = "tipar"; return r0;
            }
            var rect = e.Current.BoundingRectangle; x = (int)(rect.X + rect.Width / 2); y = (int)(rect.Y + rect.Height / 2);
        }
        else if (Are(c, "x")) { x = (int)L(c, "x", 0); y = (int)L(c, "y", 0); }
        else { var k = Cadru(Hwnd(c)); x = (k.l + k.r) / 2; y = (k.t + k.b) / 2; }
        CereFata(c); Muta(x, y); Thread.Sleep(40);
        bool orizontal = dir == "stanga" || dir == "dreapta"; int semn = dir == "jos" || dir == "stanga" ? -1 : 1;
        for (int i = 0; i < cat; i++) { Oprit(); Trimis(new[] { Mouse(orizontal ? 0x1000u : 0x0800u, 0, 0, unchecked((uint)(semn * 120))) }); Thread.Sleep(25); }
        var r = R(true); r["cum"] = "mouse"; return r;
    }

    static Dictionary<string, object> Trage(Dictionary<string, object> c)
    {
        Oprit(); CereFata(c); PazaConsola(c, Hwnd(c)); int x1 = (int)L(c, "x", 0), y1 = (int)L(c, "y", 0), x2 = (int)L(c, "x2", 0), y2 = (int)L(c, "y2", 0);
        peste.Arata(Rectangle.Empty, x1, y1); if (cuOverlay) Thread.Sleep(160);
        Muta(x1, y1); Thread.Sleep(60); Trimis(new[] { Mouse(0x0002, 0, 0, 0) }); Thread.Sleep(80);
        try { for (int i = 1; i <= 16; i++) { if (anulat) break; Muta(x1 + (x2 - x1) * i / 16, y1 + (y2 - y1) * i / 16); Thread.Sleep(18); } peste.Arata(Rectangle.Empty, x2, y2); Thread.Sleep(60); }
        finally { W.SendInput(1, new[] { Mouse(0x0004, 0, 0, 0) }, Marshal.SizeOf(typeof(W.INPUT))); }
        Oprit(); return R(true);
    }

    static string PeSTA(Func<string> f)
    {
        string rez = null; Exception gresit = null; var t = new Thread(() => { try { rez = f(); } catch (Exception e) { gresit = e; } }); t.SetApartmentState(ApartmentState.STA); t.Start(); t.Join(4000);
        if (gresit != null) throw new Refuz("esuat", "Clipboardul e ocupat de altă aplicație."); return rez ?? "";
    }

    /* ---------- Captura de ecran, micșorată ---------- */
    static Dictionary<string, object> Captura(Dictionary<string, object> c)
    {
        Rectangle zona;
        if (Are(c, "l") && Are(c, "h")) zona = new Rectangle((int)L(c, "x", 0), (int)L(c, "y", 0), (int)L(c, "l", 0), (int)L(c, "h", 0));
        else if (Are(c, "hwnd")) { var k = Cadru(Hwnd(c)); zona = Rectangle.FromLTRB(k.l, k.t, k.r, k.b); }
        else if (B(c, "tot")) zona = SystemInformation.VirtualScreen;
        else { W.POINT p; W.GetCursorPos(out p); zona = Screen.FromPoint(new Point(p.x, p.y)).Bounds; }
        zona.Intersect(SystemInformation.VirtualScreen); if (zona.Width < 4 || zona.Height < 4) throw new Refuz("gresit", "Zona cerută nu e pe ecran.");
        int max = (int)Math.Max(320, Math.Min(2400, L(c, "max", 1280))); double scara = Math.Min(1.0, (double)max / Math.Max(zona.Width, zona.Height));
        int w = Math.Max(1, (int)Math.Round(zona.Width * scara)), h = Math.Max(1, (int)Math.Round(zona.Height * scara));
        using (var intreg = new Bitmap(zona.Width, zona.Height, PixelFormat.Format24bppRgb))
        {
            using (var g = Graphics.FromImage(intreg)) g.CopyFromScreen(zona.Left, zona.Top, 0, 0, zona.Size, CopyPixelOperation.SourceCopy);
            using (var mic = new Bitmap(w, h, PixelFormat.Format24bppRgb))
            {
                using (var g = Graphics.FromImage(mic)) { g.InterpolationMode = InterpolationMode.HighQualityBicubic; g.PixelOffsetMode = PixelOffsetMode.HighQuality; g.DrawImage(intreg, new Rectangle(0, 0, w, h)); }
                using (var m = new MemoryStream())
                {
                    ImageCodecInfo jpeg = null; foreach (var k in ImageCodecInfo.GetImageEncoders()) if (k.FormatID == ImageFormat.Jpeg.Guid) jpeg = k;
                    var p = new EncoderParameters(1); p.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, (long)Math.Max(30, Math.Min(95, L(c, "calitate", 72))));
                    mic.Save(m, jpeg, p);
                    var r = R(true); r["date"] = Convert.ToBase64String(m.ToArray()); r["tip"] = "image/jpeg"; r["w"] = w; r["h"] = h; r["scara"] = scara; r["x"] = zona.Left; r["y"] = zona.Top; r["l"] = zona.Width; r["hh"] = zona.Height;
                    W.POINT cp; W.GetCursorPos(out cp); r["cursor"] = new[] { cp.x, cp.y }; return r;
                }
            }
        }
    }

    /* ---------- Cât lucrează Jarvis: tasta de oprire și semnele că omul a pus mâna ---------- */
    static bool Porneste(string tasta)
    {
        Opreste();
        fMouse = CarligMouse; fTaste = CarligTaste; IntPtr modul = W.GetModuleHandle(null);
        carligMouse = W.SetWindowsHookEx(14, fMouse, modul, 0); carligTaste = W.SetWindowsHookEx(13, fTaste, modul, 0);
        tastaPusa = false; if (string.IsNullOrEmpty(tasta)) return false;
        uint mod = 0x4000, vk = 0; // fără repetare cât e ținută apăsată
        foreach (var b in tasta.Split('+')) { string x = b.Trim().ToLowerInvariant(); if (x == "ctrl") mod |= 2; else if (x == "alt") mod |= 1; else if (x == "shift") mod |= 4; else if (x == "win") mod |= 8; else { try { vk = Vk(x); } catch { return false; } } }
        tastaPusa = vk != 0 && W.RegisterHotKey(peste.Handle, 1, mod, vk); return tastaPusa;
    }
    static void Opreste()
    {
        if (carligMouse != IntPtr.Zero) { W.UnhookWindowsHookEx(carligMouse); carligMouse = IntPtr.Zero; }
        if (carligTaste != IntPtr.Zero) { W.UnhookWindowsHookEx(carligTaste); carligTaste = IntPtr.Zero; }
        if (tastaPusa) { W.UnregisterHotKey(peste.Handle, 1); tastaPusa = false; }
    }
    public static void OprireCeruta(string cum) { anulat = true; armat = false; Trimite(new Dictionary<string, object> { { "ev", "oprire" }, { "cum", cum } }); }
    static void Preluat(string fel) { armat = false; Trimite(new Dictionary<string, object> { { "ev", "preluare" }, { "fel", fel } }); }
    static bool Urmarit() { return armat && Environment.TickCount - armatDe >= 0; }
    static void PuneZona(Rectangle z) { lock (lacatTinta) zona = z; }
    /// Punctul e în fereastra în care lucrează Jarvis (sau într-un meniu ori dialog al ei) ori chiar lângă locul pasului curent?
    static bool InTinta(int x, int y)
    {
        IntPtr t; Rectangle z; lock (lacatTinta) { t = tinta; z = zona; }
        if (t == IntPtr.Zero || !W.IsWindow(t)) return false;
        if (!z.IsEmpty && z.Contains(x, y)) return true;
        var sub = W.WindowFromPoint(new W.POINT { x = x, y = y }); if (sub == IntPtr.Zero) return false;
        var rad = Radacina(sub); return rad == t || W.GetAncestor(rad, 3) == W.GetAncestor(t, 3);
    }
    /// Tastele omului ajung în fereastra în care lucrează Jarvis?
    static bool TastaInTinta() { IntPtr t; lock (lacatTinta) t = tinta; return t != IntPtr.Zero && W.IsWindow(t) && EInFata(t); }
    static IntPtr CarligMouse(int cod, IntPtr w, IntPtr l)
    {
        try
        {
            if (cod >= 0 && Urmarit())
            {
                var m = (W.MSLL)Marshal.PtrToStructure(l, typeof(W.MSLL));
                if ((m.flags & 1) == 0 && m.dwExtraInfo != W.SEMN)
                {
                    int msg = w.ToInt32();
                    if (msg == 0x0200)
                    {   // o atingere a mesei nu e preluare: abia o mișcare adevărată, de peste 30 de pixeli în mai puțin de o secundă, și doar în fereastra în care lucrez
                        int acum = Environment.TickCount;
                        if (!InTinta(m.pt.x, m.pt.y)) mt0 = 0;
                        else if (mt0 == 0 || acum - mt0 > 800) { mx0 = m.pt.x; my0 = m.pt.y; mt0 = acum == 0 ? 1 : acum; }
                        else if (Math.Abs(m.pt.x - mx0) + Math.Abs(m.pt.y - my0) > 30) Preluat("mouse");
                    }
                    else if ((msg == 0x0201 || msg == 0x0204 || msg == 0x0207 || msg == 0x020A || msg == 0x020E) && InTinta(m.pt.x, m.pt.y)) Preluat("mouse");
                }
            }
        }
        catch { }
        return W.CallNextHookEx(IntPtr.Zero, cod, w, l);
    }
    static IntPtr CarligTaste(int cod, IntPtr w, IntPtr l)
    {
        try
        {
            if (cod >= 0 && Urmarit() && (w.ToInt32() == 0x0100 || w.ToInt32() == 0x0104))
            {
                var k = (W.KBDLL)Marshal.PtrToStructure(l, typeof(W.KBDLL));
                if ((k.flags & 0x10) == 0 && k.dwExtraInfo != W.SEMN) { if (k.vkCode == 0x1B) OprireCeruta("esc"); else if (TastaInTinta()) Preluat("tastatura"); }
            }
        }
        catch { }
        return W.CallNextHookEx(IntPtr.Zero, cod, w, l);
    }
}

/// Fereastra de deasupra tuturor: nu primește clicuri, nu apare în capturi. Arată ce element urmează, cursorul lui Jarvis și pastila de stare.
class Peste : Form
{
    static readonly Color CHEIE = Color.FromArgb(1, 2, 3), CYAN = Color.FromArgb(40, 215, 255);
    string text; Rectangle element = Rectangle.Empty; Point punct = Point.Empty; bool arePunct; readonly System.Windows.Forms.Timer stinge = new System.Windows.Forms.Timer { Interval = 1600 };
    public Peste()
    {
        FormBorderStyle = FormBorderStyle.None; ShowInTaskbar = false; StartPosition = FormStartPosition.Manual; AutoScaleMode = AutoScaleMode.None; BackColor = CHEIE; TransparencyKey = CHEIE; TopMost = true;
        Bounds = SystemInformation.VirtualScreen; DoubleBuffered = true;
        stinge.Tick += delegate { stinge.Stop(); element = Rectangle.Empty; Invalidate(); };
    }
    protected override bool ShowWithoutActivation { get { return true; } }
    protected override CreateParams CreateParams { get { var p = base.CreateParams; p.ExStyle |= 0x80000 | 0x20 | 0x08000000 | 0x80 | 0x8; return p; } }
    protected override void OnHandleCreated(EventArgs e) { base.OnHandleCreated(e); try { W.SetWindowDisplayAffinity(Handle, 0x11); } catch { } }
    protected override void WndProc(ref Message m) { if (m.Msg == 0x0312) Nucleu.OprireCeruta("tasta"); base.WndProc(ref m); }

    void Pe(Action f) { try { if (IsHandleCreated) BeginInvoke(f); } catch { } }
    /// Pastila de sus. Fără text, fereastra dispare cu totul.
    public void Pune(string t) { Pe(() => { text = string.IsNullOrEmpty(t) ? null : t; if (text == null) { if (Visible) Hide(); return; } Bounds = SystemInformation.VirtualScreen; if (!Visible) W.ShowWindow(Handle, 4); W.SetWindowPos(Handle, new IntPtr(-1), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010); Invalidate(); }); }
    public void Arata(Rectangle e, int x, int y) { if (!Nucleu.cuOverlay) return; Pe(() => { element = e; punct = new Point(x, y); arePunct = true; stinge.Stop(); stinge.Start(); Invalidate(); }); }
    public void Sterge() { Pe(() => { element = Rectangle.Empty; arePunct = false; Invalidate(); }); }

    protected override void OnPaint(PaintEventArgs e)
    {
        var g = e.Graphics; var o = Bounds.Location; g.SmoothingMode = SmoothingMode.None; // marginile netezite s-ar amesteca cu culoarea transparentă
        if (!element.IsEmpty) using (var p = new Pen(CYAN, 3)) { var r = element; r.Offset(-o.X, -o.Y); r.Inflate(3, 3); g.DrawRectangle(p, r); }
        if (arePunct) { int x = punct.X - o.X, y = punct.Y - o.Y; using (var p = new Pen(CYAN, 3)) g.DrawEllipse(p, x - 13, y - 13, 26, 26); using (var b = new SolidBrush(CYAN)) g.FillEllipse(b, x - 3, y - 3, 6, 6); }
        if (text == null) return;
        var ecran = Screen.PrimaryScreen.Bounds; float marime = Math.Max(11f, ecran.Height / 95f);
        using (var f = new Font("Segoe UI", marime, FontStyle.Regular, GraphicsUnit.Pixel))
        {
            var m = TextRenderer.MeasureText(text, f); int l = m.Width + (int)(marime * 2.4f), h = (int)(marime * 2.2f), x = ecran.Left - o.X + (ecran.Width - l) / 2, y = ecran.Top - o.Y + (int)(marime * 0.9f);
            using (var b = new SolidBrush(Color.FromArgb(16, 22, 30))) g.FillRectangle(b, x, y, l, h);
            using (var p = new Pen(CYAN, 2)) g.DrawRectangle(p, x, y, l, h);
            TextRenderer.DrawText(g, text, f, new Rectangle(x, y, l, h), Color.White, Color.FromArgb(16, 22, 30), TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine);
        }
    }
}
