# LernKompass V16.3 – lokale KI und Bildgenerierung

LernKompass läuft als installierbare PWA. Die KI-Inferenz erfolgt direkt auf dem Gerät über WebLLM und WebGPU. Es gibt keine Cloudflare-KI-API und keinen Server, an den Chat oder Schulmaterialien gesendet werden.

## Erststart auf dem iPad

1. In Safari öffnen: https://abrings33-cell.github.io/lernkompass/
2. „Lokale KI herunterladen und starten“ antippen.
3. WLAN eingeschaltet lassen und Safari während des ersten Downloads im Vordergrund lassen.
4. Warten, bis „Lokale KI ist bereit“ erscheint.
5. Optional: Safari > Teilen > Zum Home-Bildschirm.

Der erste Start lädt WebLLM und das Modell von externen Paket-/Modelldiensten. Die Modell-Inferenz läuft danach lokal im Browser. Safari kann zwischengespeicherte Modell-Dateien bei Speichermangel entfernen.

## Modellwahl

- iPad/iPhone: Qwen 3.5 0,8B (q4f16).
- Mac: Qwen 3.5 4B (q4f16), bei Ladefehler Qwen 3.5 2B.
- WebLLM-Version: 0.2.89.

Die tatsächliche Nutzbarkeit hängt von WebGPU, Safari-Version und verfügbarem Gerätespeicher ab. Ein echter iPad-Test ist noch erforderlich.

## Echte KI-Bilder

- In LernKompass den Bereich „Echte KI-Bilder“ öffnen.
- Verwendet wird NanoDiffuser: ein kleines, lokal im Browser laufendes Text-zu-Bild-Modell mit WebGPU.
- Beim ersten Start werden ungefähr 400 MB Modell-Dateien geladen; die Berechnung läuft anschließend auf der Geräte-GPU, nicht auf einem KI-Server.
- Ausgabe: 512 × 512 Pixel. Das Modell benötigt WebGPU mit `shader-f16`; bei nicht unterstützten Geräten wird die Funktion gesperrt.
- Browser-Hinweis: ONNX Runtime Web führt Safari (macOS/iPadOS) in seiner aktuellen WebGPU-Kompatibilitätstabelle nicht als unterstützte Plattform. Chrome/Edge auf macOS sind dokumentiert; die Ausführung auf iPad/iPhone bleibt experimentell und ist nicht end-to-end bestätigt.
- Der Modellcache wird getrennt vom App-Cache gespeichert. Browser können Cache-Dateien bei Platzmangel dennoch löschen.
- Bildbeschreibungen bleiben lokal. Modell- und Programmbibliotheken werden aus externen Quellen geladen.
- Modellinformationen und Lizenz: https://huggingface.co/utkucoban/NanoDiffuser

## Online-Recherche

Optional werden öffentliche Wikipedia-Artikel gesucht. Dabei wird nur eine Suchanfrage aus Fach, Thema und aktueller Frage gesendet. Chatverlauf und Schulmaterialdateien werden nicht übertragen. Wikipedia ist keine vollständige Internetsuche.

## Datenschutz

- Chat und Lernfragen werden lokal im Browser gespeichert.
- Schulmaterialien (TXT/MD bis 1 MB) werden lokal eingelesen und nur bei aktivierter Option in den lokalen Modell-Prompt aufgenommen.
- Bitte keine privaten Angaben in Online-Suchfragen schreiben.
