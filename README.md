# tasktracker mit Supabase

Der Branch `supabase` enthält die getrennte Entwicklungsfassung. Die [Drive-Version auf main](https://github.com/KillerLKW/Tasktracker/tree/main) bleibt unter [GitHub Pages](https://killerlkw.github.io/Tasktracker/) erreichbar. Die beiden Fassungen teilen keine Synchronisierung.

Für einen lokalen Test im Ordner dieses Branches mit Node.js `node preview.cjs` starten. Danach [die lokale Vorschau](http://127.0.0.1:43127/) öffnen. Strg+C beendet die Vorschau. Der Server lauscht nur auf diesem Computer und liefert ausschließlich die Website-Dateien aus.

Statische Web-App für Aufgaben, Projekte, Wochen- und Semesterplanung sowie Standard- und Pomodoro-Zeiterfassung.

Bei Aufgaben mit Unteraufgaben wird der Fortschritt automatisch aus dem Anteil erledigter Schritte berechnet. Projektüberschriften zeigen den Gesamtfortschritt als Durchschnitt aller nicht gelöschten Aufgaben des Projekts, unabhängig von Ansichtsfiltern. Jede Aufgabe zählt gleich viel; erledigte Aufgaben zählen zu 100 %. Ohne Unteraufgaben ist weiterhin eine manuelle Fortschrittsangabe möglich. Ein Fortschritt von 100 % erledigt die Aufgabe nicht automatisch.

Die Zeiterfassung verbindet Pomodoro-Fokusring und Aufgabenbereich: Unteraufgaben lassen sich bei laufendem Timer abhaken, Notizen sind direkt erreichbar. Bei genügend Platz stehen Timer und Aufgabe nebeneinander, sonst untereinander. Standardtimer und Pomodoro funktionieren auch ohne Aufgabe; Zeitprotokoll und gespeicherte Zeiten bleiben beim Moduswechsel erhalten.

Unter „Pomodoro einstellen“ lassen sich Fokuszeit, kurze und lange Pause sowie die Runden bis zur langen Pause festlegen. Diese Einstellungen gehören zum ausgewählten Aufgaben- oder freien Timer und werden mit der Trackerdatei synchronisiert. Zum Ändern muss die Sitzung beendet sein; erfasste Arbeitszeit bleibt erhalten.

In der Wochenansicht lassen sich Aufgaben am Punktgriff in eine andere Woche ziehen, mit Maus oder Touch. Am fokussierten Griff verschieben Pfeil nach oben/unten um eine Woche. Der Wochentag bleibt erhalten; geändert wird nur das Bearbeitungsdatum, nicht die Frist oder das Projekt. Das gilt auch beim Ablegen über einer anderen Projektspalte. Bei Serien wird nur der ausgewählte Termin verschoben; bereits angelegte Folgetermine und das ursprüngliche Folgeschema unbegrenzter Serien bleiben erhalten. Escape beziehungsweise Abbrechen der Berührung verwirft den laufenden Ziehvorgang.

## Supabase einrichten

Google dient der Anmeldung. Die App verwendet einen eigenen Browserspeicher. Du kannst sie ohne Anmeldung lokal verwenden.

### 1. Supabase vorbereiten

- Im Supabase-Dashboard das gewünschte Projekt öffnen. Im SQL Editor den vollständigen Inhalt von `supabase/setup.sql` ausführen. Die Einrichtung ist wiederholbar; vorhandene Tracker werden nicht gelöscht. Die Rollen und Zeilenrichtlinien begrenzen die Daten auf Eigentümer und freigegebene Mitglieder.
- Für die Vorschau unter **Authentication → URL Configuration → Redirect URLs** die genaue Adresse `http://127.0.0.1:43127/` hinzufügen. Eine bereits verwendete Site URL kann bleiben. Beim späteren Hosting die tatsächliche URL der Supabase-Fassung eintragen. Der Pfad der Drive-Website gehört nur zur Drive-Fassung.
- In der Google Auth Platform einen OAuth-Client vom Typ Webanwendung anlegen. Für die Vorschau `http://127.0.0.1:43127` als JavaScript-Ursprung eintragen. Den Google-Anmeldeanbieter in Supabase öffnen und dessen genaue Callback-URL (typischerweise `https://<projekt-ref>.supabase.co/auth/v1/callback`) als autorisierte Weiterleitungs-URI beim Google-Client eintragen. Client ID und Client Secret nur beim Google-Anbieter in Supabase hinterlegen. Für diese App reichen die Berechtigungen für Identität (openid, email, profile).
- Projekt-URL und öffentlichen Publishable Key (`sb_publishable_…`) aus dem Projekt übernehmen. Niemals einen Secret Key, Service-Role-Key, Datenbankpasswort oder Google Client Secret in der Website speichern.

Siehe [Google-Anmeldung in Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) und [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).

### 2. App verwenden und Daten übernehmen

1. In der bisherigen Drive-Version den vollständig synchronisierten Stand als JSON herunterladen und die Datei unabhängig sichern. Nicht die Drive-Datei löschen.
2. Die Supabase-Fassung unter HTTPS oder localhost öffnen. Unter Einstellungen → Supabase die Projekt-URL und den Publishable Key speichern und „Mit Google anmelden“ wählen.
3. Unter Einstellungen → Dateien & Speicherung den gesicherten JSON-Tracker importieren. Anschließend unter Supabase „Aktuellen Stand privat übernehmen“ wählen und die Anzahl von Aufgaben und Projekten prüfen. Diese Übernahme erstellt einen neuen privaten Tracker; ein bereits vorhandener privater Tracker wird nicht überschrieben.
4. Auf weiteren Geräten mit demselben Konto anmelden und den vorhandenen privaten Tracker öffnen. Keinen weiteren Import ausführen. Vor dem endgültigen Wechsel Aufgaben, Fristen, Unteraufgaben, Projekte, Timer und unbekannte JSON-Felder anhand einer Testkopie prüfen.

### Gemeinsame Projekte

Eigentümer erstellen ein zunächst leeres gemeinsames Projekt. Teilnehmende melden sich einmal an und geben ihre Konto-ID aus den Supabase-Einstellungen an den Eigentümer. Dieser öffnet Projektzugriff verwalten und erteilt Bearbeitungszugriff. Alle Mitglieder können den gesamten Inhalt dieses gemeinsamen Trackers sehen und bearbeiten; der private Tracker ist getrennt und nicht freigebbar. Eigentümer können den Zugriff widerrufen. Bereits auf einem anderen Gerät gespeicherte Kopien können technisch nicht zurückgerufen werden.

### Speicherung und Sicherheit

Die Website verwendet einen fest versionierten Supabase-Browserclient mit Integritätsprüfung, der erst bei bewusster Anmeldung geladen wird. Anmeldung mit PKCE; keine Zugangstokens in Tracker-Exporten. Änderungen werden zunächst lokal gespeichert und bei geöffneter Website ungefähr alle drei Sekunden abgeglichen. Der Server akzeptiert Änderungen nur mit der aktuellen Revision; unabhängige Änderungen werden zusammengeführt und bei Widersprüchen entscheidet die Person selbst. Es handelt sich derzeit um periodischen Abgleich, nicht um Supabase-Realtime. Keine parallele Drive-Synchronisierung. Ist die App inklusive SDK und gültiger gespeicherter Anmeldung verfügbar, stellt sie auch bei nicht erreichbarer Daten-API den zuletzt geöffneten kontogebundenen Arbeitsstand wieder her. Nach Wiederverbindung synchronisiert sie ausstehende Änderungen. Eine entzogene Freigabe erlaubt keinen Upload; ausstehende lokale Änderungen bleiben zur JSON-Sicherung erhalten. Ein vollständiger Offline-Start ohne verfügbare App-Dateien/SDK oder gültige Anmeldung ist damit noch nicht garantiert.

### Testen und veröffentlichen

Die lokale Datenbankprüfung nutzt PGlite; Browser-Tests simulieren Google/Supabase mit synthetischen Konten und Aufgaben. Sie ersetzen keine End-to-End-Prüfung mit einem echten getrennten Testprojekt. Im Verzeichnis `website`:

```powershell
$env:PLAYWRIGHT_PATH = "$HOME\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\node_modules\playwright"
$env:PLAYWRIGHT_BROWSERS_PATH = (Resolve-Path '../../Tests/.browsers').Path
node ../Tests/supabase-test.cjs
node ../Tests/sync-merge.cjs
```

Die GitHub-Pages-Vorlage liefert ausschließlich `index.html`, `styles.css`, `app.js`, `storage.js`, `cloud.js`, `logo.svg` und `apple-touch-icon.png` aus. SQL, Tests, private Dateien, Zugangsdaten und Sicherungen gehören nicht ins öffentliche Website-Artefakt. Eine Umstellung der bisherigen Live-Website erfolgt erst nach erfolgreicher Prüfung des tatsächlichen Supabase-Projekts und geplanter Datenübernahme.
