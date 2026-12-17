package app.jarvis.android

import android.app.Activity
import android.content.Context
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.util.TypedValue
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

/** Bucăți de ecran făcute din cod, în culorile paginii Jarvis. */
object Ui {
    fun dp(c: Context, v: Int): Int = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), c.resources.displayMetrics).toInt()

    fun titlu(c: Context, t: String): TextView = TextView(c).apply {
        text = t; textSize = 20f; setTextColor(c.getColor(R.color.text)); setTypeface(typeface, Typeface.BOLD); setPadding(0, dp(c, 18), 0, dp(c, 6))
    }
    fun text(c: Context, t: String, stins: Boolean = false): TextView = TextView(c).apply {
        text = t; textSize = 15f; setTextColor(c.getColor(if (stins) R.color.text_stins else R.color.text)); setLineSpacing(0f, 1.15f); setPadding(0, dp(c, 3), 0, dp(c, 3))
    }
    fun buton(c: Context, t: String, plin: Boolean = false, la: (View) -> Unit): Button = Button(c).apply {
        text = t; isAllCaps = false; textSize = 15f; minHeight = dp(c, 48); minimumHeight = dp(c, 48)
        setTextColor(if (plin) 0xFF000000.toInt() else c.getColor(R.color.text))
        background = GradientDrawable().apply { cornerRadius = dp(c, 12).toFloat(); if (plin) setColor(c.getColor(R.color.accent)) else { setColor(c.getColor(R.color.panou)); setStroke(dp(c, 1), c.getColor(R.color.linie)) } }
        setPadding(dp(c, 16), 0, dp(c, 16), 0)
        setOnClickListener(la)
    }
    fun cutie(c: Context): LinearLayout = LinearLayout(c).apply {
        orientation = LinearLayout.VERTICAL; setPadding(dp(c, 14), dp(c, 12), dp(c, 14), dp(c, 12))
        background = GradientDrawable().apply { cornerRadius = dp(c, 14).toFloat(); setColor(c.getColor(R.color.panou)); setStroke(dp(c, 1), c.getColor(R.color.linie)) }
    }
    fun cuSpatiu(v: View, sus: Int = 10): View = v.apply {
        layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(v.context, sus) }
    }

    /** O pagină simplă care derulează, cu marginile sistemului respectate. Întoarce coloana în care se pun rândurile. */
    fun pagina(a: Activity): LinearLayout {
        val col = LinearLayout(a).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(a, 18), dp(a, 8), dp(a, 18), dp(a, 28)) }
        val sv = ScrollView(a).apply { addView(col); setBackgroundColor(a.getColor(R.color.fundal)); isFillViewport = true }
        sv.setOnApplyWindowInsetsListener { v, i ->
            val b = i.getInsets(android.view.WindowInsets.Type.systemBars() or android.view.WindowInsets.Type.displayCutout())
            v.setPadding(b.left, b.top, b.right, b.bottom); i
        }
        a.setContentView(sv)
        return col
    }

    fun marime(octeti: Long): String = when {
        octeti >= 1_000_000_000 -> String.format(java.util.Locale.ROOT, "%.1f GB", octeti / 1e9)
        octeti >= 1_000_000 -> "${octeti / 1_000_000} MB"
        else -> "${octeti / 1000} KB"
    }
    fun durata(minute: Long): String = if (minute >= 60) "${minute / 60} h ${minute % 60} min" else "$minute min"
}
