# Notizbuch der Supabase-Version

| Bereich | Zuständigkeit |
| --- | --- |
| Oberfläche | `index.html`, `styles.css`, `app.js` mit `createNotebook()`, Route `#notizen`. Darstellung, Gesten, Export und Import sind Teil des ausgelieferten Skripts. |
| Daten | Version 1 mit Seiten, Papier, frei positionierten Objekten, optionaler Verknüpfung und Ordner. Eigene Notizen in IndexedDB `tasktracker-notebook-v1/docs`, nach Supabase-Projekt und Konto bzw. lokalem Arbeitsbereich getrennt. Bestehende Tracker und Kurztexte bleiben im bisherigen Speicher. |
| Textdokumente | `documentType: "text"` kennzeichnet ein fortlaufendes Textdokument mit einem Textobjekt im bisherigen formatkompatiblen Seitenmodell. `documentView` öffnet den Editor, `textPages` verteilt den formatierten Text beim PDF-Export auf A4-Seiten. Gemischte Inhalte bleiben auf der Zeichenfläche sichtbar. |
| Abgleich | `cloud.js` mit `trackerCloud.notebook` und `supabase/notes.sql` mit `tracker_notes` und `tracker_note_save`. Optimistische Revision je Notiz, lokale Versionsmarke je Registerkarte, private Konfliktkopien. Mitglieder lesen über die bestehende Zugriffsprüfung von `tracker_spaces`. Die Freigabe ist getrennt von der Aufgabenverknüpfung und wird nicht in die Exportdatei übernommen. |
| Notiz-Papierkorb | `changeNoteTrash` prüft Besitz, lokale Version und Kontext. `deletedAt` trennt den Papierkorb vom Archiv, die Freigabe endet beim Abgleich. Beim endgültigen Löschen wird im rein lokalen Modus der IndexedDB-Eintrag entfernt. Im Kontomodus bleibt zur Synchronisation ein leerer Datensatz mit `purged` und Revision ohne frühere Inhalte bestehen. Eine konkurrierende neuere Fassung wird nicht endgültig gelöscht. |
| PDF | Mozilla PDF.js 5.6.205 (Apache-2.0) ist mit Lizenz im HTML enthalten. Die unveränderten Module `pdfjs-dist/legacy/build/pdf.min.mjs` und `pdf.worker.min.mjs` sind jeweils gzip-komprimiert und Base64-kodiert in `pdfjs-lib` und `pdfjs-worker`. Erst ein PDF-Import entpackt sie lokal. Kein externer Dienst, kein Build vor dem Start. |
| Veröffentlichung | Der bestehende Pages-Workflow liefert die sieben freigegebenen Website-Dateien auf `/` und `/supabase/` aus. SQL, Prüfungen und Dokumentation sind nicht im Website-Artefakt. Der separate Drive-Stand bleibt unverändert. |

## Arbeitsbereich im Notizbuch

| Bereich | Zuständigkeit |
| --- | --- |
| Tabs und Vergleich | `openEditor`, `remember` und `showSide` halten Ansicht und Verlauf pro Tab bis zum Schließen im Arbeitsspeicher. Eine Seite ist aktiv, die zweite wird aus den validierten Objekten als SVG gerendert. `resetWorkspace` trennt Konten. |
| Live-Text | `liveEdit` wählt den Bearbeitungsmodus. `showRich` erzeugt DOM-Knoten aus einer eingeschränkten Formatmenge. `richSource` schreibt den Inhalt in das bisherige Textfeld zurück. `textLayout` bereitet Vorschau und PDF auf. |
| Zeichnen | `geometry` und `cutStroke` erzeugen gewöhnliche Striche. Lasso, Verlauf und Export nutzen dasselbe Modell. |
| PDF und Seiten | `overview` lädt sichtbare Miniaturen. `extractPDF` speichert optionale `pdfText`-Einträge mit Text, Position, Breite, Höhe und Winkel. `renderLayer` ermöglicht die Textauswahl. Markierungen sind normale Textmarkerstriche. |
| Verknüpfungen | Optionale `pageKey`, `taskLinks` und `refs` je Seite. Alte Seiten bekommen beim Umsortieren die vorher impliziten Schlüssel. Rückverweise entstehen beim Öffnen von `linksPanel`. Kopien und Importe übernehmen keine fremden Verknüpfungen. Speicherort und Cloud-Schema bleiben gleich. |

