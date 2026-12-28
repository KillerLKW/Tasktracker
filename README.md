# tasktracker

Statische Web-App für Aufgaben, Projekte, Wochen- und Semesterplanung sowie Standard- und Pomodoro-Zeiterfassung.

Bei Aufgaben mit Unteraufgaben wird der Fortschritt automatisch aus dem Anteil erledigter Schritte berechnet. Projektüberschriften zeigen den Gesamtfortschritt als Durchschnitt aller nicht gelöschten Aufgaben des Projekts, unabhängig von Ansichtsfiltern. Jede Aufgabe zählt gleich viel; erledigte Aufgaben zählen zu 100 %. Ohne Unteraufgaben ist weiterhin eine manuelle Fortschrittsangabe möglich. Ein Fortschritt von 100 % erledigt die Aufgabe nicht automatisch.

Unter **Menü → Statistik** siehst du die aktiven Tage je Projekt und darunter die Aufgaben jedes Tages. Wähle einen Zeitraum oder ein Projekt aus. Ein Klick auf einen Balken filtert die Liste. Über den Aufgabentitel öffnest du die Details.

Unter **Statistik → Zeitraum → Semester** gelten die gleichen Kalenderwochen wie in der Wochenansicht. Die Auswertung reicht vom Montag der Startwoche bis zum Sonntag der letzten Semesterwoche. Pausen verlängern den Zeitraum. Arbeit während der Pausen zählt mit. Über **Semester einstellen** kannst du die gemeinsamen Semesterdaten beider Ansichten ändern.

Die Übersicht **Aktivität nach Projekt** zeigt je Tag die Zahl der bearbeiteten Aufgaben oder die erfassten Arbeitsminuten. Mehrere Timerabschnitte und abgehakte Unteraufgaben derselben Aufgabe zählen zusammen als eine bearbeitete Aufgabe pro Tag. Ein farbiges Feld öffnet die zugehörigen Details. Die Pfeile blättern zu früheren oder späteren Tagen mit Aktivität. Ein Punkt kennzeichnet im Aufgabenmodus einen freien Timer und im Minutenmodus eine Aktivität ohne erfasste Zeit.

Die Ansicht verwendet die vorhandenen Timerabschnitte und Abschlüsse. Sie teilt Arbeitszeit an der lokalen Tagesgrenze auf. Pausen, Termine und Zeitschätzungen zählen nicht. Beim Abhaken einer Unteraufgabe wird ab jetzt der lokale Kalendertag in `subtaskDoneOn` gespeichert. Beim erneuten Öffnen entfällt der jeweilige Abschluss, erfasste Arbeitszeit bleibt erhalten. Für einen neuen Serientermin beginnt die Checkliste ohne Abschlussdatum. Ältere Einträge ohne bekannten Tag findest du unter **Ohne Datum** im gesamten Zeitraum. Sie zählen dort zu den Summen und ergeben keinen aktiven Tag. Die Übersicht verwendet die aktuelle Projektzuordnung und blendet den Papierkorb aus.

Die Zeiterfassung verbindet Pomodoro-Fokusring und Aufgabenbereich: Unteraufgaben lassen sich bei laufendem Timer abhaken, Notizen sind direkt erreichbar. Bei genügend Platz stehen Timer und Aufgabe nebeneinander, sonst untereinander. Standardtimer und Pomodoro funktionieren auch ohne Aufgabe; Zeitprotokoll und gespeicherte Zeiten bleiben beim Moduswechsel erhalten.

Unter „Pomodoro einstellen“ lassen sich Fokuszeit, kurze und lange Pause sowie die Runden bis zur langen Pause festlegen. Diese Einstellungen gehören zum ausgewählten Aufgaben- oder freien Timer und werden mit der Trackerdatei synchronisiert. Zum Ändern muss die Sitzung beendet sein; erfasste Arbeitszeit bleibt erhalten.

