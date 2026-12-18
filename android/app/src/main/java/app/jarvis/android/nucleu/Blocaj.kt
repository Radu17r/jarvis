package app.jarvis.android.nucleu

/**
 * Lista de aplicații în care Jarvis nu citește și nu face nimic: bănci, plăți, crypto, brokeri,
 * portofele, manageri de parole, aplicații de coduri și ecranele de sistem care dau permisiuni sau cumpără.
 * Se verifică la fiecare acțiune și la fiecare citire de ecran. La îndoială, blocăm.
 */
object Blocaj {
    enum class Motiv { FINANCIAR, SECRETE, SISTEM }

    /** Pachete exacte. */
    private val exacte: Map<String, Motiv> = buildMap {
        for (p in listOf(
            // România
            "ro.btrl.mobile", "ro.btrl.pay", "ro.btrl.neo", "ro.bcr.georgego", "ro.brd.youbrd", "com.brd.mybrdmobile",
            "ro.ing.mobile.banking.android.activity", "ro.raiffeisen.smartmobile", "ro.cec.mobile.banking",
            "eu.unicredit.mobile.ro", "com.garantibank.cepsubesiro", "ro.ghiseul", "ro.netopia.mobilpay",
            // Bănci și plăți internaționale
            "com.revolut.revolut", "com.revolut.business", "com.transferwise.android", "de.number26.android",
            "com.monese.monese.live", "lt.paysera.app", "com.imaginecurve.curve.prd", "co.uk.getmondo",
            "com.starlingbank.android", "com.bunq.android", "vivid.money", "at.erstebank.george", "at.rsg.pfp",
            "com.ing.mobile", "com.ing.banking", "com.chase.sig.android", "com.infonow.bofa",
            "com.wf.wellsfargomobile", "com.citi.citimobile", "com.htsu.hsbcpersonalbanking",
            "com.barclays.android.barclaysmobilebanking", "com.db.pwcc.dbmobile", "net.bnpparibas.mescomptes",
            "mobi.societegenerale.mobile.lappli", "com.paypal.android.p2pmobile", "com.venmo", "com.squareup.cash",
            "com.moneybookers.skrillpayments", "com.moneybookers.skrillpayments.neteller", "com.payoneer.android",
            "com.stripe.android.dashboard", "com.westernunion.android.mtapp", "com.westernunion.moneytransferr3app.eu",
            "com.mgi.moneygram", "com.myklarnamobile", "com.sumup.merchant",
            // Portofele de telefon
            "com.google.android.apps.walletnfcrel", "com.google.android.apps.nbu.paisa.user",
            "com.samsung.android.spay", "com.samsung.android.spayfw", "com.samsung.android.samsungpay.gear",
            "com.samsung.android.spaymini", "com.samsung.android.rajaampat",
            // Crypto
            "com.binance.dev", "com.coinbase.android", "org.toshi", "com.kraken.trade", "com.kraken.invest.app",
            "co.mona.android", "com.defi.wallet", "io.metamask", "com.wallet.crypto.trustapp", "com.bybit.app",
            "com.okinc.okex.gp", "com.kubi.kucoin", "com.bitpanda.bitpanda", "com.ledger.live", "io.trezor.suite",
            "exodusmovement.exodus", "app.phantom", "com.bitget.exchange", "com.gateio.gateio", "piuk.blockchain.android",
            // Brokeri
            "com.etoro.openbook", "com.avuscapital.trading212", "com.xtb.xmobile2", "atws.app",
            "com.robinhood.android", "ro.tradeville", "com.Plus500", "com.degiro.trader", "io.freetrade.android",
        )) put(p, Motiv.FINANCIAR)
        for (p in listOf(
            "com.google.android.apps.authenticator2", "com.azure.authenticator", "com.authy.authy",
            "com.x8bit.bitwarden", "com.bitwarden.authenticator", "com.agilebits.onepassword", "com.onepassword.android",
            "com.lastpass.lpandroid", "com.dashlane", "keepass2android.keepass2android", "com.kunzisoft.keepass.free",
            "com.kunzisoft.keepass.libre", "proton.android.pass", "com.nordpass.android.app.password.manager",
            "com.duosecurity.duomobile", "org.fedorahosted.freeotp", "com.samsung.android.samsungpass",
            "com.samsung.android.authfw", "com.beemdevelopment.aegis", "com.enpass.app",
        )) put(p, Motiv.SECRETE)
        for (p in listOf(
            "com.android.permissioncontroller", "com.google.android.permissioncontroller",
            "com.android.packageinstaller", "com.google.android.packageinstaller", "com.samsung.android.packageinstaller",
            "com.android.vending", "com.sec.android.app.samsungapps", "com.android.credentialmanager",
            "com.google.android.credentialmanager", "com.samsung.android.biometrics.app.setting",
            "com.samsung.android.kgclient", "com.android.managedprovisioning",
        )) put(p, Motiv.SISTEM)
    }

