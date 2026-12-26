# tasktracker mit Supabase

**[Supabase-Version öffnen](https://killerlkw.github.io/Tasktracker/supabase/)** · [Drive-Version öffnen](https://killerlkw.github.io/Tasktracker/)

Beide Versionen laufen unabhängig. Der Branch `supabase` enthält die Supabase-Version. Die [Drive-Version auf main](https://github.com/KillerLKW/Tasktracker/tree/main) bleibt unter ihrer bisherigen Adresse erreichbar. Änderungen werden zwischen den beiden Versionen nicht abgeglichen.

Nach der Anmeldung öffnet sich dein privater Tracker automatisch. Beim nächsten Start im selben Browser bleibt die Sitzung erhalten und der zuletzt geöffnete private Tracker oder das gemeinsame Projekt wird wieder geladen. Mit **Abmelden** beendest du die Sitzung auf diesem Gerät. Das Projekt ist auf dieser Website bereits hinterlegt. Bei einem vorhandenen Tracker ist kein erneuter Datenimport erforderlich.

Für einen lokalen Test im Ordner dieses Branches mit Node.js `node preview.cjs` starten. Danach [die lokale Vorschau](http://127.0.0.1:43127/) öffnen. Strg+C beendet die Vorschau. Der Server lauscht nur auf diesem Computer und liefert ausschließlich die Website-Dateien aus.

Statische Web-App für Aufgaben, Projekte, Wochen- und Semesterplanung sowie Standard- und Pomodoro-Zeiterfassung.

Bei Aufgaben mit Unteraufgaben wird der Fortschritt automatisch aus dem Anteil erledigter Schritte berechnet. Projektüberschriften zeigen den Gesamtfortschritt als Durchschnitt aller nicht gelöschten Aufgaben des Projekts, unabhängig von Ansichtsfiltern. Jede Aufgabe zählt gleich viel; erledigte Aufgaben zählen zu 100 %. Ohne Unteraufgaben ist weiterhin eine manuelle Fortschrittsangabe möglich. Ein Fortschritt von 100 % erledigt die Aufgabe nicht automatisch.

Die Zeiterfassung verbindet Pomodoro-Fokusring und Aufgabenbereich: Unteraufgaben lassen sich bei laufendem Timer abhaken, Notizen sind direkt erreichbar. Bei genügend Platz stehen Timer und Aufgabe nebeneinander, sonst untereinander. Standardtimer und Pomodoro funktionieren auch ohne Aufgabe; Zeitprotokoll und gespeicherte Zeiten bleiben beim Moduswechsel erhalten.

Unter „Pomodoro einstellen“ lassen sich Fokuszeit, kurze und lange Pause sowie die Runden bis zur langen Pause festlegen. Diese Einstellungen gehören zum ausgewählten Aufgaben- oder freien Timer und werden mit der Trackerdatei synchronisiert. Zum Ändern muss die Sitzung beendet sein; erfasste Arbeitszeit bleibt erhalten.

In der Wochenansicht lassen sich Aufgaben am Punktgriff in eine andere Woche ziehen, mit Maus oder Touch. Am fokussierten Griff verschieben Pfeil nach oben/unten um eine Woche. Der Wochentag bleibt erhalten; geändert wird nur das Bearbeitungsdatum, nicht die Frist oder das Projekt. Das gilt auch beim Ablegen über einer anderen Projektspalte. Bei Serien wird nur der ausgewählte Termin verschoben; bereits angelegte Folgetermine und das ursprüngliche Folgeschema unbegrenzter Serien bleiben erhalten. Escape beziehungsweise Abbrechen der Berührung verwirft den laufenden Ziehvorgang.

## Supabase einrichten

Die Anmeldung erfolgt per E-Mail und Passwort. Neue Konten benötigen eine Einladung. Lokale Daten bleiben getrennt.

### 1. Supabase vorbereiten

- Im Supabase-Dashboard das gewünschte Projekt öffnen. Im SQL Editor den vollständigen Inhalt von `supabase/setup.sql` ausführen. Die Einrichtung ist wiederholbar; vorhandene Tracker werden nicht gelöscht. Die Rollen und Zeilenrichtlinien begrenzen die Daten auf Eigentümer und freigegebene Mitglieder.
- Mit genau einem bestehenden Administratorkonto zuerst [invites.sql](supabase/invites.sql) im SQL-Editor ausführen. Die Trigger betreffen alle neuen Konten im Projekt. Sie verbrauchen einen gültigen Code und legen den privaten Tracker in derselben Transaktion an.
- Erst nach Prüfung der Sperre unter Authentication → Sign In / Providers Email und Allow new users to sign up aktivieren, Confirm email sowie anonyme Anmeldungen ausschalten. E-Mail-Adressen sind unbestätigt. Projekte nur über persönlich geprüfte Konto-IDs freigeben.
- Unter Einstellungen → Supabase → Einladungscodes optional einen Namen oder eine Notiz (bis zu 120 Zeichen) eingeben, den Code erstellen, kopieren und vertraulich weitergeben. Die Notiz ist nur in der Admin-Übersicht sichtbar und wird beim Kopieren des Codes ausgelassen. Jeder Code funktioniert einmal für sieben Tage. Unter „Gültige Codes“ siehst du die ersten und letzten vier Zeichen und den Ablaufzeitpunkt in deiner Ortszeit. Wähle neben dem gewünschten Code „Widerrufen“. „Aktualisieren“ lädt die Liste neu. „Alle offenen Codes widerrufen“ sperrt sämtliche offenen Einladungen. Neue Nutzer wählen Konto erstellen und tragen E-Mail, Passwort und Code ein.
- Die Website braucht nur die Projekt-URL und den öffentlichen Publishable Key (`sb_publishable_…`). Secret Keys, Service-Role-Keys und Datenbankpasswörter gehören niemals in die Website.

### 2. App verwenden und Daten übernehmen

1. In der bisherigen Drive-Version den vollständig synchronisierten Stand als JSON herunterladen und die Datei unabhängig sichern. Nicht die Drive-Datei löschen.
2. Nur bei lokaler Vorschau oder eigener Installation unter **Einstellungen → Supabase → Projekt verbinden** einmal pro Browser die Projekt-URL und den Publishable Key speichern. Auf der oben verlinkten Website direkt mit E-Mail-Adresse und Passwort anmelden. Für einen neuen leeren Tracker „Leer starten“ wählen und den nächsten Schritt überspringen.
3. Unter Einstellungen → Dateien & Speicherung den gesicherten JSON-Tracker importieren. Anschließend unter Supabase „Aktuellen Stand privat übernehmen“ wählen und die Anzahl von Aufgaben und Projekten prüfen. Diese Übernahme erstellt einen neuen privaten Tracker; ein bereits vorhandener privater Tracker wird nicht überschrieben.
4. Auf weiteren Geräten mit demselben Konto anmelden und den vorhandenen privaten Tracker öffnen. Keinen weiteren Import ausführen. Vor dem endgültigen Wechsel Aufgaben, Fristen, Unteraufgaben, Projekte, Timer und unbekannte JSON-Felder anhand einer Testkopie prüfen.

### Gemeinsame Projekte

Eigentümer erstellen ein zunächst leeres gemeinsames Projekt. Teilnehmende melden sich einmal an und geben ihre Konto-ID aus den Supabase-Einstellungen an den Eigentümer. Dieser öffnet Projektzugriff verwalten und erteilt Bearbeitungszugriff. Alle Mitglieder können den gesamten Inhalt dieses gemeinsamen Trackers sehen und bearbeiten; der private Tracker ist getrennt und nicht freigebbar. Eigentümer können den Zugriff widerrufen. Bereits auf einem anderen Gerät gespeicherte Kopien können technisch nicht zurückgerufen werden.

### Speicherung und Sicherheit

Die Website verwendet einen fest versionierten Supabase-Browserclient mit Integritätsprüfung, der erst bei bewusster Anmeldung geladen wird. Die App speichert die Supabase-Sitzung im Browser. Passwörter und Zugangstokens gehören nicht zu den Trackerdaten oder JSON-Exporten. Auf gemeinsam genutzten Geräten getrennte Browserprofile verwenden. Lokale Dateien und Arbeitskopien bleiben nach der Abmeldung auf dem Gerät. Änderungen werden zunächst lokal gespeichert und bei geöffneter Website ungefähr alle drei Sekunden abgeglichen. Der Server akzeptiert Änderungen nur mit der aktuellen Revision; unabhängige Änderungen werden zusammengeführt und bei Widersprüchen entscheidet die Person selbst. Es handelt sich derzeit um periodischen Abgleich, nicht um Supabase-Realtime. Keine parallele Drive-Synchronisierung. Ist die App inklusive SDK und gültiger gespeicherter Anmeldung verfügbar, stellt sie auch bei nicht erreichbarer Daten-API den zuletzt geöffneten kontogebundenen Arbeitsstand wieder her. Nach Wiederverbindung synchronisiert sie ausstehende Änderungen. Eine entzogene Freigabe erlaubt keinen Upload; ausstehende lokale Änderungen bleiben zur JSON-Sicherung erhalten. Ein vollständiger Offline-Start ohne verfügbare App-Dateien/SDK oder gültige Anmeldung ist damit noch nicht garantiert.

### Testen und veröffentlichen

Die lokale Datenbankprüfung nutzt PGlite. Browser-Tests simulieren die Supabase-Anmeldung mit E-Mail, Passwort und synthetischen Konten. Die Anmeldung mit einem echten Konto muss separat geprüft werden. Die folgenden Tests setzen die lokale Testumgebung neben dem Ordner `website` voraus.

```powershell
$env:PLAYWRIGHT_PATH = "$HOME\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\node_modules\playwright"
$env:PLAYWRIGHT_BROWSERS_PATH = (Resolve-Path '../../Tests/.browsers').Path
node ../Tests/supabase-test.cjs
node ../Tests/supabase-test.cjs --hosted
node ../Tests/sync-merge.cjs
```

Der Pages-Workflow auf `main` veröffentlicht unter `/Tasktracker/supabase/` aus einem geprüften Commit von `supabase` ausschließlich `index.html`, `styles.css`, `app.js`, `storage.js`, `cloud.js`, `logo.svg` und `apple-touch-icon.png`. Für ein Update die geprüfte Commit-ID im zweiten Checkout von `.github/workflows/main.yml` auf `main` aktualisieren und die Bereitstellung beider URLs prüfen. Die Projekt-URL und der [öffentliche Publishable Key](https://supabase.com/docs/guides/getting-started/api-keys) stehen in `cloud.js`. SQL, Tests, private Dateien, Passwörter und Sicherungen gehören nicht ins Website-Artefakt.
