<?php
// Copiază acest fișier ca config.php (pe hosting, lângă api.php) și completează-l. config.php nu se pune în zip-uri publice.
if (!defined('JARVIS')) { http_response_code(404); exit; }

return [
    // Cine are voie să-și lege PC-ul de acest releu. Aici stă doar amprenta codului de invitație, nu codul.
    // Alege un cod lung și aleator (minimum 20 de caractere) și calculează amprenta pe PC:
    //   node -e "console.log(require('crypto').createHash('sha256').update(process.argv[1]).digest('hex'))" "CODUL-TAU"
    // Merge și o amprentă făcută cu password_hash() din PHP. Câte un cod pe om: ștergi rândul și omul nu mai poate lega telefoane noi.
    'invitatii' => [
        'PUNE-AICI-CELE-64-DE-CARACTERE-HEX',
    ],

    // Text aleator de cel puțin 32 de caractere, numai al acestui releu. Ascunde adresele IP din contorul de încercări
    // și dă numele folderului de date atunci când acesta nu poate sta în afara site-ului.
    //   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
    'sare' => '',

    // Folderul cu date. Gol = ales automat: ~/.jarvis-releu (în afara site-ului) sau, dacă acolo nu se poate scrie,
    // un subfolder „date-…" cu nume greu de ghicit, blocat prin .htaccess. Recomandat: o cale absolută în afara public_html.
    'date' => '',

    // Limite. Șterge comentariul doar la cele pe care vrei să le schimbi.
    'limite' => [
        // 'canale' => 40,          // câte telefoane, în total, pe toate PC-urile
        // 'coada' => 200,          // mesaje neridicate pe o direcție a unui canal
        // 'asteptare' => 20,       // secunde de așteptare la o cerere; scade dacă hostingul oprește cererile lungi
    ],
];
