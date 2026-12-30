# tasktracker mit Supabase

**[Tasktracker öffnen](https://killerlkw.github.io/Tasktracker/)** · [Drive-Version öffnen](https://killerlkw.github.io/Tasktracker/drive/)

`main` enthält die Supabase-Version. Die [Drive-Version](https://github.com/KillerLKW/Tasktracker/tree/drive) liegt im Branch `drive`. Beide Versionen speichern ihre Daten getrennt. Es gibt keinen automatischen Datenabgleich.

Nach der Anmeldung öffnet sich dein privater Tracker automatisch. Beim nächsten Start im selben Browser bleibt die Sitzung erhalten und der zuletzt geöffnete private Tracker oder das gemeinsame Projekt wird wieder geladen. Mit **Abmelden** beendest du die Sitzung auf diesem Gerät. Das Projekt ist auf dieser Website bereits hinterlegt. Bei einem vorhandenen Tracker ist kein erneuter Datenimport erforderlich.

Für einen lokalen Test im Ordner dieses Branches mit Node.js `node preview.cjs` starten. Danach [die lokale Vorschau](http://127.0.0.1:43127/) öffnen. Strg+C beendet die Vorschau. Der Server lauscht nur auf diesem Computer und liefert ausschließlich die Website-Dateien aus.

Statische Web-App für Aufgaben, Projekte, Wochen- und Semesterplanung sowie Standard- und Pomodoro-Zeiterfassung.

Bei Aufgaben mit Unteraufgaben wird der Fortschritt automatisch aus dem Anteil erledigter Schritte berechnet. Projektüberschriften zeigen den Gesamtfortschritt als Durchschnitt aller nicht gelöschten Aufgaben des Projekts, unabhängig von Ansichtsfiltern. Jede Aufgabe zählt gleich viel; erledigte Aufgaben zählen zu 100 %. Ohne Unteraufgaben ist weiterhin eine manuelle Fortschrittsangabe möglich. Ein Fortschritt von 100 % erledigt die Aufgabe nicht automatisch.

Unter **Menü → Statistik** siehst du die aktiven Tage je Projekt und darunter die Aufgaben jedes Tages. Wähle einen Zeitraum oder ein Projekt aus. Ein Klick auf einen Balken filtert die Liste. Über den Aufgabentitel öffnest du die Details.

Unter **Statistik → Zeitraum → Semester** gelten die gleichen Kalenderwochen wie in der Wochenansicht. Die Auswertung reicht vom Montag der Startwoche bis zum Sonntag der letzten Semesterwoche. Pausen verlängern den Zeitraum. Arbeit während der Pausen zählt mit. Über **Semester einstellen** kannst du die gemeinsamen Semesterdaten beider Ansichten ändern. Bei **Alle Tracker** gilt der Semesterzeitraum des geöffneten Trackers für die gesamte Auswahl.

Die Übersicht **Aktivität nach Projekt** zeigt je Tag die Zahl der bearbeiteten Aufgaben oder die erfassten Arbeitsminuten. Mehrere Timerabschnitte und abgehakte Unteraufgaben derselben Aufgabe zählen zusammen als eine bearbeitete Aufgabe pro Tag. Ein farbiges Feld öffnet die zugehörigen Details. Die Pfeile blättern zu früheren oder späteren Tagen mit Aktivität. Ein Punkt kennzeichnet im Aufgabenmodus einen freien Timer und im Minutenmodus eine Aktivität ohne erfasste Zeit.

Die Ansicht verwendet die vorhandenen Timerabschnitte und Abschlüsse. Sie teilt Arbeitszeit an der lokalen Tagesgrenze auf. Pausen, Termine und Zeitschätzungen zählen nicht. Beim Abhaken einer Unteraufgabe wird ab jetzt der lokale Kalendertag in `subtaskDoneOn` gespeichert. Beim erneuten Öffnen entfällt der jeweilige Abschluss, erfasste Arbeitszeit bleibt erhalten. Für einen neuen Serientermin beginnt die Checkliste ohne Abschlussdatum. Ältere Einträge ohne bekannten Tag findest du unter **Ohne Datum** im gesamten Zeitraum. Sie zählen dort zu den Summen und ergeben keinen aktiven Tag. Die Übersicht verwendet die aktuelle Projektzuordnung und blendet den Papierkorb aus. In geteilten Projekten sind die Beiträge aller Mitglieder enthalten.

Die Zeiterfassung verbindet Pomodoro-Fokusring und Aufgabenbereich: Unteraufgaben lassen sich bei laufendem Timer abhaken, Notizen sind direkt erreichbar. Bei genügend Platz stehen Timer und Aufgabe nebeneinander, sonst untereinander. Standardtimer und Pomodoro funktionieren auch ohne Aufgabe; Zeitprotokoll und gespeicherte Zeiten bleiben beim Moduswechsel erhalten.

Unter „Pomodoro einstellen“ lassen sich Fokuszeit, kurze und lange Pause sowie die Runden bis zur langen Pause festlegen. Diese Einstellungen gehören zum ausgewählten Aufgaben- oder freien Timer und werden mit der Trackerdatei synchronisiert. Zum Ändern muss die Sitzung beendet sein; erfasste Arbeitszeit bleibt erhalten.

In der Wochenansicht lassen sich Aufgaben am Punktgriff in eine andere Woche ziehen, mit Maus oder Touch. Am fokussierten Griff verschieben Pfeil nach oben/unten um eine Woche. Der Wochentag bleibt erhalten; geändert wird nur das Bearbeitungsdatum, nicht die Frist oder das Projekt. Das gilt auch beim Ablegen über einer anderen Projektspalte. Bei Serien wird nur der ausgewählte Termin verschoben; bereits angelegte Folgetermine und das ursprüngliche Folgeschema unbegrenzter Serien bleiben erhalten. Escape beziehungsweise Abbrechen der Berührung verwirft den laufenden Ziehvorgang.

## Supabase einrichten

Über den normalen Link unter Einstellungen → Konto erstellen mit E-Mail-Adresse und Passwort registrieren. Jedes Konto erhält einen privaten Tracker. Gemeinsame Projekte müssen separat freigegeben werden.

### 1. Supabase vorbereiten

- Im Supabase-Dashboard das gewünschte Projekt öffnen. Im SQL Editor den vollständigen Inhalt von `supabase/setup.sql` ausführen. Die Einrichtung ist wiederholbar; vorhandene Tracker werden nicht gelöscht. Die Rollen und Zeilenrichtlinien begrenzen die Daten auf Eigentümer und freigegebene Mitglieder.
- [open-signup.sql](supabase/open-signup.sql) im SQL-Editor ausführen. Das Skript ersetzt die bisherige Einladungspflicht und legt für jedes neue Konto einen privaten Tracker an. Die Änderung gilt für das gesamte Supabase-Projekt.
- Unter Authentication die E-Mail-Anmeldung und **Allow new users to sign up** aktivieren. Anonyme Anmeldung deaktiviert lassen. Bei aktiver E-Mail-Bestätigung muss der Link aus dem Postfach geöffnet werden.
- Die Website braucht nur die Projekt-URL und den öffentlichen Publishable Key (`sb_publishable_…`). Secret Keys, Service-Role-Keys und Datenbankpasswörter gehören niemals in die Website.

### 2. App verwenden und Daten übernehmen

1. In der bisherigen Drive-Version den vollständig synchronisierten Stand als JSON herunterladen und die Datei unabhängig sichern. Nicht die Drive-Datei löschen.
2. Nur bei lokaler Vorschau oder eigener Installation unter **Einstellungen → Supabase → Projekt verbinden** einmal pro Browser die Projekt-URL und den Publishable Key speichern. Auf der oben verlinkten Website direkt mit E-Mail-Adresse und Passwort anmelden. Für einen neuen leeren Tracker „Leer starten“ wählen und den nächsten Schritt überspringen.
3. Unter Einstellungen → Dateien & Speicherung den gesicherten JSON-Tracker importieren. Anschließend unter Supabase „Aktuellen Stand privat übernehmen“ wählen und die Anzahl von Aufgaben und Projekten prüfen. Diese Übernahme erstellt einen neuen privaten Tracker; ein bereits vorhandener privater Tracker wird nicht überschrieben.
4. Auf weiteren Geräten mit demselben Konto anmelden und den vorhandenen privaten Tracker öffnen. Keinen weiteren Import ausführen. Vor dem endgültigen Wechsel Aufgaben, Fristen, Unteraufgaben, Projekte, Timer und unbekannte JSON-Felder anhand einer Testkopie prüfen.

### Gemeinsame Projekte

1. Nach `setup.sql` einmal [people.sql](supabase/people.sql) im Supabase SQL Editor ausführen. Beim erneuten Ausführen von setup.sql anschließend auch people.sql wiederholen. Die bisherige direkte Freigabe wird durch Einladungen ersetzt. Bestehende Mitglieder behalten ihren Zugriff.
2. Unter **Einstellungen → Mein Nutzername und meine Konto-ID** einen eindeutigen Namen speichern. Der Name ist für angemeldete Projekteigentümer suchbar. Leeres Speichern blendet ihn aus. Ohne Suchprofil ist eine Einladung per genauer Konto-ID möglich.
3. Unter **Tracker auswählen** den gewünschten Tracker wählen und **Personen einladen und Zugriff verwalten** öffnen. Eingeladene können unter **Einladungen** annehmen oder ablehnen.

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

GitHub Pages veröffentlicht die Supabase-Version aus `main` unter `/Tasktracker/` und `/Tasktracker/supabase/`. Für die Drive-Version unter `/Tasktracker/drive/` den geprüften Commit aus `drive` in `.github/workflows/main.yml` bei `Checkout tested Drive release` eintragen. Nach jedem Deployment alle drei Adressen prüfen. Die Projekt-URL und der [öffentliche Publishable Key](https://supabase.com/docs/guides/getting-started/api-keys) stehen in `cloud.js`. SQL, Tests, private Dateien, Passwörter und Sicherungen gehören nicht ins Website-Artefakt.

### Alle Tracker oder Einzelansicht

Sobald mindestens zwei Supabase-Tracker verfügbar sind, zeigt der Umschalter oben „Alle Tracker“ oder einen einzelnen Namen. Die Gesamtansicht gilt für Heute, Aufgabenübersicht, Woche, Zeit, Statistik und Papierkorb. Ein Tracker- oder Projektname in der Seitenleiste grenzt die Auswahl wieder ein. Die Ansicht wird in diesem Browser pro Konto gespeichert. Aufgaben werden nach Herkunft und Projekt gruppiert. Du kannst direkt in der Übersicht bearbeiten. Bei einer neuen Aufgabe wählst du den Zieltracker. Änderungen in weiteren Trackern benötigen eine Verbindung und die passende Cloud-Version. Bei einer Warnung über fehlende Tracker die Ansicht aktualisieren. Lokale Dateien, lokale Aufgaben, Exporte und Tracker-Einstellungen bleiben getrennt.

### Tracker und Projekte in der Seitenleiste

Der Pfeil vor einem Tracker oder einem Projekt mit Unterprojekten klappt den jeweiligen Zweig ein oder aus. Die Auswahl wird für dieses Konto in diesem Browser gespeichert. Der Name öffnet den Tracker oder filtert die Aufgaben auf das Projekt. Für den Wechsel gelten dieselben Prüfungen auf ausstehende Änderungen wie beim Öffnen in den Einstellungen. Die Liste zeigt die aktive Arbeitskopie und die Projekte der zugänglichen Supabase-Tracker. Über **Liste aktualisieren** werden Änderungen anderer Geräte geladen.

### Bestehendes Projekt in den Einstellungen teilen

Nach [people.sql](supabase/people.sql) einmal [project-sharing.sql](supabase/project-sharing.sql) im SQL-Editor ausführen. Ist das schon erfolgt, ist für die neue Navigation keine weitere Installation nötig. Unter **Einstellungen → Konto & Projekte** den eigenen Tracker auswählen und **Personen einladen und Zugriff verwalten** aufklappen. Unter **Was möchtest du teilen?** das Projekt auswählen, nach dem Nutzernamen suchen und die Einladung bestätigen. Die Option „Gesamter Tracker“ bei gemeinsamen Trackern umfasst sämtliche darin enthaltenen Projekte. Private Tracker können nur projektweise freigegeben werden. Eingehende Anfragen stehen unter **Einladungen**.

Erst die erste Einladung legt einen separaten synchronisierten Bereich an. Der Eigentümer arbeitet im ursprünglichen Tracker weiter. Mitglieder öffnen den freigegebenen Bereich über **Tracker auswählen**. Freigegeben sind die Aufgaben des gewählten Projekts inklusive ihrer Notizen, Checklisten, Anhänge und Zeitdaten. Andere Projekte, Unterprojekte, bestehende Papierkorbeinträge und persönliche Einstellungen bleiben getrennt. Wird eine Aufgabe in das Projekt verschoben, wird sie sichtbar. Beim Verschieben aus dem Projekt verschwindet sie aus der gemeinsamen Ansicht. Bereits übertragene Kopien bleiben auf anderen Geräten erhalten.

In den Einstellungen können Eigentümer Einladungen zurücknehmen und Zugriffe entziehen. Ein verknüpftes Projekt kann im Quelltracker nicht gelöscht werden. Bei parallelen Bearbeitungen gilt die Versionsprüfung des Cloud-Trackers.


## Notizbuch

Mit **Notizen → Textdokument** öffnest du den Live-Editor. Markiere Text für Überschriften, Schriftgröße, Farbe, Hervorhebungen, Ausrichtung, Fett, Kursiv, Unterstreichen und Durchstreichen. **Markdown** zeigt den Quelltext. **Live** kehrt zum formatierten Schreiben zurück. Bei älteren Dokumenten und Textimporten startest du im Quelltext. Tabellen und Formeln bearbeitest du in Markdown und prüfst das Ergebnis über **Vorschau**. Formatierungen wie Farbe und Ausrichtung stehen im Quelltext als eingeschränkte HTML-Tags. Andere Markdown-Programme können sie unterschiedlich darstellen. Unter **Export** findest du den eingegebenen Text als `.txt` oder `.md`, die formatierte Fassung als PDF mit automatischen Seitenumbrüchen und die bearbeitbare TaskTracker-Datei `.ttnote`. Importierte `.txt`- und `.md`-Dateien öffnen sich standardmäßig als Textdokument. **Neue Notiz** öffnet weiterhin ein Blatt für Handschrift und frei platzierte Inhalte.

Unter **Menü → Notizen** kannst du ein Blatt anlegen oder eine Markdown-Datei, ein PDF oder eine `.ttnote` importieren. Aus einer Aufgabe oder dem Timer öffnet **Notizbuch öffnen** die zugehörigen Notizen. Der bisherige kurze Aufgabentext bleibt separat gespeichert. Bei geteilten Projekten bleibt dieser Kurztext Teil der geteilten Aufgabe.

- Wähle DIN A4 für einzelne Seiten, eine nach unten wachsende Seite oder eine freie Fläche. Papier gibt es blanko, kariert, liniert oder gepunktet.
- Wähle **T** und tippe auf das Blatt. Das Textfeld unten zeigt Markdown, das Blatt die Vorschau. Überschriften, Fett, Kursiv, Listen, einfache Tabellen und häufige mathematische Ausdrücke wie `$B=\frac{\mu_0 I}{2\pi r}$` werden unterstützt. Die Vorschau enthält eine Teilmenge von LaTeX.
- Der Stift zeichnet mit Druckwerten, sofern das Gerät sie liefert. Finger verschieben die Ansicht, zwei Finger zoomen. Mit dem Fingersymbol lässt sich auch das Zeichnen per Finger einschalten. Das Lasso wählt per Antippen oder Umkreisen aus. Ziehe die Auswahl, um sie zu verschieben. Der Radierer entfernt ganze Striche.
- **Autoform** erkennt Linien, Dreiecke, Rechtecke und Ellipsen, wenn du am Ende des Strichs etwa eine halbe Sekunde hältst. Alternativ eine Form auswählen und aufziehen. **Lineal** rastet alle 15° ein und zeigt Winkel und Länge in Dokumentpixeln. **Teilradierer** trennt Striche an der berührten Stelle.
- Mit **+** in der Tableiste öffnest du weitere Dokumente. Über das geteilte Rechteck zeigst du ein zweites Dokument zum Nachschlagen an. Die Doppelpfeile wechseln das bearbeitete Dokument. Auf schmalen Bildschirmen stehen die Ansichten untereinander. Beim Verlassen des Editors schließen sich die Tabs.
- Das Raster unten zeigt Vorschaubilder für A4 und PDF. Wähle eine Seite oder verschiebe sie mit den Pfeilen. Über das Seiten-Plus fügst du eine leere Seite ein.
- Bei neu importierten PDFs mit Text öffnet die Lupe die Textsuche. Wähle einen Treffer oder ziehe eine Textauswahl auf der Seite und drücke **Markieren**. Schließe die Suche zum Zeichnen. Der Hintergrund bleibt ein Bild. Frühere Importe und Scans ohne Text besitzen keine Textebene. Importiere bei Bedarf das Original separat. Es gibt keine Texterkennung für Bilder. Die Originaldatei bleibt unverändert. Formularfelder und externe Links werden nicht übernommen. Der PDF-Export gibt das Seitenbild und Anmerkungen aus, die Suchdaten bleiben in der Notiz.
- Über das Kettensymbol verknüpfst du die aktuelle Seite mit einer Aufgabe oder einer Seite in einer eigenen Notiz. Im Notizbuch der Aufgabe öffnet die Karte die verknüpfte Seite. Auf der Zielseite findest du Rückverweise über dasselbe Symbol. Die Verknüpfungen erteilen keine Leserechte. Freigegebene Notizen können Verknüpfungs-IDs enthalten. Die Einstellungen am Titel gelten weiterhin für die ganze Notiz.
- Über den Notiztitel lassen sich Ordner, Projekt oder Aufgabe und die Sichtbarkeit ändern. Eine neue Notiz ist privat. Bei einem aktiven Supabase-Tracker kannst du sie für einen zugänglichen gemeinsamen Bereich freigeben. Mitglieder können sie lesen, exportieren und privat kopieren. Beim Archivieren endet die Freigabe nach erfolgreichem Abgleich. Fremde Kopien bleiben bestehen.
- **Export** bietet Markdown für Text und eingefügte Bilder, PDF für die fertige Ansicht, SVG und Excalidraw für andere Programme sowie `.ttnote` für die vollständige Weiterbearbeitung im Tracker. Excalidraw übernimmt Text als Markdown-Quelltext und die einzelnen Striche. Für den Import als neue Notiz werden Freigaben und fremde Verknüpfungen verworfen.
- Über das Papierkorb-Symbol an einer eigenen Notiz oder **Notizeinstellungen → Löschen** verschiebst du sie nach **Notizen → Papierkorb**. Dort kannst du sie ansehen, wiederherstellen oder nach Bestätigung endgültig löschen. Der Papierkorb wird nie automatisch geleert. Beim Verschieben endet die Freigabe mit dem nächsten erfolgreichen Abgleich. Wiederhergestellte Notizen sind privat. Kopien anderer bleiben erhalten.
- Die Notizen sind getrennt von den Tracker-JSON-Dateien. Sichere wichtige Notizen zusätzlich als `.ttnote`. Die Größe einer einzelnen Notiz in der Cloud ist auf 32 MiB im JSON-Format begrenzt. Teile sehr große PDF-Skripte vor dem Import auf.

Bei einer eigenen Supabase-Installation nach dem Tracker-Setup einmal [supabase/notes.sql](supabase/notes.sql) im SQL-Editor ausführen. Speicherwege und Prüfungen stehen in [ARCHITEKTUR.md](ARCHITEKTUR.md).

## Kontextmenüs und Mehrfachauswahl

Mit der rechten Maustaste, der Menütaste oder Umschalt + F10 öffnest du die Aktionen zum aktuellen Element. Auf dem Touchscreen halte es etwa eine halbe Sekunde gedrückt. Die drei Punkte bieten einen weiteren Zugang. Ein normaler Klick öffnet wie bisher die Aufgabe. Zum Sortieren in „Heute“ den Punktgriff ziehen oder am Titel Alt + ↑/↓ drücken. Die Pfeiltasten funktionieren auch direkt am Griff.

- Halte die Plus-Schaltfläche gedrückt, um eine Aufgabe, Vorlesung, ein Tutorium, ein Blatt, ein Textdokument oder einen freien Timer zu starten. Auf einer Wochenzelle sind Projekt und Woche schon vorgegeben. Wähle den Tag für die Bearbeitung.
- Wähle bei einer Aufgabe „Mehrere auswählen“. Tippe weitere Aufgaben an und verwende die untere Leiste für morgen, Erledigen oder weitere Aktionen. Dort kannst du auch Termine, Fristen, Projekt, Status und Papierkorb für die Auswahl ändern. Escape oder das Kreuz beendet die Auswahl. Die Auswahl ist vorübergehend und gilt in der aktuellen Ansicht. Auch ausgeblendete ausgewählte Aufgaben zählen mit.
- Die Bearbeitungsplanung lässt die Frist unverändert. Eine heute fällige Aufgabe bleibt deshalb auch nach dem Umplanen unter „Heute“ sichtbar. Änderungen an Serienterminen betreffen die gewählten Vorkommen. „Duplizieren“ erstellt eine neue Einzelaufgabe mit eigener Checkliste, ohne Zeiten, Notizen und Wiederholungsplan.
- Mehrere Tracker werden einzeln gespeichert. Bei einem Fehler bleiben nicht gespeicherte Aufgaben ausgewählt. Für Projektwechsel wähle Aufgaben aus einem einzigen Tracker. In geteilten Projekten können Mitglieder die zugeordneten Aufgaben sehen. Projektverknüpfungen und Freigaben lassen sich nur mit den vorhandenen Rechten verwalten. Unterprojekte setzen einen Tracker mit Projektstruktur voraus.
- In den Aufgabenlisten und im Editor haben auch Unteraufgaben eigene Menüs. Beim Umwandeln in eine Aufgabe bleibt die Arbeitszeit an der bisherigen Aufgabe. Für die Umwandlung Änderungen im Editor zuerst speichern.
- Weitere Aktionen findest du an Projekt- und Trackernamen, beim Mini-Timer und in der Zeiterfassung, an den Statistikfeldern und im Papierkorb. Eingabefelder behalten das Systemmenü.
- Im Notizbuch gibt es Menüs an Notizkarten und Ordnern. Auf A4-Blättern öffnest du Seitenaktionen über die drei Punkte neben dem Seiten-Plus. Über das Lasso und die drei Punkte in der Werkzeugleiste kannst du Inhalte kopieren, duplizieren, skalieren und entfernen. Die Zwischenablage für Zeichenobjekte ist nur im geöffneten Tab und im selben Notizbereich verfügbar. Eigene Freigaben und fremde Leserechte bleiben getrennt.