## Prüfungen

- `node tests/workspace.cjs 1366` prüft Live-Text, PDF-Suche, Hervorheben, Seitensortierung, Verknüpfungen, Tabs, Vergleich, Formen, Lineal, Teilradierer und Symbolzentrierung. Für WebKit mit Touch `node tests/workspace.cjs 834 wk`, entsprechend mit 390 oder 320. Die Tests verwenden Playwright und pdf-lib.

Aus dem Repository-Stamm mit Node und separat bereitgestellten Testabhängigkeiten ausführen. Die Browsertests verwenden Playwright mit Edge bzw. WebKit, der Exporttest zusätzlich pdf-lib und der Datenbanktest @electric-sql/pglite. Die Testdateien entstehen in einem temporären Verzeichnis.

- `node tests/notebook.cjs` prüft Eingabe, Export, erneuten Import und Wiederherstellung. Für WebKit zusätzlich `wk`, für Telefonbreite `wk phone` anhängen.
- `node tests/notebook-sync.cjs` prüft Aufgabenkontext, Freigabe, Kontowechsel, Offlinekonflikte, Stift und Gesten mit einer simulierten Cloud.
- `node tests/notebook-db.cjs` prüft die SQL-Einrichtung und drei Testidentitäten in einer flüchtigen Datenbank.

- `node tests/text-documents.cjs` prüft Textdokumente, Vorschau, Speichern, Export, Seitenumbrüche und den Wechsel zur Zeichenfläche. Auch mit `wk` und `wk phone` ausführbar.
- `node tests/note-trash.cjs` prüft Papierkorb, Abbruch, Wiederherstellung und endgültiges Löschen. Wie bei den übrigen Browsertests sind `wk` und `wk phone` möglich. `node tests/notebook-sync.cjs` prüft zusätzlich Freigabeentzug, Offline-Löschung und konkurrierende Versionen.

## Kontextmenüs, Gesten und Mehrfachauswahl

| Bereich | Zuständigkeit |
| --- | --- |
| Auslösen und Darstellung | `createContextActions()` in `app.js` verwaltet Ziele in einer WeakMap, delegiert Rechtsklick, Tastatur und langes Drücken (500 ms, 9 CSS-Pixel Toleranz) und öffnet einen Dialog. `styles.css` enthält die Regeln unter `.cx-*`. Das Sortieren in Heute läuft am separaten Griff. |
| Auswahl | `cx.task` bindet Zeilen, `cx.sync` gleicht die Leiste nach dem Rendern ab. Eine Auswahl lebt nur im Arbeitsspeicher. Aufgaben aus „Alle Tracker“ behalten ihre Herkunft über `taskScope`. Der Projektwechsel bleibt auf einen Tracker begrenzt. |
| Speichern | `changeSelectedTask`, `taskStorage.changeSelection` und `trackerFiles.changeSelection` in `storage.js` prüfen den erwarteten Zustand. Browseraufgaben werden in einer IndexedDB-Transaktion bearbeitet. Pro Dokument wird eine geprüfte Kopie an die vorhandene Entwurfs- oder Cloud-Speicherung gegeben. Keine gemeinsame Transaktion über mehrere Tracker. |
| Projekte und Notizen | Projektaktionen nutzen den Trackerwechsel mit den vorhandenen Speicherprüfungen. `createNotebook()` kapselt Karten-, Ordner-, Seiten- und Auswahlaktionen, Verlauf und die temporäre Objektkopie je Notizbereich. |

Aus dem Repository-Stamm mit Node und Playwright, Edge und WebKit ausführen. Die Tests verwenden synthetische Daten und frische Browserkontexte.

- `node tests/context-actions.cjs` prüft Rechtsklick, Tastatur, Touch-Toleranz, Aktionen, Mehrfachauswahl, Woche, Statistik und Notizbuch. Optional eine Breite 1366, 834, 390 oder 320 als Argument angeben.
- `node tests/context-actions.cjs --gestures` prüft Sortierung, Timer, Zeichenobjekte, Seiten und Symbolzentrierung.
- `node tests/context-data.cjs` prüft atomare Browseränderungen, Serien, Projekthierarchien, Umwandlung, mehrere Tracker mit gleichen Aufgaben-IDs und Versionskonflikte mit simulierten Cloud-Aufrufen.
