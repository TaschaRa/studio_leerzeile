# Implementierungsplan: Statistik für studio.leerzeile

Stand: 2026-12-04 · Status: **umgesetzt** (Teile 1–4). Abweichung: Der Banner steht am Handy (bis 600 px) oben im Seitenfluss statt unten, damit er nicht dauerhaft mehr als die Hälfte des Bildschirms verdeckt. Trichter geändert am 2026-12-04: vier Stufen, Anteil an allen Besuchen; „Produkt angesehen“ als eigene Kachel (Daten weiter aus `statistik_ueberblick`, SQL unverändert).

Dieser Plan beschreibt, wie der Demo-Shop Besuche, Produktansichten, Warenkorb und Demo-Bestellungen zählt – mit Einwilligung, ohne Personendaten, gespeichert höchstens 30 Tage in der eigenen Supabase-Datenbank, lesbar nur für den Admin. Grundlage ist die Vorschau der Tabelle `events` in `datenmodell.md`; sie wird mit diesem Plan endgültig festgelegt.

**Rahmen:** Der Shop läuft ohne Build auf GitHub Pages. supabase-js liegt lokal (`website/js/lib/supabase.js`). Die CSP erlaubt nur die eigene Seite und die eigene Supabase-Adresse.

---

## 1. Ziele

1. Wissen, **wie viele Besuche** der Shop hat (je Tag und in den letzten 30 Tagen).
2. Sehen, **welche Produkte angesehen, in den Warenkorb gelegt, wieder entfernt und bestellt** werden.
3. Wissen, **wie viele Besuche mit einer Demo-Bestellung enden**.
4. Erkennen, **wo Besucher abspringen** (Stufe im Trichter, Ausstiegsseite).
5. Dabei: nur mit Einwilligung, keine Personendaten, höchstens 30 Tage, lesen nur der Admin.

## 2. Kennzahlen

**Besuch** = eine Sitzungs-ID. Sie gilt für einen Browser-Tab, bis er geschlossen wird (ein zweiter Tab zählt als eigener Besuch – bewusst einfache Regel).

| Kennzahl | Berechnung |
|---|---|
| Besuche | Anzahl verschiedener `session_id` mit `page_view` |
| Warenkorb-Quote | Besuche mit `add_to_cart` ÷ Besuche |
| Bestellquote | Besuche mit `purchase` ÷ Besuche |
| Abbruch im Warenkorb | 1 − (Besuche mit `purchase` ÷ Besuche mit `view_cart`) |
| Trichter | vier Stufen: Besuche je Stufe `page_view` → `add_to_cart` → `view_cart` → `purchase`, Anteil jeweils an **allen Besuchen** |
| Besuche mit Produktansicht | Besuche mit `view_item`, eigene Kachel (Anteil an allen Besuchen) – **nicht im Trichter**, weil man auch auf Startseite und Kategorieseiten in den Warenkorb legen kann (sonst Anteile über 100 %) |
| Je Produkt | Ansichten, in den Warenkorb, entfernt, bestellt (Stück); Warenkorb-Quote je Produkt (in den Warenkorb ÷ Ansichten) |
| Absprung | Ausstiegsseite = letzte `page_view` eines Besuchs, gezählt je Pfad |

- Bestellungen = verschiedene `transaction_id`.
- Zeitraum: immer die letzten 30 Tage (mehr gibt es nicht).
- **Quoten werden immer angezeigt.** Bei weniger als 10 Besuchen steht daneben „zu wenige Daten“.

## 3. Messplan

**Allgemein:**
- Gesendet wird nur, wenn **alle** Bedingungen erfüllt sind:
  1. Einwilligung = „ja“ (Banner, Abschnitt 4).
  2. Die Seite läuft über `https://` **oder** `http://localhost` (Vorschau). **Nie von `file:///`** – dort enthielte der Pfad den Windows-Ordner (Benutzername).
  3. Im Browser ist kein Admin angemeldet (Abschnitt 6).
