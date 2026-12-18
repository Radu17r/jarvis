# Licențe terțe / Third-party licences

<!-- Generat din aplicatie/licente.json (node aplicatie/licente.mjs). Nu se scrie de mână. -->

## Licențele componentelor terțe

*Informare, nu consultanță juridică. Lista adună licențele publice ale componentelor; înainte să vinzi Jarvis sau să îl dai clienților, arat-o unui avocat.*

Actualizat: 2026-12-18.

| Componentă | Licență | Uz comercial | Unde | Notă |
|---|---|---|---|---|
| [Jarvis](https://github.com/Radu17r/jarvis/blob/main/LICENSE) | MIT | da | în repo și în installer | Codul aplicației. Păstrezi nota de copyright. |
| [openWakeWord: modelele „hey jarvis”, melspectrogram, embedding](https://huggingface.co/davidscripka/openwakeword) | CC BY-NC-SA 4.0 | NU | în repo și în installer | David Scripka. Doar uz necomercial; aceeași licență la redistribuire. Fișierele din aplicatie/web/trezire (vezi LICENTA.md de acolo). Înlocuirea plănuită: un model antrenat cu livekit-wakeword (Apache 2.0). |
| [openWakeWord (codul de referință)](https://github.com/dscripka/openWakeWord) | Apache 2.0 | da | doar ca referință | Detectorul din pagină e scris după el; codul lui nu e inclus. |
| [ONNX Runtime Web 1.22.0](https://github.com/microsoft/onnxruntime) | MIT | da | în repo și în installer | Microsoft. Rulează modelele de trezire în pagină. |
| [Node.js](https://github.com/nodejs/node/blob/main/LICENSE) | MIT | da | în repo și în installer | Inclus în installer. |
| [npm](https://github.com/npm/cli/blob/latest/LICENSE) | Artistic License 2.0 | da | în repo și în installer | Inclus în installer (node/node_modules/npm/LICENSE). |
| [Claude Agent SDK](https://code.claude.com/docs/en/legal-and-compliance) | Termenii Anthropic | cu condiții | descărcat la configurare | Se descarcă la configurare. Cine îl dă altora: doar cu cheie API; abonamentul Claude nu se oferă în aplicații terțe. |
| [Codex SDK (OpenAI)](https://developers.openai.com/codex/auth) | Apache 2.0 (codul); termenii OpenAI (serviciul) | cu condiții | descărcat la configurare | Se descarcă la configurare. Contul ChatGPT într-o aplicație dată altora: de lămurit cu OpenAI; calea sigură e cheia API. |
| [Open-Meteo (prognoza)](https://open-meteo.com/en/terms) | Date CC BY 4.0; API-ul gratuit doar necomercial | NU | serviciu pe internet | Sursa implicită a vremii. Pentru uz comercial: abonament Open-Meteo sau MET Norway, din Setări › Confidențialitate. |
| [MET Norway (api.met.no)](https://api.met.no/doc/TermsOfService) | CC BY 4.0 / NLOD 2.0 | da | serviciu pe internet | Sursa de vreme pregătită ca alternativă; cere doar identificarea aplicației. |
| [OpenStreetMap Nominatim (căutarea localității pentru MET Norway)](https://operations.osmfoundation.org/policies/nominatim/) | Date ODbL; politica de folosire Nominatim | cu condiții | serviciu pe internet | Doar cu sursa MET Norway: o cerere pe localitate, ținută minte. |
| [Vocile Microsoft prin edge-tts](https://learn.microsoft.com/en-us/answers/questions/2088770/are-opensource-edge-tts-free-for-commercial-use) | Biblioteca: liberă; serviciul: fără licență publică | neclar | instalat separat, pe calculator | Neoficial: poate fi oprit oricând. Textul răspunsurilor pleacă la Microsoft. Pentru contract: Azure AI Speech sau „doar voci offline”. |
| [Piper (piper1-gpl)](https://github.com/OHF-Voice/piper1-gpl) | GPL-3.0 | cu condiții | instalat separat, pe calculator | Nu e în pachet; îl instalezi separat. Dacă ajunge în installer: textul GPL și sursa. |
| [Vocea Piper ro_RO-mihai](https://huggingface.co/rhasspy/piper-voices/tree/main/ro/ro_RO/mihai/medium) | Set de date CC0 | da | instalat separat, pe calculator | Fără obligații. |
| [Vocea Piper en_GB-alan](https://huggingface.co/rhasspy/piper-voices/raw/main/en/en_GB/alan/medium/MODEL_CARD) | Set de date „all rights reserved” | NU | instalat separat, pe calculator | „Not licensed for commercial use”. Înlocuire pregătită: Kokoro (George, Lewis), din Setări › Confidențialitate. |
| [Kokoro (model și voci)](https://huggingface.co/hexgrad/Kokoro-82M) | Apache 2.0 | da | instalat separat, pe calculator | Vocile offline englezești George și Lewis. |
| [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | Apache 2.0 | da | instalat separat, pe calculator | Rulează Kokoro și recunoașterea locală. |
| [Whisper large-v3-turbo](https://github.com/openai/whisper) | MIT | da | instalat separat, pe calculator | Recunoașterea vocii fără internet. |
| [faster-whisper](https://github.com/SYSTRAN/faster-whisper) | MIT | da | instalat separat, pe calculator | Rulează Whisper pe calculator. |
| Parakeet Ro 110M | De verificat | neclar | instalat separat, pe calculator | Licența nu a putut fi confirmată; verifică pagina modelului de unde l-ai descărcat. |
| [Ollama](https://github.com/ollama/ollama) | MIT (fiecare model are licența lui) | da | instalat separat, pe calculator | Modelul local de pe calculator; verifici licența modelului ales. |
| [Gemma 4 (telefon)](https://opensource.googleblog.com/2026/03/gemma-4-expanding-the-gemmaverse-with-apache-20.html) | Apache 2.0 | da | în aplicația Android | Descărcat de pe Hugging Face de aplicația Android. |
| [LiteRT-LM](https://github.com/google-ai-edge/LiteRT-LM) | Apache 2.0 | da | în aplicația Android | Rulează modelul de pe telefon. |
| [AndroidX (core, webkit, work), kotlinx-coroutines](https://developer.android.com/jetpack/androidx) | Apache 2.0 | da | în aplicația Android | Bibliotecile aplicației Android. |
| [Google Play services code scanner](https://developers.google.com/android/guides/overview) | Termenii Google Play services | da | în aplicația Android | Scanarea codului QR la conectarea telefonului. |

**Componente care nu permit uzul comercial (sau nu e clar): de înlocuit înainte să oferi Jarvis altora.** openWakeWord: modelele „hey jarvis”, melspectrogram, embedding; Open-Meteo (prognoza); Vocile Microsoft prin edge-tts; Vocea Piper en_GB-alan; Parakeet Ro 110M.

## Third-party licences

*Information, not legal advice. The list gathers the public licences of the components; before selling Jarvis or giving it to clients, show it to a lawyer.*

Updated: 2026-12-18.

| Component | Licence | Commercial use | Where | Note |
|---|---|---|---|---|
| [Jarvis](https://github.com/Radu17r/jarvis/blob/main/LICENSE) | MIT | yes | in the repo and the installer | The application code. Keep the copyright notice. |
| [openWakeWord: modelele „hey jarvis”, melspectrogram, embedding](https://huggingface.co/davidscripka/openwakeword) | CC BY-NC-SA 4.0 | NO | in the repo and the installer | David Scripka. Non-commercial use only; same licence when redistributed. The files in aplicatie/web/trezire (see LICENTA.md there). Planned replacement: a model trained with livekit-wakeword (Apache 2.0). |
| [openWakeWord (codul de referință)](https://github.com/dscripka/openWakeWord) | Apache 2.0 | yes | reference only | The detector in the page follows it; its code is not included. |
| [ONNX Runtime Web 1.22.0](https://github.com/microsoft/onnxruntime) | MIT | yes | in the repo and the installer | Microsoft. Runs the wake-word models in the page. |
| [Node.js](https://github.com/nodejs/node/blob/main/LICENSE) | MIT | yes | in the repo and the installer | Included in the installer. |
| [npm](https://github.com/npm/cli/blob/latest/LICENSE) | Artistic License 2.0 | yes | in the repo and the installer | Included in the installer (node/node_modules/npm/LICENSE). |
| [Claude Agent SDK](https://code.claude.com/docs/en/legal-and-compliance) | Termenii Anthropic | with conditions | downloaded during setup | Downloaded during setup. When given to others: API key only; the Claude subscription is not offered in third-party apps. |
| [Codex SDK (OpenAI)](https://developers.openai.com/codex/auth) | Apache 2.0 (codul); termenii OpenAI (serviciul) | with conditions | downloaded during setup | Downloaded during setup. A ChatGPT account inside an app given to others: to be cleared with OpenAI; the safe path is an API key. |
| [Open-Meteo (prognoza)](https://open-meteo.com/en/terms) | Date CC BY 4.0; API-ul gratuit doar necomercial | NO | online service | The default weather source. For commercial use: an Open-Meteo subscription or MET Norway, from Settings › Privacy. |
| [MET Norway (api.met.no)](https://api.met.no/doc/TermsOfService) | CC BY 4.0 / NLOD 2.0 | yes | online service | The weather source prepared as an alternative; it only asks the app to identify itself. |
| [OpenStreetMap Nominatim (căutarea localității pentru MET Norway)](https://operations.osmfoundation.org/policies/nominatim/) | Date ODbL; politica de folosire Nominatim | with conditions | online service | Only with the MET Norway source: one request per place, remembered. |
| [Vocile Microsoft prin edge-tts](https://learn.microsoft.com/en-us/answers/questions/2088770/are-opensource-edge-tts-free-for-commercial-use) | Biblioteca: liberă; serviciul: fără licență publică | unclear | installed separately, on the computer | Unofficial: may stop at any time. Reply text goes to Microsoft. For a contract: Azure AI Speech or "offline voices only". |
| [Piper (piper1-gpl)](https://github.com/OHF-Voice/piper1-gpl) | GPL-3.0 | with conditions | installed separately, on the computer | Not in the package; you install it separately. If it ever ships: the GPL text and the source. |
| [Vocea Piper ro_RO-mihai](https://huggingface.co/rhasspy/piper-voices/tree/main/ro/ro_RO/mihai/medium) | Set de date CC0 | yes | installed separately, on the computer | No obligations. |
| [Vocea Piper en_GB-alan](https://huggingface.co/rhasspy/piper-voices/raw/main/en/en_GB/alan/medium/MODEL_CARD) | Set de date „all rights reserved” | NO | installed separately, on the computer | "Not licensed for commercial use". Prepared replacement: Kokoro (George, Lewis), from Settings › Privacy. |
| [Kokoro (model și voci)](https://huggingface.co/hexgrad/Kokoro-82M) | Apache 2.0 | yes | installed separately, on the computer | The English offline voices George and Lewis. |
| [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | Apache 2.0 | yes | installed separately, on the computer | Runs Kokoro and local recognition. |
| [Whisper large-v3-turbo](https://github.com/openai/whisper) | MIT | yes | installed separately, on the computer | Speech recognition without internet. |
| [faster-whisper](https://github.com/SYSTRAN/faster-whisper) | MIT | yes | installed separately, on the computer | Runs Whisper on the computer. |
| Parakeet Ro 110M | De verificat | unclear | installed separately, on the computer | The licence could not be confirmed; check the model page you downloaded it from. |
| [Ollama](https://github.com/ollama/ollama) | MIT (fiecare model are licența lui) | yes | installed separately, on the computer | The local model on the computer; check the licence of the model you pick. |
| [Gemma 4 (telefon)](https://opensource.googleblog.com/2026/03/gemma-4-expanding-the-gemmaverse-with-apache-20.html) | Apache 2.0 | yes | in the Android app | Downloaded from Hugging Face by the Android app. |
| [LiteRT-LM](https://github.com/google-ai-edge/LiteRT-LM) | Apache 2.0 | yes | in the Android app | Runs the model on the phone. |
| [AndroidX (core, webkit, work), kotlinx-coroutines](https://developer.android.com/jetpack/androidx) | Apache 2.0 | yes | in the Android app | The Android app's libraries. |
| [Google Play services code scanner](https://developers.google.com/android/guides/overview) | Termenii Google Play services | yes | in the Android app | Scanning the QR code when connecting the phone. |

**Components that do not allow commercial use (or where it is unclear): replace them before offering Jarvis to others.** openWakeWord: modelele „hey jarvis”, melspectrogram, embedding; Open-Meteo (prognoza); Vocile Microsoft prin edge-tts; Vocea Piper en_GB-alan; Parakeet Ro 110M.
