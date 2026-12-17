package app.jarvis.android

import android.graphics.drawable.GradientDrawable
import android.text.InputType
import android.view.Gravity
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import app.jarvis.android.control.Executor
import app.jarvis.android.model.ModelLocal
import app.jarvis.android.model.MotorLocal
import app.jarvis.android.control.ServiciuAccesibilitate
import app.jarvis.android.control.ServiciuLucru
import app.jarvis.android.nucleu.AgentTelefon
import app.jarvis.android.nucleu.CoadaOffline
import app.jarvis.android.nucleu.ComenziLocale
import app.jarvis.android.nucleu.Formulare
import app.jarvis.android.nucleu.Triere
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/**
 * Discuția din modul offline: comenzile de telefon se fac pe loc, întrebările simple le răspunde modelul din telefon,
 * iar ce are nevoie de calculator rămâne în coadă și pleacă singur când revine legătura.
 */
class PanouOffline(private val act: MainActivity, private val scop: CoroutineScope, private val coada: CoadaOffline) {
    private val c = act
    private val mesaje = LinearLayout(c).apply { orientation = LinearLayout.VERTICAL; setPadding(Ui.dp(c, 16), Ui.dp(c, 8), Ui.dp(c, 16), Ui.dp(c, 8)) }
    private val derulare = ScrollView(c).apply { addView(mesaje); isFillViewport = false }
    private val nota = TextView(c).apply { textSize = 13f; setTextColor(c.getColor(R.color.text_stins)); setPadding(Ui.dp(c, 16), Ui.dp(c, 8), Ui.dp(c, 16), Ui.dp(c, 4)) }
    private val camp = EditText(c).apply {
        hint = "Scrie-i lui Jarvis"; textSize = 16f; setTextColor(c.getColor(R.color.text)); setHintTextColor(c.getColor(R.color.text_stins))
        inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES or InputType.TYPE_TEXT_FLAG_MULTI_LINE; maxLines = 4
        imeOptions = EditorInfo.IME_ACTION_SEND
        background = GradientDrawable().apply { cornerRadius = Ui.dp(c, 14).toFloat(); setColor(c.getColor(R.color.panou)); setStroke(Ui.dp(c, 1), c.getColor(R.color.linie)) }
        setPadding(Ui.dp(c, 14), Ui.dp(c, 12), Ui.dp(c, 14), Ui.dp(c, 12))
    }
    @Volatile var lucreaza = false
        private set