- Jedes Ereignis trägt eine zufällige `session_id` aus `sessionStorage`.
- `page` = nur der Pfad **ab `/website/`**, ohne Parameter und Anker (z. B. `/website/produkte/fuellfederhalter_signature.html`; auf GitHub Pages wird `/studio_leerzeile` davor abgeschnitten). Folge: Kategorieseiten (`kategorie.html?id=…`) sind untereinander nicht unterscheidbar.

| Ereignis | Wann | Felder |
|---|---|---|
| `page_view` | einmal beim Laden jeder Shop-Seite (nicht auf `admin.html`) | `page` |
| `view_item` | beim Laden einer Produktseite | `page`, `item_id` |
| `add_to_cart` | nur wenn das Hinzufügen geklappt hat (Startseite, Kategorieseite, Produktseite) | `item_id`, `item_variant`, `quantity`, `value_cents` |
| `remove_from_cart` | „Entfernen“ oder „−“ im Warenkorb | `item_id`, `item_variant`, `quantity` (entfernte Stückzahl), `value_cents` |
| `view_cart` | beim Laden von `warenkorb.html`, nur wenn er nicht leer ist | `page`, `value_cents` (Warenwert) |
| `purchase` | nach „Demo-Bestellung abschicken“ im Kassenschritt „Prüfen“ (seit 2026-12-04: Kasse in drei Schritten; vorher „Demo-Bestellung absenden“), genau einmal je Bestellung | **eine Zeile je Artikel**, gemeinsame `transaction_id` (zufällig, `demo-…`): `item_id`, `item_variant`, `quantity`, `value_cents` |

**`item_id` und `item_variant`:** `item_id` = Produkt-ID (z. B. `ST-SCH-001`), `item_variant` = SKU (z. B. `ST-SCH-001-AN`). So zerfallen die Zahlen je Produkt nicht nach Farben, die Farbe bleibt trotzdem sichtbar.
*Geprüft:* Der Warenkorb kennt die Produkt-ID. Jeder gespeicherte Artikel hat `produkt_id` als Pflichtfeld; `shop.js` (`gueltigerArtikel`) verwirft Einträge ohne gültige Produkt-ID und verlangt, dass die SKU mit der Produkt-ID beginnt. Damit haben `remove_from_cart`, `view_cart` und `purchase` (Kasse liest denselben Warenkorb) die Produkt-ID ohne Katalog.

**Nie gesendet:** Namen, E-Mail, IP (die speichert der Shop nicht; Supabase protokolliert sie technisch, siehe Abschnitt 7), Konto-ID, Eingaben aus Feldern, Parameter der Adresse, `document.referrer`.

**Tabelle `events` (endgültig; ersetzt die Vorschau in `datenmodell.md`):**

| Spalte | Datentyp | Regel |
|---|---|---|
| id | bigint | Primärschlüssel, fortlaufend |
| event | text | Pflicht; `page_view`, `view_item`, `add_to_cart`, `remove_from_cart`, `view_cart`, `purchase` |
| occurred_at | timestamptz | Pflicht; setzt die Datenbank (`now()`), nicht der Browser |
| session_id | uuid | Pflicht; zufällig, keine Kunden-ID |
| page | text | optional; beginnt mit `/website/`, ohne `?` und `#`, höchstens 200 Zeichen |
| item_id | text | optional; Produkt-ID |
| item_variant | text | optional; SKU, beginnt mit `item_id` |
| quantity | integer | optional; 1 bis 10 |
| value_cents | integer | optional; 0 bis 1.000.000 |
| transaction_id | text | optional; nur bei `purchase`, Form `demo-<uuid>` |

Änderungen gegenüber der Vorschau: `begin_checkout` → `view_cart`; neu `item_variant`; `item_name` entfällt (Name kommt aus `products`); `session_id` als `uuid`.

## 4. Einwilligung

