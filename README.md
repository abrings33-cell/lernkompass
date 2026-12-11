# LernKompass V12 – Cloudflare Workers AI

Responsive PWA für iPhone, iPad und Mac mit Dark Mode, Hoch-/Querformat und KI-Lernbegleiter.

## KI-Anbindung

Diese Version nutzt **Cloudflare Workers AI** mit **GLM-4.7-Flash** (`@cf/zai-org/glm-4.7-flash`). Cloudflare führt das Modell als mehrsprachig, dialog- und anweisungsorientiert, mit 131.072 Token Kontext und Reasoning-Unterstützung. Das Modell ist laut Cloudflare weiterhin im Workers-Free-Tarif verfügbar.

Es ist kein separater Modell-API-Schlüssel nötig. Der Cloudflare Worker verwendet eine Workers-AI-Bindung namens `AI`. Die App ruft ausschließlich den eigenen Worker auf.

## Kostenrahmen

Cloudflare weist für Workers Free 10.000 Neurons pro Tag aus. Das Kontingent wird täglich um 00:00 UTC zurückgesetzt. Wird das Kontingent im Free-Tarif erreicht, schlagen weitere Inferenzanfragen fehl. Zum Überschreiten ist ein Upgrade auf Workers Paid erforderlich. Für eine strikt kostenlose Nutzung **nicht upgraden**, keine Prepaid-AI-Gateway-Guthaben aktivieren und Workers Free beibehalten. Verfügbarkeit und Gratis-Kontingent können sich in Zukunft ändern.

## Einrichtung

Die vollständige Anleitung ist in `KI-EINRICHTEN.txt` und `worker/EINRICHTUNG-KI.txt`. Kurzfassung:

1. App-Dateien in ein GitHub-Pages-Repository hochladen und Pages aktivieren. GitHub Free erfordert dafür ein öffentliches Repository. Keine privaten Daten oder Schlüssel hochladen.
2. Im Cloudflare-Konto einen Worker `lernkompass-ai` anlegen und `worker/index.js` einsetzen.
3. Unter Settings → Bindings eine Workers-AI-Bindung mit dem Namen `AI` hinzufügen.
4. Unter Settings → Variables and Secrets `APP_ACCESS_CODE` als Secret und `ALLOWED_ORIGINS` als Textvariable setzen. `MODEL_ID` ist `@cf/zai-org/glm-4.7-flash`.
5. Worker deployen. Die Adresse mit `/chat` in den KI-Verbindungseinstellungen von LernKompass eintragen.

Das Cloudflare-Konto und der Worker sollten von einer erziehungsberechtigten Person verwaltet werden.

## Datenschutz

Cloudflare beschreibt Standardinferenz ohne zustandsbehaftete Funktionen mit Zero Data Retention und sagt, dass Customer Content nicht zum Training von KI-Modellen verwendet wird. Technische Betriebsmetadaten können verarbeitet werden. Der Worker dieses Projekts schreibt keine Fragen in Logs oder Datenbanken. Der Chatverlauf wird lokal auf dem jeweiligen Gerät gespeichert. Materialtext wird nur dann gesendet, wenn das Kontrollkästchen ausdrücklich aktiviert ist. Keine persönlichen oder vertraulichen Angaben senden.

## Funktionsumfang

- Responsive Layouts für iPhone, iPad und Mac, Hoch- und Querformat
- Dark Mode und barrierearme Darstellung
- vier Lernschritte: Erklärung, Grafik, Beispiel, Üben
- KI-Chat direkt im Erklärbereich
- lokaler Lern- und Chatverlauf
- TXT-/MD-Dateien werden lokal eingelesen; Versand nur mit ausdrücklicher Auswahl
- Service-Worker-Offline-App-Shell nach erstem erfolgreichen Laden

## Noch nicht enthalten

- Automatische Synchronisierung zwischen iPhone, iPad und Mac
- PDF-Textextraktion
- Vollwertiges Benutzerkonto
- Echte Live-Verbindung ist erst nach Worker-Deployment und Einrichtung der AI-Bindung aktiv.