    val view: LinearLayout = LinearLayout(c).apply {
        orientation = LinearLayout.VERTICAL; setBackgroundColor(c.getColor(R.color.fundal)); isClickable = true
        addView(nota)
        addView(derulare, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        val jos = LinearLayout(c).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.BOTTOM; setPadding(Ui.dp(c, 12), Ui.dp(c, 6), Ui.dp(c, 12), Ui.dp(c, 10)) }
        jos.addView(camp, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = Ui.dp(c, 8) })
        jos.addView(Ui.buton(c, "Trimite", true) { trimiteDinCamp() })
        addView(jos)
    }

    init {
        camp.setOnEditorActionListener { _, id, _ -> if (id == EditorInfo.IME_ACTION_SEND) { trimiteDinCamp(); true } else false }
        actualizeaza()
    }

    /** Rândul de sus: cu ce răspunde acum și câte cereri așteaptă calculatorul. */
    fun actualizeaza() {
        val m = ModelLocal.ales(c)
        val model = when (ModelLocal.stare(c)) {
            ModelLocal.Stare.GATA -> "Răspunde modelul din telefon (${m.nume})."
            ModelLocal.Stare.SE_DESCARCA, ModelLocal.Stare.SE_VERIFICA -> "Modelul din telefon încă se descarcă."
            else -> "Modelul din telefon nu e descărcat (meniul Telefonul). Merg doar comenzile de telefon."
        }
        val n = coada.marime()
        nota.text = model + (if (n > 0) " În coadă pentru calculator: $n." else "")
    }

    private fun adauga(text: String, fel: String): TextView {
        val t = TextView(c).apply {
            this.text = text; textSize = 16f; setLineSpacing(0f, 1.2f); setTextIsSelectable(true)
            setTextColor(c.getColor(if (fel == "nota") R.color.text_stins else R.color.text))
            setPadding(Ui.dp(c, 12), Ui.dp(c, 8), Ui.dp(c, 12), Ui.dp(c, 8))
            if (fel == "tu") background = GradientDrawable().apply { cornerRadius = Ui.dp(c, 14).toFloat(); setColor(c.getColor(R.color.panou)) }
        }
        val lp = LinearLayout.LayoutParams(if (fel == "tu") ViewGroup.LayoutParams.WRAP_CONTENT else ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        lp.topMargin = Ui.dp(c, if (fel == "tu") 14 else 4); if (fel == "tu") lp.gravity = Gravity.END
        mesaje.addView(t, lp)
        derulare.post { derulare.fullScroll(ScrollView.FOCUS_DOWN) }
        return t
    }

    private fun inCoada(text: String, lamurire: String) {
        val pus = coada.pune(text)
        adauga(if (pus) lamurire else "Coada e plină. Cererea nu a fost păstrată.", "nota")
        actualizeaza()
    }

    private fun trimiteDinCamp() {
        val t = camp.text.toString().trim()
        if (t.isEmpty() || lucreaza) return
        camp.setText("")
        trimite(t)
    }

    /** Bucla de control: citește ecranul, alege un pas, îl face, verifică. Fiecare pas apare în discuție. */
    private suspend fun faPeTelefon(text: String) {
        var oprit = false
        adauga(if (MotorLocal.incarcat) "Mă ocup." else "Pornesc modelul din telefon. Prima dată durează mai mult.", "jarvis")
        val stop = adauga("Oprește", "nota")
        stop.setTextColor(c.getColor(R.color.atentie)); stop.setTextIsSelectable(false)
        stop.setOnClickListener { oprit = true; MotorLocal.opreste(); stop.text = "Mă opresc." }
        ServiciuLucru.atinge(c.applicationContext)
        val s = try {
            AgentTelefon.ruleaza(text,
                planifica = { cerere -> MotorLocal.intreaba(c, AgentTelefon.instructiuni, cerere) },
                executa = { pas -> ServiciuLucru.atinge(c.applicationContext); Executor.executa(pas, "offline") },
                laPas = { pas -> act.runOnUiThread { adauga(pas, "nota") } },
                oprit = { oprit })
        } catch (e: Throwable) { AgentTelefon.Sfarsit(false, "Modelul din telefon s-a oprit pe drum.", 0) }
        mesaje.removeView(stop)
        adauga(s.mesaj, "jarvis")
        // Înapoi în Jarvis, ca să vezi ce s-a făcut.
        if (s.pasi > 0) try { c.startActivity(android.content.Intent(c, MainActivity::class.java).addFlags(android.content.Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)) } catch (_: Exception) {}
    }

    fun trimite(text: String) {
        adauga(text, "tu")
        scop.launch {
            lucreaza = true
            try {
                // 1. Comenzile de telefon se fac pe loc, fără model.
                val comanda = ComenziLocale.citeste(text)
                if (comanda != null) { adauga(Formulare.text(comanda, Executor.executa(comanda, "offline")), "jarvis"); return@launch }
                // 2. Ce are nevoie de calculator așteaptă calculatorul.
                if (Triere.areNevoieDePc(text)) { inCoada(text, "Pentru asta am nevoie de calculator. Am pus cererea în coadă și o trimit când revine."); return@launch }
                // 3. Un lucru de făcut pe telefon în mai mulți pași: modelul din telefon alege pașii, unul câte unul.
                if (AgentTelefon.eSarcina(text) && ModelLocal.stare(c) == ModelLocal.Stare.GATA) {
                    if (ServiciuAccesibilitate.instanta == null) { adauga("Ca să fac asta în locul tău am nevoie de accesul la ecran. Îl pornești din meniul Telefonul.", "jarvis"); return@launch }
                    faPeTelefon(text); return@launch
                }
                // 4. Restul îl răspunde modelul din telefon.
                if (ModelLocal.stare(c) != ModelLocal.Stare.GATA) { inCoada(text, "Modelul din telefon nu e descărcat. Am pus cererea în coadă pentru calculator."); return@launch }
                val rand = adauga(if (MotorLocal.incarcat) "…" else "Pornesc modelul din telefon. Prima dată durează mai mult.", "jarvis")
                val r = try {
                    MotorLocal.raspunde(c, text) { partial -> if (partial.length > 5 && !partial.trimStart().startsWith("[")) act.runOnUiThread { rand.text = partial } }
                } catch (e: Throwable) {
                    rand.text = "Modelul din telefon nu a putut răspunde."
                    inCoada(text, "Am pus cererea în coadă pentru calculator."); return@launch
                }
                if (Triere.modelulCerePc(r) || r.isBlank()) { mesaje.removeView(rand); inCoada(text, "Pentru asta am nevoie de calculator. Am pus cererea în coadă și o trimit când revine.") }
                else {
                    rand.text = r
                    val si = adauga("Trimite și la calculator", "nota")
                    si.setTextColor(c.getColor(R.color.accent)); si.setTextIsSelectable(false)
                    si.setOnClickListener { if (coada.pune(text)) { si.text = "Pusă în coadă pentru calculator."; si.setOnClickListener(null); actualizeaza() } }
                }
            } finally { lucreaza = false }
        }
    }
}