- **Banner** auf allen Shop-Seiten außer `admin.html`: unten, blockiert den Inhalt nicht, Region mit Überschrift, mit Tastatur bedienbar, Tippflächen mindestens 44 px. **Keine Fassung in Einfacher Sprache.**
- **Text** nennt Zweck, Dauer, wer Zugriff hat, und verlinkt die Datenschutzerklärung, z. B.:
  > Dürfen wir anonym zählen, welche Seiten und Produkte im Demo-Shop angesehen und in den Warenkorb gelegt werden? So sehen wir, was gefällt. Ohne Namen, ohne E-Mail-Adresse. Gespeichert wird höchstens 30 Tage, nur wir sehen es. Mehr in der [Datenschutzerklärung](datenschutz.html).
- **Schaltflächen:** „Ablehnen“ und „Annehmen“ – gleichwertig, gleich gestaltet (beide umrandet in Terrakotta), gleiche Größe.
- **Entscheidung** nur im `localStorage` (`studio-leerzeile-statistik` = `ja` oder `nein`), **nie in der Datenbank**.
- **Vor der Entscheidung:** nichts gesendet, keine Sitzungs-ID.
- **Ändern:** Fußlink **„Datenschutz-Einstellungen“** auf allen Seiten öffnet den Banner wieder (Spalte „Rechtliches“; Produktseiten über das Erzeugungsskript). „Ablehnen“ löscht die Sitzungs-ID sofort und stoppt das Senden. Gespeicherte Ereignisse lassen sich keiner Person zuordnen und verschwinden nach 30 Tagen.
- **Sitzungs-ID:** `crypto.randomUUID()` in `sessionStorage` (`studio-leerzeile-sitzung`), erst nach „Annehmen“ angelegt.
- **Ohne JavaScript:** kein Banner, keine Messung; der Fußlink bleibt ohne Wirkung (wird nur mit JavaScript angezeigt).
- **Datenschutzerklärung** (Platzhalter) bekommt einen kurzen Abschnitt „Statistik“ mit denselben Angaben.

## 5. Datenfluss

1. **Browser:** `js/statistik.js` (neu) prüft Einwilligung, Adresse (`https:`/`localhost`) und Admin-Merker, baut das Ereignis und prüft jedes Feld (feste Ereignisnamen, Pfad ab `/website/`, Zahlenbereiche). Alles andere fällt weg.
2. **Senden:** `studioDatenbank.ereignis(…)` in `datenbank.js` (lokales supabase-js, Publishable Key): `insert` ohne Rückgabe, 6 s Wartezeit. Fehler werden still ignoriert – der Shop funktioniert immer weiter, kein erneuter Versuch.
3. **Supabase, Tabelle `events`:** Zeilenregeln und Prüfregeln (Abschnitt 3); `occurred_at` setzt die Datenbank.
4. **Löschen:**
   - **Zeitauftrag:** täglich (`pg_cron`, im SQL Editor eingerichtet) werden Zeilen älter als 30 Tage gelöscht.
   - **Admin:** darf zusätzlich löschen (Recht `delete` + Zeilenregel mit `is_admin()`), z. B. Testdaten aus der Vorschau – im Tab „Statistik“ über „Alle Statistikdaten löschen“ (Rückfrage in zwei Schritten, Erfolg erst nach Nachzählen = 0).
   - Die Auswertungen zählen zusätzlich nur die letzten 30 Tage.
5. **Auswertung:** Ansichten in der Datenbank (`security_invoker = true`, damit die Zeilenrechte gelten): Tageszahlen, Trichter, je Produkt, Ausstiegsseiten. Auf `admin.html` ein **Tab „Statistik“** neben „Produkte“ und „Kundenkonten“; Tabellen nur mit `textContent`, ohne Diagramm-Bibliothek.
6. **CSP:** Jede Seite, die sendet, braucht `connect-src` mit der Supabase-Adresse und lädt die drei Supabase-Skripte. Neu: Warenkorb, Kasse, FAQ, Über uns, Bildnachweis, Impressum, Datenschutz.
7. **Regel „Kasse: kein Netzwerk“** wird gelockert zu: **„nur Statistik-Ereignisse mit Einwilligung, nie Eingaben“** (CLAUDE.md, Abschnitte „Kasse“ und „Gestaltung/CSP“).