In der Wochenansicht lassen sich Aufgaben am Punktgriff in eine andere Woche ziehen, mit Maus oder Touch. Am fokussierten Griff verschieben Pfeil nach oben/unten um eine Woche. Der Wochentag bleibt erhalten; geändert wird nur das Bearbeitungsdatum, nicht die Frist oder das Projekt. Das gilt auch beim Ablegen über einer anderen Projektspalte. Bei Serien wird nur der ausgewählte Termin verschoben; bereits angelegte Folgetermine und das ursprüngliche Folgeschema unbegrenzter Serien bleiben erhalten. Escape beziehungsweise Abbrechen der Berührung verwirft den laufenden Ziehvorgang.

**[Drive-Version](https://killerlkw.github.io/Tasktracker/)** · **[Supabase-Version](https://killerlkw.github.io/Tasktracker/supabase/)**

Beide Versionen synchronisieren unabhängig voneinander. Für Supabase mit einem eingerichteten Konto anmelden, „Privat · Mein Tracker“ auswählen und „Öffnen“ drücken. Bei einem vorhandenen Tracker ist kein erneuter Datenimport erforderlich.

## Google Drive verbinden

Unter **Einstellungen → Google Drive** eine JSON-Trackerdatei auswählen oder den aktuellen Bestand als neue Drive-Datei speichern. Auf allen Geräten dieselbe Datei verwenden. Änderungen werden lokal gesichert und bei aktiver Google-Verbindung automatisch in dieselbe Datei geschrieben. Der Pi und eine VPN-Verbindung werden dafür nicht benötigt.

Die öffentlichen Google-Projektangaben sind für diese Website hinterlegt. Unter **Einstellungen → Google Drive → Google-Anmeldung laden** und anschließend **Mit Google verbinden** anmelden. Im Google-Testmodus muss das verwendete Konto als Testnutzer freigegeben sein. Eine Anmeldung des Drive-Connectors im Chat ersetzt diese Website-Anmeldung nicht. Die vollständigen Schritte und die Einrichtung eines eigenen Google-Projekts stehen in **[DRIVE-EINRICHTUNG.md](DRIVE-EINRICHTUNG.md)**. Bestehende bewusst gespeicherte Projektangaben im Browser bleiben erhalten.

Die App verwendet nur `drive.file`: Zugriff auf selbst erstellte oder bewusst über Google Picker freigegebene Dateien. Die Anmeldung wird auf diesem Gerät bis zum ursprünglichen Ablauf des Google-Zugriffstokens gespeichert und beim erneuten Öffnen wiederverwendet. Zugangstokens gelangen nicht in Tracker-Exporte oder das Repository. „Auf diesem Gerät trennen“ entfernt die gespeicherte Anmeldung. Keine Client Secrets oder Dienstkontoschlüssel hinterlegen. Die offiziellen Google-Anmelde- und Picker-Skripte werden erst nach einer bewussten Einrichtung beziehungsweise für einen zuvor gewählten Drive-Tracker geladen. Für die lokale Nutzung werden sie nicht benötigt.

Beim Start wird die zuletzt ausgewählte Drive-Datei mit einer noch gültigen Anmeldung sofort automatisch abgeglichen. Danach prüfen geöffnete Geräte ungefähr alle drei Sekunden die Dateiversion. Hintergrund-Tabs können später aktualisieren. Google-Tokens laufen ab; dann **tasktracker oben links** oder **Google-Verbindung erneuern** wählen. Der letzte Arbeitsstand bleibt auch ohne Anmeldung nach dem Neuladen bearbeitbar und wird nach Wiederverbindung abgeglichen.

Unabhängige Änderungen werden anhand der zuletzt gemeinsam geladenen Version zusammengeführt. Bei widersprüchlichen Änderungen erscheint eine Auswahl. Jede Ersetzung einer vorhandenen Datei benötigt eine passende Dateiversion. Vor Schreibzugriffen prüft die App den Versionsschutz mit einer neuen temporären Testdatei und verschiebt diese anschließend in den Papierkorb. Bei fehlendem Schutz verweigert sie Schreibzugriffe. Der echte Google-Zugriff muss nach Einrichtung des Projekts noch geprüft werden; automatisierte Tests simulieren Google.

## Vorhandene Aufgaben übernehmen

1. Einen aktuellen JSON-Export des bisherigen Trackers sichern.
2. Auf der Website **Einstellungen → Dateien & Speicherung → Trackerdatei importieren** wählen. Alternativ die bereits in Drive liegende Datei direkt über Google Picker auswählen.
3. Bei lokal geöffnetem Bestand im Drive-Bereich **Aktuellen Tracker als neue Drive-Datei speichern** wählen.
4. Auf dem nächsten Gerät dieselbe Datei öffnen, keine weitere Kopie anlegen.

Unbekannte Felder alter Trackerdateien bleiben erhalten. Aufgaben, Projekte, Papierkorb, Zeitprotokolle und Semestereinstellungen werden als vollständige JSON-Datei weitergeführt. **Trackerdatei exportieren** bleibt als unabhängige Sicherung verfügbar. Browserdaten nicht löschen, solange Änderungen noch nicht übertragen wurden.

Ohne Drive-Verbindung bleiben Aufgaben und importierte Dateien lokal im jeweiligen Browser gespeichert. Desktop-Browser mit entsprechender Unterstützung können zusätzlich eine lokale Datei zum automatischen Speichern verbinden. Auf dem iPhone erfolgt der JSON-Export als normaler Download. Ein Download überschreibt keine importierte Datei. Die Option **Gerätespeicher dauerhaft anfordern** kann den Browser um dauerhafte Speicherung bitten; sie ersetzt keine Sicherung.

## Bisheriger Pi

Die bisherige Verbindung bleibt unter **Einstellungen → Synchronisierung → Bisherige Pi-Verbindung** für eine bewusste Übernahme verfügbar. Die GitHub-App kontaktiert keinen Pi allein aufgrund alter Verbindungseinträge; nur eine ausdrücklich ausgewählte Pi-Verbindung wird wiederhergestellt. Sobald eine Drive-Datei geöffnet ist, wird die Pi-Verbindung nicht mehr automatisch aufgenommen. Daten, Sicherungen und Dienste auf dem Pi werden durch die Drive-Einrichtung nicht gelöscht oder verändert.

## Website veröffentlichen

Kein Build-Schritt erforderlich. Die Anwendung besteht aus `index.html`, `styles.css`, `app.js`, `storage.js`, `drive.js` und den Logo-Dateien. Die lokale App funktioniert ohne die optionalen Google-Skripte.

`GitHub-Paket-erstellen.cmd` erzeugt ein neues Paket unter `GitHub-Veroeffentlichung`. Nur diesen Paketinhalt verwenden, niemals den gesamten ursprünglichen Projektordner hochladen. Das Paket umfasst zwölf Dateien: sieben Anwendungsdateien, README, Drive-Anleitung, `.gitignore`, `.nojekyll` und den Pages-Workflow. Private Trackerdateien, Backups, Pi-Schlüssel und Zertifikate sind ausgeschlossen.

Der Workflow auf `main` veröffentlicht die Drive-Version im Stammverzeichnis und die sieben freigegebenen Website-Dateien der Supabase-Version unter `supabase/`. Der zweite Checkout verweist auf einen geprüften Commit des Branches `supabase`. Für eine neue Supabase-Version die Commit-ID bei `Checkout tested Supabase release` in `.github/workflows/main.yml` und in der lokalen Vorlage `.github/workflows/pages.yml` aktualisieren. Beide Live-Adressen nach der Veröffentlichung prüfen.

GitHub: **Settings → Pages → Build and deployment → Source → GitHub Actions**. Jeder Push auf `main` startet die Veröffentlichung. Unter **Actions** den erfolgreichen Build und das Deployment prüfen. Aufgaben werden dadurch weder ins Repository noch auf die öffentliche Website hochgeladen.

## Referenzen

- [Google Drive einrichten](DRIVE-EINRICHTUNG.md)
- [Google-Anmeldung und Token-Laufzeit](https://developers.google.com/identity/oauth2/web/guides/use-token-model)
- [Google Picker](https://developers.google.com/workspace/drive/picker/guides/web-picker)
- [GitHub Pages mit Actions](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

Stand: 26.11.2026.