    /** Prefixe de pachet (cu punct la sfârșit, ca „ro.ing." să nu prindă „ro.ingineri"). */
    private val prefixe: List<String> = listOf(
        "ro.btrl.", "ro.bcr.", "ro.brd.", "com.brd.", "ro.ing.", "ro.raiffeisen.", "ro.cec.", "ro.cecbank.",
        "eu.unicredit.", "com.unicredit.", "ro.unicredit.", "ro.alphabank.", "com.garanti", "ro.librabank.",
        "ro.firstbank.", "ro.otpbank.", "ro.eximbank.", "ro.patriabank.", "ro.intesa", "com.intesasanpaolo.",
        "ro.saltbank.", "ro.tbibank.", "com.tbibank.", "ro.vistabank.", "com.procredit", "ro.crediteurope.",
        "ro.bancaromaneasca.", "ro.netopia.", "ro.mobilpay.", "com.revolut.", "com.paypal.", "com.paysera.",
        "com.westernunion.", "uk.co.hsbc.", "com.santander.", "es.bancosantander.", "com.binance.", "com.coinbase.",
        "com.kraken.", "pl.xtb.", "com.degiro.", "com.klarna.",
    )

    /** Bucăți de nume care trădează o aplicație financiară sau de secrete. */
    private val cuvinteFin = listOf(
        "bank", "banca", "banque", "banco", "banking", "sparkasse", "wallet", "portofel", "crypto", "bitcoin",
        "finance", "finanz", "financiar", "trading", "broker", "invest", "money", "bursa", "creditcard",
    )
    private val cuvinteSecrete = listOf("authenticator", "password", "keepass", "passwd", "2fa", "otp")
    private val bucatiExacte = setOf("pay", "btc", "eth", "cash", "coin", "trade", "credit", "wallet", "bank", "otp")

    /** Motivul pentru care aplicația e blocată, sau null dacă Jarvis are voie în ea. */
    fun motiv(pachet: String?, eticheta: String? = null, categorie: String? = null): Motiv? {
        if (pachet.isNullOrBlank()) return null
        val p = pachet.trim()
        exacte[p]?.let { return it }
        if (p.lowercase() in adaugate) return Motiv.FINANCIAR
        val mic = p.lowercase()
        exacte.entries.firstOrNull { it.key.lowercase() == mic }?.let { return it.value }
        if (prefixe.any { mic.startsWith(it) }) return Motiv.FINANCIAR
        if (categorie != null && categorie.trim().uppercase() in setOf("FINANCE", "FINANTE", "FINANȚE")) return Motiv.FINANCIAR
        val bucati = mic.split('.', '_', '-').filter { it.isNotEmpty() }
        for (b in bucati) {
            if (b in bucatiExacte) return if (b == "otp") Motiv.SECRETE else Motiv.FINANCIAR
            if (cuvinteSecrete.any { b.contains(it) }) return Motiv.SECRETE
            if (cuvinteFin.any { b.contains(it) }) return Motiv.FINANCIAR
            // „btpay", „spay", „gpay", „paypal", „payments"; nu și „play", „display", „payload".
            if ((b.endsWith("pay") && !b.endsWith("play")) || (b.startsWith("pay") && !b.startsWith("payload"))) return Motiv.FINANCIAR
            if (b.endsWith("bank") || b.startsWith("bank") || b.endsWith("coin") || b.startsWith("coin")) return Motiv.FINANCIAR
        }
        if (eticheta != null) {
            val e = Text.curat(eticheta)
            val cuv = e.split(' ').filter { it.isNotEmpty() }
            if (cuv.any { it in setOf("pay", "wallet", "bank", "banca", "banking", "crypto", "portofel", "trading", "broker", "bursa", "invest") }) return Motiv.FINANCIAR
            if (cuv.any { it.endsWith("bank") || (it.endsWith("pay") && !it.endsWith("play") && it.length > 3) }) return Motiv.FINANCIAR
            if (cuv.any { it in setOf("authenticator", "parole", "passwords", "password") }) return Motiv.SECRETE
        }
        return null
    }

    /* ---------- R8: blocajul după ce e pe ecran, nu doar după numele aplicației ---------- */

    /** Aplicații adăugate de tine (pachete), păstrate în setările aplicației. Lista doar crește de aici. */
    private val adaugate = java.util.concurrent.CopyOnWriteArraySet<String>()
    fun adauga(pachete: Iterable<String>) { for (x in pachete) if (x.isNotBlank()) adaugate.add(x.trim().lowercase()) }
    fun adaugate(): Set<String> = adaugate.toSet()