## 6. Rollen

| Rolle | `events` | Durchsetzung |
|---|---|---|
| Besucher (`anon`) | nur anlegen, mit Einwilligung | Einwilligung im Browser; Datenbank: Recht `insert` nur auf die erlaubten Spalten, Zeilenregel prüft die Werte |
| Kunde (`authenticated`) | nur anlegen, mit Einwilligung | wie Besucher |
| Admin | lesen und löschen, **sendet nichts** | Browser: `admin.html` setzt nach bestätigter Rolle einen Merker (`localStorage`, `studio-leerzeile-admin` = `ja`), Abmelden löscht ihn; Datenbank: Zeilenregel zum Anlegen verlangt `not is_admin()`; Recht `delete` + Zeilenregel `is_admin()`; Lesen nur `is_admin()` |
| Zeitauftrag | löschen > 30 Tage | `pg_cron` im SQL Editor |
| Niemand | ändern | kein Recht `update` |

**Aufgaben:**
- **Betreiberin:** SQL im SQL Editor ausführen, `pg_cron` einschalten, mit Testkonten im Browser testen, Banner- und Datenschutztext freigeben.
- **Claude:** `datenmodell.md` → SQL → Code → CLAUDE.md, Tests in der Vorschau.

## 7. Risiken und Grenzen

- Mit dem Publishable Key kann jeder Ereignisse einfügen, auch gefälschte. Prüfregeln begrenzen das, verhindern es nicht. Für einen Demo-Shop vertretbar; wird in CLAUDE.md als bekannte Grenze festgehalten.
- Supabase protokolliert technisch IP-Adressen der Anfragen; der Shop speichert sie nicht.
- Mehrere Tabs = mehrere Besuche.
- Ereignisse aus der Vorschau (`localhost`) landen in derselben Tabelle wie die der Live-Seite; Testdaten kann der Admin löschen.
- Seiten ohne supabase-js laden es zusätzlich (danach im Zwischenspeicher).

## 8. Umsetzung in Schritten

1. **`datenmodell.md`:** `events` endgültig (Abschnitt 3), Rechte-Tabelle (anlegen mit Einwilligung, Admin lesen und löschen); Doku-Seite neu erzeugen.
2. **`supabase/statistik.sql`** (neu, mehrfach ausführbar, löscht keine Tabellen): Tabelle, Prüfregeln, Rechte, Zeilenregeln, Ansichten, Zeitauftrag.
3. **`js/statistik.js`** + Banner (CSS) + Fußlink „Datenschutz-Einstellungen“ in allen Seiten, Produktseiten neu erzeugen; Abschnitt „Statistik“ in `datenschutz.html`.
4. **Ereignisse** in `shop.js` (Startseite, Kategorie, Produkt, Warenkorb, Kasse) und `datenbank.js` (`ereignis`).
5. **CSP und Skripte** auf den zusätzlichen Seiten.
6. **Tab „Statistik“** auf `admin.html` (Reiter Produkte · Kundenkonten · Statistik), Admin-Merker setzen/löschen.
7. **CLAUDE.md:** Regeln für Statistik und Einwilligung, gelockerte Kassen-Regel, neue Dateien.

## 9. Tests

