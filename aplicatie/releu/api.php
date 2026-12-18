<?php
// Releul Jarvis: cutie poștală oarbă între telefon și PC. Vede doar octeți criptați, mărimi și ore.
// Fără sesiuni PHP (ar bloca cererile între ele) și fără bază de date: câte un folder pe canal.
declare(strict_types=1);
define('JARVIS', 1);

// Nimic din PHP nu ajunge la vizitator și nimic nu se scrie în jurnale.
ini_set('display_errors', '0');
ini_set('log_errors', '0');
error_reporting(0);
set_error_handler(static function (): bool { return true; });
set_exception_handler(static function (): void {
    if (!headers_sent()) http_response_code(500);
    echo '{"ok":false,"eroare":"intern"}';
    exit;
});

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

const B64 = '/^[A-Za-z0-9_-]+$/D';
const CANAL = '/^[A-Za-z0-9_-]{11}$/D';
const TOKEN = '/^[A-Za-z0-9_-]{43}$/D';

function raspunde(int $cod, array $o): void
{
    http_response_code($cod);
    echo json_encode($o);
    exit;
}

function acum(): int
{
    return (int) round(microtime(true) * 1000);
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') raspunde(405, ['ok' => false, 'eroare' => 'metoda']);

$cfg = is_file(__DIR__ . '/config.php') ? require __DIR__ . '/config.php' : null;
if (!is_array($cfg) || strlen((string) ($cfg['sare'] ?? '')) < 16 || empty($cfg['invitatii']) || !is_array($cfg['invitatii'])) {
    raspunde(503, ['ok' => false, 'eroare' => 'neconfigurat']);
}

$L = [
    'mesaj' => 349528,          // 256 KB de octeți criptați, scriși în base64
    'corp' => 1500000,          // o cerere întreagă
    'coada' => 200,             // mesaje neridicate pe o direcție
    'canale' => 40,
    'ttl' => 600,               // un mesaj neridicat trăiește 10 minute
    'imperechere' => 600,       // codul de împerechere expiră în 10 minute
    'nefolosit' => 60 * 86400,  // canal pe care nu a mai venit nimeni
    'incercari' => 20,          // greșeli pe IP...
    'fereastra' => 600,         // ...în atâtea secunde
    'asteptare' => 20,
];
foreach ((array) ($cfg['limite'] ?? []) as $k => $v) {
    if (isset($L[$k]) && is_numeric($v)) $L[$k] = (int) $v;
}

/* ---------- Unde stau datele ---------- */

function dosarDate(array $cfg): string
{
    $d = (string) ($cfg['date'] ?? '');
    if ($d === '') {
        // Întâi în afara site-ului. Dacă nu se poate scrie acolo, într-un subfolder cu nume greu de ghicit, blocat și prin .htaccess.
        $aici = str_replace('\\', '/', __DIR__);
        $radacina = rtrim(str_replace('\\', '/', (string) ($_SERVER['DOCUMENT_ROOT'] ?? '')), '/');
        if ($radacina === '') $radacina = $aici;
        $acasa = preg_match('#^(/home\d*/[^/]+)/#', $aici, $m) ? $m[1] : rtrim(str_replace('\\', '/', (string) getenv('HOME')), '/');
        $afara = $acasa !== '' ? $acasa . '/.jarvis-releu' : '';
        if ($afara !== '' && strpos($afara . '/', $radacina . '/') !== 0 && (is_dir($afara) || @mkdir($afara, 0700, true)) && is_writable($afara)) {
            $d = $afara;
        } else {
            $d = __DIR__ . '/date-' . substr(hash('sha256', 'dosar|' . $cfg['sare']), 0, 32);
        }
    }
    $d = rtrim($d, '/\\');
    if (!is_dir($d) && !@mkdir($d, 0700, true)) raspunde(503, ['ok' => false, 'eroare' => 'neconfigurat']);
    if (!is_file($d . '/.htaccess')) {
        @file_put_contents($d . '/.htaccess', "<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nOrder allow,deny\nDeny from all\n</IfModule>\n");
        @file_put_contents($d . '/index.html', '');
    }
    foreach (['canale', 'ip'] as $s) {
        if (!is_dir("$d/$s")) @mkdir("$d/$s", 0700);
    }
    if (!is_dir("$d/canale") || !is_writable("$d/canale")) raspunde(503, ['ok' => false, 'eroare' => 'neconfigurat']);
    return $d;
}

/* ---------- Încercări greșite pe IP ---------- */

function fisierIp(string $date, array $cfg): string
{
    // Adresa nu se păstrează, doar o amprentă cu sare.
    return $date . '/ip/' . hash('sha256', $cfg['sare'] . '|' . (string) ($_SERVER['REMOTE_ADDR'] ?? '?')) . '.json';
}

function blocat(string $f, array $L): bool
{
    $s = json_decode((string) @file_get_contents($f), true);
    return is_array($s) && time() - (int) ($s['t'] ?? 0) < $L['fereastra'] && (int) ($s['n'] ?? 0) >= $L['incercari'];
}

function greseala(string $f, array $L): void
{
    $h = @fopen($f, 'c+');
    if (!$h) return;
    flock($h, LOCK_EX);
    $s = json_decode((string) stream_get_contents($h), true);
    if (!is_array($s) || time() - (int) ($s['t'] ?? 0) >= $L['fereastra']) $s = ['t' => time(), 'n' => 0];
    $s['n'] = (int) $s['n'] + 1;
    ftruncate($h, 0);
    rewind($h);
    fwrite($h, json_encode($s));
    fflush($h);
    flock($h, LOCK_UN);
    fclose($h);
}

/* ---------- Canale ---------- */

function meta(string $dir): ?array
{
    $m = json_decode((string) @file_get_contents($dir . '/meta.json'), true);
    return is_array($m) ? $m : null;
}

function scrieMeta(string $dir, array $m): void
{
    // Scriere întreagă sau deloc: cine citește în același timp vede fie varianta veche, fie pe cea nouă.
    $t = $dir . '/meta.' . bin2hex(random_bytes(6)) . '.tmp';
    file_put_contents($t, json_encode($m));
    rename($t, $dir . '/meta.json');
}

function stergeDosar(string $d): void
{
    foreach (@scandir($d) ?: [] as $f) {
        if ($f === '.' || $f === '..') continue;
        $p = $d . '/' . $f;
        if (is_dir($p)) stergeDosar($p); else @unlink($p);
    }
    @rmdir($d);
}

function stergeCanal(string $dir): void
{
    @unlink($dir . '/meta.json'); // întâi cheia de boltă: din clipa asta orice cerere pe canal e refuzată
    stergeDosar($dir);
}

/** Numerele mesajelor dintr-o cutie, crescător. */
function lista(string $cutie): array
{
    $r = [];
    foreach (@scandir($cutie) ?: [] as $f) {
        if (substr($f, -2) === '.m') $r[] = (int) substr($f, 0, -2);
    }
    sort($r);
    return $r;
}

/** Tokenul se compară doar ca amprentă și în timp constant, inclusiv când canalul nu există. */
function potriveste(?string $amprenta, string $token): bool
{
    $are = is_string($amprenta) && strlen($amprenta) === 64 && $token !== '';
    return hash_equals($are ? $amprenta : str_repeat('0', 64), hash('sha256', $token)) && $are;
}

function tokenCerere(): string
{
    $t = (string) ($_SERVER['HTTP_X_JARVIS_TOKEN'] ?? '');
    return preg_match(TOKEN, $t) ? $t : '';
}

function invitatieBuna(array $cfg): bool
{
    $b = (string) ($_SERVER['HTTP_X_JARVIS_INVITATIE'] ?? '');
    if ($b === '' || strlen($b) > 400 || !preg_match(B64, $b)) return false;
    $i = base64_decode(strtr($b, '-_', '+/'), true);
    if ($i === false || $i === '') return false;
    $h = hash('sha256', $i);
    $ok = false;
    foreach ($cfg['invitatii'] as $v) {
        $v = (string) $v;
        if (strncmp($v, '$', 1) === 0 ? password_verify($i, $v) : hash_equals(strtolower($v), $h)) $ok = true;
    }
    return $ok;
}

function blocheaza(string $dir)
{
    $z = @fopen($dir . '/z', 'c+');
    if ($z) flock($z, LOCK_EX);
    return $z;
}

function deblocheaza($z): void
{
    if ($z) { fflush($z); flock($z, LOCK_UN); fclose($z); }
}

/** Pune plicuri în cutia cuiva. Se cheamă doar cu canalul blocat. Numărul de ordine nu scade niciodată, nici după golirea cutiei. */
function pune(string $dir, $z, string $catre, array $plicuri, array $L): bool
{
    $cutie = $dir . '/' . $catre;
    $acum = time();
    $vii = [];
    foreach (lista($cutie) as $i) {
        $f = sprintf('%s/%012d.m', $cutie, $i);
        $t = @filemtime($f);
        if ($t !== false && $acum - $t > $L['ttl']) @unlink($f); else $vii[] = $i;
    }
    if (count($vii) + count($plicuri) > $L['coada']) return false;
    rewind($z);
    $n = json_decode((string) stream_get_contents($z), true);
    $nr = max((int) ($n[$catre] ?? 0), $vii ? max($vii) : 0);
    foreach ($plicuri as $p) {
        $nr++;
        $f = sprintf('%s/%012d', $cutie, $nr);
        if (file_put_contents($f . '.t', $p) !== strlen($p) || !rename($f . '.t', $f . '.m')) { @unlink($f . '.t'); return false; }
    }
    $n = is_array($n) ? $n : [];
    $n[$catre] = $nr;
    ftruncate($z, 0);
    rewind($z);
    fwrite($z, json_encode($n));
    fflush($z);
    return true;
}

/** Ridică mesajele. Cele confirmate și cele expirate se șterg; restul rămân până la confirmare. */
function ridica(string $cutie, int $confirm, array $L): array
{
    $r = [];
    $octeti = 0;
    $acum = time();
    foreach (lista($cutie) as $i) {
        $f = sprintf('%s/%012d.m', $cutie, $i);
        if ($i <= $confirm) { @unlink($f); continue; }
        $t = @filemtime($f);
        if ($t === false) continue;
        if ($acum - $t > $L['ttl']) { @unlink($f); continue; }
        $d = @file_get_contents($f);
        if (!is_string($d) || $d === '') continue;
        $octeti += strlen($d);
        if ($r && $octeti > 1000000) break;
        $r[] = ['i' => $i, 'd' => $d];
    }
    return $r;
}

/** Ultima prezență a unei părți, în milisecunde; 0 dacă nu a venit niciodată. */
function prezenta(string $dir, string $rol): int
{
    clearstatcache();
    $t = @filemtime($dir . '/' . $rol . '.v');
    return $t === false ? 0 : $t * 1000;
}

function curata(string $date, array $L): void
{
    $acum = time();
    foreach (@scandir($date . '/canale') ?: [] as $f) {
        if ($f === '.' || $f === '..') continue;
        $dir = $date . '/canale/' . $f;
        $m = meta($dir);
        if (!$m) { if ($acum - (int) @filemtime($dir) > 120) stergeDosar($dir); continue; }
        $ultim = max((int) @filemtime($dir . '/pc.v'), (int) @filemtime($dir . '/tel.v'), (int) ($m['creat'] ?? 0));
        if ((($m['stare'] ?? '') === 'nou' && $acum > (int) ($m['expira'] ?? 0) + 60) || $acum - $ultim > $L['nefolosit']) stergeCanal($dir);
    }
    foreach (@scandir($date . '/ip') ?: [] as $f) {
        $p = $date . '/ip/' . $f;
        if (is_file($p) && $acum - (int) @filemtime($p) > max($L['fereastra'], 86400)) @unlink($p);
    }
}

/* ---------- Cererea ---------- */

// Doar cereri JSON: un formular sau un fetch „no-cors” (text/plain) de pe alt site nu ajunge mai departe (QA S-E2).
if (stripos((string) ($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json') !== 0) raspunde(415, ['ok' => false, 'eroare' => 'cerere']);
if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > $L['corp']) raspunde(413, ['ok' => false, 'eroare' => 'prea-mare']);
$brut = file_get_contents('php://input', false, null, 0, $L['corp'] + 1);
if (!is_string($brut) || strlen($brut) > $L['corp']) raspunde(413, ['ok' => false, 'eroare' => 'prea-mare']);
$c = json_decode($brut, true, 8);
unset($brut);
if (!is_array($c)) raspunde(400, ['ok' => false, 'eroare' => 'cerere']);

$date = dosarDate($cfg);
$ip = fisierIp($date, $cfg);
// Blocarea pe IP lovește doar cererile respinse: PC-ul și telefonul cu token bun trec, chiar dacă altcineva de pe același IP a greșit (QA S-E2).
// Se numără doar încercările cu un token sau o invitație; o cerere fără nimic primește 403 fără să numere.
$refuza = static function () use ($ip, $L): void {
    if (blocat($ip, $L)) { raspunde(429, ['ok' => false, 'eroare' => 'asteapta']); }
    if (tokenCerere() !== '' || (string) ($_SERVER['HTTP_X_JARVIS_INVITATIE'] ?? '') !== '') greseala($ip, $L);
    raspunde(403, ['ok' => false, 'eroare' => 'refuzat']); // același răspuns pentru canal inexistent, token greșit și invitație greșită
};

$a = $c['a'] ?? '';
$canal = $c['canal'] ?? '';
if (!is_string($a) || !is_string($canal) || !preg_match(CANAL, $canal)) raspunde(400, ['ok' => false, 'eroare' => 'cerere']);
$dir = $date . '/canale/' . $canal;
if (random_int(1, 200) === 1) curata($date, $L);

if ($a === 'creeaza') {
    if (blocat($ip, $L)) { raspunde(429, ['ok' => false, 'eroare' => 'asteapta']); } // ghicitul invitației rămâne frânat
    if (!invitatieBuna($cfg)) $refuza();
    $tokPc = $c['tokPc'] ?? '';
    $tokImp = $c['tokImp'] ?? '';
    $cheie = $c['cheie'] ?? '';
    if (!is_string($tokPc) || !preg_match(TOKEN, $tokPc) || !is_string($tokImp) || !preg_match(TOKEN, $tokImp) || !is_string($cheie) || strlen($cheie) > 2000 || !preg_match(B64, $cheie)) {
        raspunde(400, ['ok' => false, 'eroare' => 'cerere']);
    }
    curata($date, $L);
    $cate = 0;
    foreach (@scandir($date . '/canale') ?: [] as $f) {
        if ($f !== '.' && $f !== '..') $cate++;
    }
    if ($cate >= $L['canale']) raspunde(507, ['ok' => false, 'eroare' => 'plin']);
    if (!@mkdir($dir, 0700)) raspunde(409, ['ok' => false, 'eroare' => 'exista']);
    mkdir($dir . '/pc', 0700);
    mkdir($dir . '/tel', 0700);
    file_put_contents($dir . '/z', '{"pc":0,"tel":0}');
    touch($dir . '/pc.v');
    $expira = time() + $L['imperechere'];
    scrieMeta($dir, ['v' => 1, 'creat' => time(), 'stare' => 'nou', 'expira' => $expira, 'hPc' => hash('sha256', $tokPc), 'hImp' => hash('sha256', $tokImp), 'hTel' => '', 'cheiePc' => $cheie]);
    raspunde(200, ['ok' => true, 'acum' => acum(), 'expira' => $expira * 1000]);
}

if ($a === 'imperecheaza') {
    // Sub blocare: din două telefoane care vin deodată cu același cod, trece exact unul.
    $z = blocheaza($dir);
    $m = meta($dir);
    $bun = $z && $m && ($m['stare'] ?? '') === 'nou' && time() < (int) ($m['expira'] ?? 0);
    if (!potriveste($bun ? (string) $m['hImp'] : null, tokenCerere())) { deblocheaza($z); $refuza(); }
    $tokTel = $c['tokTel'] ?? '';
    $cheie = $c['cheie'] ?? '';
    if (!is_string($tokTel) || !preg_match(TOKEN, $tokTel) || !is_string($cheie) || strlen($cheie) > 2000 || !preg_match(B64, $cheie)) {
        deblocheaza($z);
        raspunde(400, ['ok' => false, 'eroare' => 'cerere']);
    }
    // Plicul telefonului pleacă spre PC ca un mesaj obișnuit, cu prefix pe care un telefon nu îl poate scrie singur.
    if (!pune($dir, $z, 'pc', ['imp.' . $cheie], $L)) { deblocheaza($z); raspunde(507, ['ok' => false, 'eroare' => 'coada-plina']); }
    $cheiePc = (string) ($m['cheiePc'] ?? '');
    $m['stare'] = 'legat';
    $m['hTel'] = hash('sha256', $tokTel);
    $m['hImp'] = '';
    unset($m['expira'], $m['cheiePc']);
    scrieMeta($dir, $m);
    touch($dir . '/tel.v');
    deblocheaza($z);
    raspunde(200, ['ok' => true, 'cheie' => $cheiePc, 'acum' => acum()]);
}

if ($a === 'sterge') {
    $m = meta($dir);
    $t = tokenCerere();
    $al = potriveste($m ? (string) ($m['hPc'] ?? '') : null, $t);
    $al = potriveste($m && ($m['stare'] ?? '') === 'legat' ? (string) ($m['hTel'] ?? '') : null, $t) || $al;
    if (!$al) $refuza();
    stergeCanal($dir);
    raspunde(200, ['ok' => true]);
}

if ($a === 'schimb') {
    $rol = $c['rol'] ?? '';
    if ($rol !== 'pc' && $rol !== 'tel') raspunde(400, ['ok' => false, 'eroare' => 'cerere']);
    $alt = $rol === 'pc' ? 'tel' : 'pc';
    $m = meta($dir);
    $legat = $m && ($m['stare'] ?? '') === 'legat';
    if (!potriveste($m ? ($rol === 'pc' ? (string) ($m['hPc'] ?? '') : ($legat ? (string) ($m['hTel'] ?? '') : null)) : null, tokenCerere())) $refuza();
    @touch($dir . '/' . $rol . '.v');

    $trimite = $c['trimite'] ?? [];
    if (!is_array($trimite) || count($trimite) > 16) raspunde(400, ['ok' => false, 'eroare' => 'cerere']);
    foreach ($trimite as $p) {
        if (!is_string($p) || $p === '' || !preg_match(B64, $p)) raspunde(400, ['ok' => false, 'eroare' => 'cerere']);
        if (strlen($p) > $L['mesaj']) raspunde(413, ['ok' => false, 'eroare' => 'prea-mare']);
    }
    $pus = true;
    if ($trimite) {
        if (!$legat) raspunde(409, ['ok' => false, 'eroare' => 'nelegat']);
        $viu = $c['viu'] ?? null;
        if (is_numeric($viu) && acum() - prezenta($dir, $alt) > (int) $viu) {
            $pus = false; // destinatarul lipsește: expeditorul află acum, iar mesajul nu rămâne în coadă
        } else {
            $z = blocheaza($dir);
            $ok = $z && is_file($dir . '/meta.json') && pune($dir, $z, $alt, array_values($trimite), $L);
            deblocheaza($z);
            if (!$ok) raspunde(507, ['ok' => false, 'eroare' => 'coada-plina']);
        }
    }

    $confirm = (int) ($c['confirm'] ?? 0);
    $asteapta = is_numeric($c['asteapta'] ?? null) ? min(max((float) $c['asteapta'], 0.0), (float) $L['asteptare']) : 0.0;
    if (function_exists('set_time_limit')) @set_time_limit((int) $asteapta + 20); // unele hostinguri o dezactivează
    $pana = microtime(true) + $asteapta;
    for (;;) {
        $mesaje = ridica($dir . '/' . $rol, $confirm, $L);
        if ($mesaje || microtime(true) >= $pana) break;
        usleep(60000); // 1.9: era 200 ms; un mesaj nou pleacă spre celălalt capăt în cel mult ~60 ms
        clearstatcache();
        // Canal șters în timpul așteptării: telefonul află pe loc că a fost scos.
        if (!is_file($dir . '/meta.json')) raspunde(403, ['ok' => false, 'eroare' => 'refuzat']);
    }
    raspunde(200, ['ok' => true, 'mesaje' => $mesaje, 'acum' => acum(), 'pereche' => prezenta($dir, $alt), 'pus' => $pus]);
}

raspunde(400, ['ok' => false, 'eroare' => 'cerere']);
