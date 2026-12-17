package app.jarvis.android.nucleu

/** Alege cel mai bun model care încape în telefon. Modelul nu e în APK: se descarcă o dată, pe Wi-Fi. */
object AlegereModel {
    data class Model(
        val id: String, val nume: String, val fisier: String, val url: String,
        val octeti: Long, val sha256: String, val ramMinim: Long,
    ) {
        val marimeText: String get() = String.format(java.util.Locale.ROOT, "%.1f GB", octeti / 1e9).replace('.', ',')
    }

    private const val GB = 1024L * 1024 * 1024

    // Gemma 4 (Apache 2.0), format LiteRT-LM, din depozitul public litert-community, la o revizie fixă.
    val E4B = Model(
        "gemma-4-e4b", "Gemma 4 E4B", "gemma-4-E4B-it.litertlm",
        "https://huggingface.co/litert-community/gemma-4-E4B-it-litert-lm/resolve/80a37bb066c198b9464c839124b8541c33d5463f/gemma-4-E4B-it.litertlm",
        3_486_040_064, "5fe10535721076d52470ace26f54952b1648fbbaf5e56f707e5432a74dc5bd1d", 7 * GB,
    )
    val E2B = Model(
        "gemma-4-e2b", "Gemma 4 E2B", "gemma-4-E2B-it.litertlm",
        "https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/resolve/ee5aff3ceb300961612fa38b314dd4ff8dfabea0/gemma-4-E2B-it.litertlm",
        2_481_831_936, "3bbd6af6e175fec302cf1a0ebbbf13a0dd15a446215e20abec980042d9f27415", 0,
    )
    val toate = listOf(E4B, E2B)

    fun dupaId(id: String?): Model? = toate.firstOrNull { it.id == id }

    /**
     * Un telefon „de 8 GB" raportează cam 7,2–7,6 GB, de aceea pragul e 7 GB.
     * @param ramTotal memoria telefonului, în octeți
     */
    fun alege(ramTotal: Long): Model = if (ramTotal >= E4B.ramMinim) E4B else E2B

    /** Spațiul liber cerut: modelul plus o rezervă pentru fișierele de lucru. */
    fun spatiuNecesar(m: Model): Long = m.octeti + GB / 2

    /** Sub 5 GB de memorie nici modelul mic nu merge bine: spunem din timp. */
    fun preaPutinaMemorie(ramTotal: Long): Boolean = ramTotal < 5 * GB
}