1. **Ohne Entscheidung / „Ablehnen“:** keine Anfrage an `events` (Netzwerk), keine Sitzungs-ID.
2. **„Annehmen“:** jedes Ereignis genau einmal mit den richtigen Feldern – auch bei Zurück-Taste und Neuladen; „Demo-Bestellung abschicken“ (Kassenschritt „Prüfen“) erzeugt genau eine `transaction_id`; „Weiter zur Prüfung“ und „Zurück“ senden nichts, ein zweiter Klick auf „Abschicken“ sendet nichts mehr.
3. **Keine Personendaten:** gesendete Daten enthalten nur erlaubte Schlüssel; kein `@`, kein Name, keine Konto-ID; `page` ohne `?`, beginnt mit `/website/`.
4. **`file:///`:** nichts gesendet. **`localhost` und `https://`:** gesendet.
5. **Admin angemeldet:** Browser sendet nichts; ein Einfügen von Hand mit dem Admin-Konto lehnt die Datenbank ab.
6. **Besucher/Kunde:** Lesen von `events` → 0 Zeilen; Ändern und Löschen abgelehnt; falscher Ereignisname, Pfad außerhalb `/website/`, `quantity` 11 abgelehnt.
7. **Admin löschen:** „Alle Statistikdaten löschen“ → Rückfrage → „Abbrechen“ löscht nichts; „Ja, endgültig löschen“ → Nachzählen ergibt 0 → erst dann „Gelöscht“. Liefert das Nachzählen mehr als 0 (z. B. Zeilenregel greift nicht), erscheint eine Fehlermeldung. Als Kunde wird Löschen abgelehnt.
8. **30 Tage:** Testzeile mit altem Datum (von Hand im SQL Editor) ist nach dem Zeitauftrag weg.
9. **Kennzahlen:** festes Testszenario (z. B. 3 Besuche, 2 mit Warenkorb, 1 Bestellung) ergibt genau die erwarteten Quoten, den Trichter und die Zahlen je Produkt; bei unter 10 Besuchen steht „zu wenige Daten“ neben den Quoten.
10. **Banner:** 320 px ohne seitliches Scrollen, Tastatur, Screenreader (Region, Überschrift, Link zur Datenschutzerklärung), beide Schaltflächen gleich gestaltet; Shop funktioniert unverändert, wenn Supabase nicht antwortet.

## 10. Entscheidungen (geklärt am 2026-12-04)

1. Warenkorb und Kasse dürfen senden: Regel gelockert auf „nur Statistik-Ereignisse mit Einwilligung, nie Eingaben“.
2. `item_id` = Produkt-ID, `item_variant` = SKU (Warenkorb kennt die Produkt-ID – geprüft).
3. Auswertung als Tab „Statistik“ auf `admin.html`.
4. Plan liegt als `implementierungsplan.md` im Projektordner.
5. Admin darf löschen; Zeitauftrag bleibt zusätzlich.
6. Schaltflächen „Ablehnen“ / „Annehmen“, Fußlink „Datenschutz-Einstellungen“, Banner nennt Zweck, Dauer, „nur wir sehen es“ und verlinkt die Datenschutzerklärung; keine Einfache Sprache.
7. Senden von `https://` und `localhost`, nicht von `file:///`.
8. Quoten immer anzeigen, bei unter 10 Besuchen mit „zu wenige Daten“.

9. Der Tab „Statistik“ bekommt die Schaltfläche **„Alle Statistikdaten löschen“** mit Rückfrage in zwei Schritten („Ja, endgültig löschen“ / „Abbrechen“). „Gelöscht“ erscheint erst, wenn die Tabelle nachgezählt wirklich leer ist – nicht nur, weil kein Fehler kam.

10. **Kasse in drei Schritten (2026-12-04):** „Angaben“ → „Prüfen“ → „Fertig“ auf derselben Seite. `purchase` wird erst bei „Demo-Bestellung abschicken“ im Schritt „Prüfen“ gesendet – unverändert eine Zeile je Artikel mit denselben Feldern; eine Sperre verhindert doppeltes Zählen. Die Kasse liest bei Angemeldeten das eigene Profil (nur lesen), sendet aber nie Eingaben.

**Reihenfolge der Umsetzung** (mit Halt nach jedem Teil): 1. `datenmodell.md` · 2. `supabase/statistik.sql` (nur zeigen, Betreiberin führt es selbst aus; vorher Prüfung wie ein Angreifer) · 3. Banner, Fußlink, `statistik.js`, Ereignisse, CSP · 4. Tab „Statistik“ und CLAUDE.md.