    /** Setările telefonului: blocate cât pe ecran e ceva de securitate (parole, deblocare, administratori, permisiuni). */
    private val setari = setOf("com.android.settings", "com.samsung.android.settings", "com.miui.securitycenter", "com.coloros.safecenter", "com.huawei.systemmanager")
    private val securitateSetari = Regex(
        "parol|password|\\bpin\\b|deblocare|unlock|amprent|fingerprint|biometri|blocare ecran|screen lock|administrator|device admin|surse necunoscute|unknown (apps|sources)|" +
            "aplicatii necunoscute|accesibilitate|accessibility|acces la notificari|notification access|optiuni dezvoltator|developer options|depanare usb|usb debugging|" +
            "resetare|factory reset|credential|certificat|vpn|cont google|google account|conturi|accounts|permisiuni speciale|special app access"
    )
    /** Câmpuri și texte de card, IBAN și coduri unice (SMS-uri cu coduri, ecrane de plată din orice aplicație sau pagină). */
    private val sensibile = Regex(
        "numar(ul)? (de )?card|card number|numarul cardului|\\bcvv\\b|\\bcvc\\b|\\bcvv2\\b|cod(ul)? de securitate|security code|data expirarii|expiry date|expiration date|\\biban\\b|" +
            "cod(ul)? (de )?(verificare|confirmare|autentificare|unic|activare)|verification code|confirmation code|one.time (pass|code)|\\botp\\b|\\b2fa\\b|cod 3d|3d secure|parola unica"
    )
    /** Domenii de bani și de conturi, pentru pagina deschisă în browser. */
    private val domeniiExacte = setOf(
        "bancatransilvania.ro", "bt.ro", "bcr.ro", "brd.ro", "ing.ro", "raiffeisen.ro", "cec.ro", "unicredit.ro", "garantibbva.ro", "libra.ro", "otpbank.ro", "alphabank.ro",
        "firstbank.ro", "patriabank.ro", "exim.ro", "salt.bank", "tbibank.ro", "ghiseul.ro", "anaf.ro", "netopia-payments.com", "mobilpay.ro", "revolut.com", "paypal.com",
        "wise.com", "n26.com", "binance.com", "coinbase.com", "kraken.com", "etoro.com", "xtb.com", "trading212.com", "accounts.google.com", "myaccount.google.com",
        "login.microsoftonline.com", "account.microsoft.com", "appleid.apple.com", "stripe.com", "klarna.com", "skrill.com", "payoneer.com",
    )
    private val cuvinteDomeniu = Regex("bank|banca|banking|wallet|crypto|bitcoin|broker|trading|\\bpay|pay\\b|checkout|plata|plati|login|signin|auth|account")

    /** Gazda din bara de adrese a unui browser (textul afișat, cu sau fără https://). */
    fun gazda(url: String?): String? {
        val t = url?.trim()?.lowercase()?.removePrefix("https://")?.removePrefix("http://")?.substringBefore('/')?.substringBefore('?')?.substringBefore(':')
        return t?.takeIf { it.contains('.') && !it.contains(' ') }
    }
    fun domeniuBlocat(url: String?): Boolean {
        val g = gazda(url) ?: return false
        if (domeniiExacte.any { g == it || g.endsWith(".$it") }) return true
        return cuvinteDomeniu.containsMatchIn(g.replace('.', ' ').replace('-', ' '))
    }

    /**
     * Motivul pentru care ecranul de acum e blocat după conținut: un câmp de parolă, un câmp de card sau un cod unic,
     * o pagină de bani în browser, un ecran de securitate în Setări.
     */
    fun ecranSensibil(pachet: String?, texte: List<String>, areParola: Boolean, url: String? = null): Motiv? {
        if (areParola) return Motiv.SECRETE
        val tot = texte.joinToString(" | ") { Text.curat(it).replace('_', ' ') }
        if (sensibile.containsMatchIn(tot)) return Motiv.SECRETE
        if (domeniuBlocat(url)) return Motiv.FINANCIAR
        if (pachet != null && pachet.lowercase() in setari && securitateSetari.containsMatchIn(tot)) return Motiv.SISTEM
        return null
    }

    fun esteBlocat(pachet: String?, eticheta: String? = null, categorie: String? = null): Boolean = motiv(pachet, eticheta, categorie) != null

    /** Adevărat dacă măcar una dintre aplicațiile de pe ecran e blocată. */
    fun vreunulBlocat(pachete: Iterable<String?>): Boolean = pachete.any { esteBlocat(it) }

    fun mesaj(m: Motiv): String = when (m) {
        Motiv.FINANCIAR -> "Aici e o aplicație de bani. Nu citesc și nu fac nimic în ea."
        Motiv.SECRETE -> "Aici sunt parole sau coduri. Nu citesc și nu fac nimic."
        Motiv.SISTEM -> "Ecranul acesta dă permisiuni sau instalează. Îl folosești doar tu."
    }
}
