# Datenmodell studio.leerzeile

Stand: 02.12.2026, ergänzt 14.12.2026 (Mini-CMS, Tag 56) · Demo-Shop der KI-Manager-Weiterbildung: **alle Produkte, Preise, Personen und Adressen sind erfunden.**
Grundlage: das vereinbarte Datenmodell und `daten/import/produkte.json` (gleiche Artikelnummern). Diese Datei ist der Bauplan für die Datenbank; Änderungen am Datenmodell kommen **zuerst hierher**.

**Konventionen**
- Tabellen und Spalten klein, Wörter mit Unterstrich (`product_variants`, `price_cents`).
- Geld immer in **Cent als `integer`**, Bruttopreise inkl. 19 % MwSt. (59,90 € → `5990`). Nie Kommazahlen für Geld.
- Zeitpunkte als `timestamptz` (mit Zeitzone), Standard „jetzt“ (`now()`).
- Postleitzahlen als `text` (führende Null bleibt erhalten), Regel: genau fünf Ziffern (`^[0-9]{5}$`).
- **Keine Passwörter** in diesen Tabellen: Anmeldung und Passwörter verwaltet der Login-Dienst. `profiles` hängt nur über die Login-ID daran.
- Pflicht = `not null`. „eindeutig“ = `unique`.

## 1. Tabellen

### categories – Kategorien
| Spalte | Datentyp | Regel | Beispielwert |
|---|---|---|---|
| id | text | Primärschlüssel; Kürzel in Großbuchstaben | SCH |
| name | text | Pflicht | Schreiben |
| slug | text | Pflicht, eindeutig; klein, Bindestriche | schreiben |
| description | text | optional | Füllfederhalter, Kugelschreiber, Rollerball und Stifte-Etuis |
| image_path | text | Pflicht; Pfad unter `website/` | bilder/kategorie_schreiben.webp |
| image_alt | text | Pflicht; Alternativtext | Füllfederhalter mit goldfarbener Feder auf hellem Papier |

### products – Produkte
| Spalte | Datentyp | Regel | Beispielwert |
|---|---|---|---|
| id | text | Primärschlüssel; Artikelnummer `ST-<Kategorie>-<Nr.>` | ST-SCH-001 |
| category_id | text | Pflicht; Fremdschlüssel → `categories.id` (Löschen verhindert) | SCH |
| slug | text | Pflicht, eindeutig | fuellfederhalter-signature |
| name | text | Pflicht | Füllfederhalter „Signature“ |
| description_short | text | optional; Kurztext | Ein Füllfederhalter für Ideen, persönliche Notizen und besondere Schreibmomente. |
| description | text | optional; Langtext | Manche Gedanken verdienen mehr als eine schnelle Notiz. … |
| description_simple | text | optional; Kurztext in Einfacher Sprache (heute `description_einfach`) | Ein Füller zum Schreiben mit Tinte. Für Notizen, Briefe und neue Ideen. |
| material | text | optional | Metall, lackiert |
| specification | text | optional | Federstärke M |
| price_cents | integer | Pflicht, ≥ 0; Bruttopreis in Cent | 5990 |
| image_path | text | Pflicht | bilder/fuellfederhalter_signature.webp |
| image_alt | text | Pflicht | Füllfederhalter „Signature“ in Elfenbein mit goldfarbener Feder |
| details | jsonb | Pflicht; Standard `{}` (leer); technische Angaben | `{"technische_angaben":[{"name":"Gehäuse","value":"Metall, lackiert"},{"name":"Schreibspitze","value":"Federstärke M"}]}` |
| featured | boolean | Pflicht; Standard falsch; Bestseller auf der Startseite | true |
| active | boolean | Pflicht; Standard wahr; falsch = nicht mehr im Shop (statt löschen) | true |
| created_at | timestamptz | Pflicht; Standard jetzt | 2026-11-25 12:00:00+01 |

### product_variants – Farbvarianten
| Spalte | Datentyp | Regel | Beispielwert |
|---|---|---|---|
| sku | text | Primärschlüssel; Artikelnummer + Farbkürzel | ST-SCH-001-IV |
| product_id | text | Pflicht; Fremdschlüssel → `products.id` (Löschen verhindert) | ST-SCH-001 |
| color | text | Pflicht; je Produkt eindeutig (`unique (product_id, color)`) | Elfenbein |
| color_hex | text | Pflicht; Format `#RRGGBB` (`^#[0-9A-Fa-f]{6}$`) | #F0E9DF |
| stock | integer | Pflicht, ≥ 0; Demo-Bestand | 18 |
| active | boolean | Pflicht; Standard wahr | true |

Die Variante hat **keinen eigenen Preis**: In `produkte.json` ist der Preis jeder Variante gleich dem Produktpreis (bei allen 36 geprüft).

Die Variante hat **kein Bildfeld in der Datenbank** (Entscheidung 10.12.2026): Das Bild der Farbe (`variants[].image`, `variants[].image_alt` in `produkte.json`) gehört wie Farbe und Bestand ins erzeugte HTML der Produktseite; die Website liest `product_variants` nicht. Deshalb ist für die Variantenbilder kein SQL nötig. Soll die Datenbank später die Bilder führen, kämen hier die Spalten `image_path` und `image_alt` dazu (wie bei `products`).

### profiles – Kundenkonten (Profil zum Login)
| Spalte | Datentyp | Regel | Beispielwert |
|---|---|---|---|
| id | uuid | Primärschlüssel; = Login-ID, 1:1 zum Konto beim Login-Dienst | 00000000-0000-4000-8000-000000000001 |
| first_name | text | optional | Mia |
| last_name | text | optional | Beispiel |
| street | text | optional; Straße und Hausnummer | Musterweg 12 |
| city | text | optional | Musterstadt |
| postal_code | text | optional; wenn gesetzt, genau fünf Ziffern (`^[0-9]{5}$`) | 12345 |
| role | text | Pflicht; `kunde` oder `admin`, Standard `kunde`; `admin` wird nur im SQL Editor vergeben | kunde |
| created_at | timestamptz | Pflicht; Standard jetzt | 2026-11-20 09:15:00+01 |

Bewusst **nicht** gespeichert: Geburtsdatum, Telefon, Passwort. Die E-Mail-Adresse liegt beim Login-Dienst, nicht in `profiles`.

`city` und `postal_code` sind **optional**, damit das Anlegen des Profils beim Registrieren nie scheitert (siehe Abschnitt 7). Pflicht sind Ort und PLZ erst in der Bestellung (`orders.ship_city`, `orders.ship_postal_code`).

Die Kundin pflegt `street`, `postal_code` und `city` selbst unter „Mein Konto“ (Liefer- und Rechnungsadresse): alle drei oder keine. Die Website begrenzt Straße und Ort auf 100 Zeichen; in der Datenbank gibt es dafür keine Regel (nur die PLZ-Regel oben).

### orders – Bestellungen
| Spalte | Datentyp | Regel | Beispielwert |
|---|---|---|---|
| id | bigint | Primärschlüssel; fortlaufend, beginnt bei 1001 | 1001 |
| customer_id | uuid | Pflicht; Fremdschlüssel → `profiles.id` (Löschen verhindert) | 00000000-0000-4000-8000-000000000001 |
| status | text | Pflicht; `eingegangen`, `versendet` oder `storniert`; Standard `eingegangen` | versendet |
| shipping_cents | integer | Pflicht, ≥ 0; 490 oder 0 (ab 5000 Cent Warenwert) | 490 |
| total_cents | integer | Pflicht, ≥ 0; Warenwert + Versand | 4270 |
| vat_cents | integer | Pflicht, ≥ 0; enthaltene MwSt. = round(total × 19 / 119) | 682 |
| ship_first_name | text | optional; Kopie zum Kaufzeitpunkt | Mia |
| ship_last_name | text | optional; Kopie zum Kaufzeitpunkt | Beispiel |
| ship_street | text | optional; Kopie zum Kaufzeitpunkt | Musterweg 12 |
| ship_city | text | Pflicht; Kopie zum Kaufzeitpunkt | Musterstadt |
| ship_postal_code | text | Pflicht; genau fünf Ziffern (`^[0-9]{5}$`); Kopie zum Kaufzeitpunkt | 12345 |
| created_at | timestamptz | Pflicht; Standard jetzt | 2026-11-28 10:05:00+01 |

### order_items – Bestellpositionen
| Spalte | Datentyp | Regel | Beispielwert |
|---|---|---|---|
| id | bigint | Primärschlüssel; fortlaufend | 1 |
| order_id | bigint | Pflicht; Fremdschlüssel → `orders.id` (wird mitgelöscht) | 1001 |
| sku | text | Pflicht; Fremdschlüssel → `product_variants.sku` (Löschen verhindert) | ST-NP-001-IV |
| quantity | integer | Pflicht; 1 bis 10 | 2 |
| unit_price_cents | integer | Pflicht, ≥ 0; Stückpreis zum Kaufzeitpunkt | 1890 |

Zusätzlich eindeutig: `order_id` + `sku` (eine Variante steht je Bestellung nur einmal da, mit Menge).

### events – Nutzungsereignisse (Statistik)
Festgelegt am 2026-12-04, Einzelheiten in `implementierungsplan.md`. Eine Zeile = ein Ereignis aus dem Browser, nur mit Einwilligung.

| Spalte | Datentyp | Regel | Beispielwert |
|---|---|---|---|
| id | bigint | Primärschlüssel; fortlaufend | 1 |
| event | text | Pflicht; einer von sechs festen Namen: `page_view`, `view_item`, `add_to_cart`, `remove_from_cart`, `view_cart`, `purchase` | add_to_cart |
| occurred_at | timestamptz | Pflicht; setzt die Datenbank (Standard jetzt), nie der Browser | 2026-12-04 16:21:07+01 |
| session_id | uuid | Pflicht; zufällige Sitzungskennung aus dem Browser-Tab, keine Kunden-ID | 3f6c2a1e-8b4d-4c9e-9a7f-2d1b5e8c4a90 |
| page | text | optional; nur der Pfad ab `/website/`, ohne `?` und `#`, höchstens 200 Zeichen | /website/produkte/fuellfederhalter_signature.html |
| item_id | text | optional; Produkt-ID (Form wie `products.id`) | ST-SCH-001 |
| item_variant | text | optional; SKU, beginnt mit `item_id` + `-` | ST-SCH-001-AN |
| quantity | integer | optional; 1 bis 10 | 1 |
| value_cents | integer | optional; 0 bis 1.000.000 | 5990 |
| transaction_id | text | optional; nur bei `purchase`, Form `demo-<uuid>` | demo-9c1e…  |

- **Felder je Ereignis** (alle anderen Felder bleiben leer):
  `page_view` – `page`;
  `view_item` – `page`, `item_id`;
  `add_to_cart` und `remove_from_cart` – `item_id`, `item_variant`, `quantity` (bei `remove_from_cart` die entfernte Stückzahl), `value_cents`;
  `view_cart` – `page`, `value_cents` (Warenwert);
  `purchase` – eine Zeile je Artikel mit `item_id`, `item_variant`, `quantity`, `value_cents` und derselben `transaction_id` für alle Zeilen einer Bestellung.
- **Bewusst ohne Fremdschlüssel und ohne Kunden-ID:** Ereignisse sollen keiner Person zugeordnet werden können. `item_id` zeigt nicht per Fremdschlüssel auf `products`, damit ein Ereignis nie am Produkt hängt (Produkte werden ohnehin nie gelöscht).
- **Nie gespeichert:** Namen, E-Mail, IP-Adresse, Konto-ID, Eingaben aus Feldern, Parameter der Adresse, Herkunftsseite (`referrer`), Produktname (kommt aus `products`).
- **Einwilligung** liegt nur im Browser (`localStorage`), nie in der Datenbank. Ohne Einwilligung kommt keine Zeile an.
- Ereignisse werden **nach 30 Tagen gelöscht** (täglicher Zeitauftrag); der Admin kann zusätzlich alle löschen.
- **Ab Montag** kommt eine Spalte für die A/B-Variante hinzu (Name und Werte dann hier eintragen).

### chat_protokoll – Protokoll des Chatbots
Festgelegt am 2026-12-09 (Tag 53, KI-Produktberater), erweitert am 2026-12-10 (Tag 54: Cache-Tokens, Art, Aktion, Admin-Dashboard) und am 2026-12-11 (Tag 55: nach 30 Tagen ohne Bezug zu einem Gespräch). Eine Zeile = eine Anfrage an die Edge Function `chat`, die Claude fragt oder fragen wollte (Chat-Frage oder Antwortvorschlag; Kontaktanfragen stehen in `kontaktanfragen`). Schreibt nur die Funktion (mit ihrem eingebauten Dienstschlüssel). Der Admin liest über die Website **nur die Zahlen-Spalten** (nicht `frage` und `antwort`); die Texte sind nur im Supabase-Dashboard lesbar.

| Spalte | Datentyp | Regel | Beispielwert |
|---|---|---|---|
| id | bigint | Primärschlüssel; fortlaufend | 1 |
| erstellt_am | timestamptz | Pflicht; setzt die Datenbank (Standard jetzt) | 2026-12-09 15:02:11+01 |
| gespraech_id | uuid | Pflicht; zufällige Kennung eines Chat-Fensters (neu bei jedem Laden der Seite), keine Kunden-ID; nach 30 Tagen durch eine neue Zufallskennung ersetzt | 7b1d0c2e-4f6a-4b8e-9c3d-1a2b3c4d5e6f |
| frage_nr | smallint | Pflicht; Nummer der Frage im Gespräch, 1 bis 50 | 1 |
| modell | text | optional; `claude-haiku-5-5` oder `claude-sonnet-5-5`; leer, wenn kein Modell gefragt wurde | claude-haiku-5-5 |
| anweisung_version | text | Pflicht; Version der Systemanweisung aus `chatbot_regeln.md`, Form `regeln-v<Zahl>` | regeln-v1 |
| tokens_ein | integer | Pflicht; ≥ 0, Standard 0 | 3120 |
| tokens_aus | integer | Pflicht; ≥ 0, Standard 0 | 85 |
| tokens_cache_schreiben | integer | Pflicht; ≥ 0, Standard 0; Eingabe-Tokens, die in den Cache geschrieben wurden (`cache_creation_input_tokens`); nicht in `tokens_ein` enthalten | 1450 |
| tokens_cache_lesen | integer | Pflicht; ≥ 0, Standard 0; Eingabe-Tokens aus dem Cache (`cache_read_input_tokens`); nicht in `tokens_ein` enthalten | 1450 |
| kosten_usd | numeric(10,6) | Pflicht; ≥ 0; rechnet die Funktion (Tokens × Preis je 1 Mio., Preise an einer Stelle in `index.ts`: Haiku 5.5 Eingabe 0,10, Cache schreiben 0,125, Cache lesen 0,01, Ausgabe 0,50 $; Sonnet 5.5 2 / 2,50 / 0,10 / 10 $; Stand Anthropic-Preisliste 10.12.2026) | 0.000355 |
| art | text | Pflicht; `chat` (Frage im Chatfenster) oder `vorschlag` (Antwortvorschlag auf der Admin-Seite); Standard `chat` | chat |
| aktion | text | optional; was die Antwort dem Fenster vorschlägt: `keine` oder `kontaktformular`; leer, wenn es keine Antwort gab oder bei `vorschlag` | keine |
| status | text | Pflicht; `ok`, `rueckfall` (Antwort von Haiku nach Fehler bei Sonnet oder ohne lesbare Einstellung), `fehler` oder `abgewiesen` (nicht an Claude gesendet) | ok |
| fehlercode | text | optional; kurzer Code aus Kleinbuchstaben und `_` (z. B. `personendaten`, `stundengrenze`, `minutengrenze`, `zeitueberschreitung`, `produkte`) | personendaten |
| antwortzeit_ms | integer | optional; 0 bis 120.000 | 1840 |
| seite | text | optional; Pfad ab `/website/` wie bei `events.page`; wird nach 30 Tagen geleert | /website/produkte/rollerball_flow.html |
| geraet | text | optional; `handy` oder `desktop`; wird nach 30 Tagen geleert | desktop |
| frage | text | optional; letzte Frage, E-Mail, Telefon und IBAN ersetzt durch `[E-Mail]`, `[Telefon]`, `[IBAN]`; höchstens 500 Zeichen; wird nach 30 Tagen geleert | Welche Farben hat das Journal? |
| antwort | text | optional; Antwort, ebenso ersetzt; höchstens 1.500 Zeichen; wird nach 30 Tagen geleert | Das Journal „Daily Moments“ gibt es in Elfenbein … |
| anonymisiert_am | timestamptz | optional; wann der Zeitauftrag die Zeile vom Gespräch gelöst hat (seit 2026-12-11); leer = noch nicht | 2027-01-10 03:27:00+01 |

- **Bewusst ohne Fremdschlüssel, ohne Kunden-ID und ohne IP-Adresse:** Eine Zeile gehört zu keiner Person.
- **Stundengrenze:** Höchstens 100 Antworten (`status` `ok` oder `rueckfall`, Chat und Vorschläge zusammen) pro Stunde insgesamt, gezählt in dieser Tabelle. Ist sie erreicht, fragt die Funktion Claude nicht und protokolliert `abgewiesen` mit `stundengrenze`.
- **Minutengrenze (seit 2026-12-10):** Höchstens 10 Fragen je Minute und `gespraech_id` (gezählt: alle Zeilen dieses Gesprächs der letzten 60 Sekunden außer denen mit `minutengrenze`). Darüber Status 429, Protokoll `abgewiesen` mit `minutengrenze`. Die Kennung wählt der Browser; wer sie wechselt, umgeht die Minutengrenze – dagegen hilft die Stundengrenze.
- **Produktdaten:** Die Funktion liest bei jeder Frage die aktiven Produkte mit dem Publishable Key (Zeilenregeln wie bei Besuchern). Gelingt das nicht, antwortet sie ohne Produktdaten und protokolliert `rueckfall` mit `produkte`.
- **Auswertung (Admin-Dashboard):** vier Ansichten mit `security_invoker` (`chatbot_ueberblick`, `chatbot_tage`, `chatbot_seiten_geraete`, `chatbot_modelle_versionen`), Zeiten in Europe/Berlin. Sie nutzen nur die Zahlen-Spalten.
- **30 Tage (seit 2026-12-11):** Ein täglicher Zeitauftrag löst Zeilen, die älter als 30 Tage sind, vom Gespräch: `frage`, `antwort`, `seite` und `geraet` werden geleert, `gespraech_id` bekommt je Gespräch eine neue Zufallskennung (Pflichtfeld, die Zeilen eines alten Gesprächs bleiben für „Kosten je Gespräch“ zusammen), `anonymisiert_am` wird gesetzt. Danach führt nichts mehr zu einem Chatfenster oder zu einer Kontaktanfrage (dort steht die alte Kennung). Die Zahlen bleiben für die Kostenübersicht.

### chatbot_einstellungen – Einstellung des Chatbots
Festgelegt am 2026-12-09. Genau eine Zeile: Welches Modell beantwortet die Fragen? Der Admin wählt es auf `admin.html` (Reiter „Chatbot“), die Funktion liest es bei jeder Anfrage.

| Spalte | Datentyp | Regel | Beispielwert |
|---|---|---|---|
| id | smallint | Primärschlüssel; immer 1 (nur eine Zeile) | 1 |
| modell | text | Pflicht; `haiku` oder `sonnet`; Standard `haiku` | haiku |
| geaendert_am | timestamptz | Pflicht; setzt die Datenbank bei jeder Änderung | 2026-12-09 15:00:00+01 |

- **Unbekannter oder nicht lesbarer Wert:** Die Funktion nimmt Haiku.

### kontaktanfragen – Kontaktformular im Chatfenster
Festgelegt am 2026-12-10 (Tag 54). Eine Zeile = eine Anfrage aus dem Kontaktformular des Chatfensters. Das Formular erscheint, wenn der Chatbot es vorschlägt (jemand möchte einen Menschen, ist unzufrieden, hat eine Reklamation, oder der Bot weiß nicht weiter). Schreibt nur die Edge Function `chat` (Art `kontakt`); lesen und den Status ändern darf nur der Admin.

| Spalte | Datentyp | Regel | Beispielwert |
|---|---|---|---|
| id | bigint | Primärschlüssel; fortlaufend | 1 |
| erstellt_am | timestamptz | Pflicht; setzt die Datenbank (Standard jetzt) | 2026-12-10 16:40:00+01 |
| gespraech_id | uuid | Pflicht; Kennung des Chat-Fensters wie in `chat_protokoll` (für die Grenze je Gespräch), keine Kunden-ID | 7b1d0c2e-4f6a-4b8e-9c3d-1a2b3c4d5e6f |
| seite | text | optional; Pfad ab `/website/` wie bei `events.page` | /website/produkte/rollerball_flow.html |
| name | text | Pflicht; 2 bis 100 Zeichen | Max Mustermann |
| email | text | Pflicht; Form `…@….…`, höchstens 200 Zeichen | max.mustermann@example.com |
| anliegen | text | Pflicht; 1 bis 1.000 Zeichen | Meine Demo-Bestellung … |
| status | text | Pflicht; `neu` oder `erledigt`; Standard `neu` | neu |
| erledigt_am | timestamptz | optional; setzt die Datenbank, wenn der Status auf `erledigt` wechselt (zurück auf `neu`: leer) | 2026-12-11 09:00:00+01 |

- **Bewusst ohne Fremdschlüssel und ohne Kunden-ID:** Die Anfrage hängt an keinem Konto; Name und E-Mail stehen nur hier.
- **Grenzen (prüft die Funktion):** höchstens 3 Anfragen je `gespraech_id` und Stunde, höchstens 30 pro Stunde insgesamt. Claude wird beim Speichern nicht gefragt.
- **Löschen:** Ein täglicher Zeitauftrag löscht erledigte Anfragen, deren `erledigt_am` älter als 30 Tage ist. Offene Anfragen bleiben, bis der Admin sie erledigt.
- **Antwortvorschlag (Admin):** Für einen Vorschlag schickt die Funktion nur `anliegen` an Claude, E-Mail, Telefon und IBAN darin ersetzt; Name und E-Mail-Adresse gehen nicht mit. Gesendet wird nichts.

### faq_eintraege – Fragen und Antworten (Mini-CMS)
Festgelegt am 2026-12-14 (Tag 56). Eine Zeile = ein Eintrag der Seite „Fragen und Antworten“. Pflegt nur der Admin im Reiter „Inhalte“; die Seite `faq.html` zeigt die veröffentlichten Einträge (ohne Datenbank bleibt der Text im HTML).

| Spalte | Datentyp | Regel | Beispielwert |
|---|---|---|---|
| id | bigint | Primärschlüssel; fortlaufend | 1 |
| position | smallint | Pflicht; 1 bis 999, kleinere zuerst; Standard 100 | 10 |
| frage | text | Pflicht; 5 bis 200 Zeichen | Was kostet der Versand? |
| antwort | text | Pflicht; 1 bis 1.000 Zeichen | Der Versand kostet 4,90 €. … |
| frage_einfach | text | optional; Einfache Sprache, 5 bis 200 Zeichen | Was kostet der Versand? |
| antwort_einfach | text | optional; Einfache Sprache, 1 bis 1.000 Zeichen | Der Versand kostet 4,90 €. … |
| status | text | Pflicht; `entwurf` oder `veroeffentlicht`; Standard `entwurf` | veroeffentlicht |
| erstellt_am | timestamptz | Pflicht; setzt die Datenbank | 2026-12-14 10:00:00+01 |
| geaendert_am | timestamptz | Pflicht; setzt die Datenbank bei jeder Änderung | 2026-12-14 10:05:00+01 |
| veroeffentlicht_am | timestamptz | optional; setzt die Datenbank beim Veröffentlichen, leer im Entwurf | 2026-12-14 10:05:00+01 |

- **Versand, Lieferzeit, Rückgabe, Steuer:** Diese Angaben müssen im ganzen Shop gleich sein (der Warenkorb rechnet fest mit 4,90 € und „ab 50 € versandkostenfrei“). Die Admin-Seite zeigt bei solchen Einträgen einen Warnhinweis; die Datenbank prüft den Inhalt nicht.
- **Startdaten:** die 9 Einträge aus `faq.html` (wortgleich, mit Einfacher Sprache), nur wenn die Tabelle leer ist.

### aktionsbanner – Hinweis mit Zeitraum auf der Startseite (Mini-CMS)
Festgelegt am 2026-12-14 (Tag 56). Eine Zeile = ein Hinweis, der nur in seinem Zeitraum über dem Startbereich der Startseite erscheint. Gleichzeitig wird höchstens einer gezeigt (der mit dem spätesten Start). Nur wahre Aussagen, keine Rabatte (der Shop hat keine).

| Spalte | Datentyp | Regel | Beispielwert |
|---|---|---|---|
| id | bigint | Primärschlüssel; fortlaufend | 1 |
| text | text | Pflicht; 5 bis 160 Zeichen | Neu im Sortiment: Notizbuch A5 „Gedankenraum“ in Salbeigrün. |
| text_einfach | text | optional; Einfache Sprache, 5 bis 160 Zeichen | Neu: ein grünes Notizbuch. |
| link_ziel | text | optional; nur Seiten des Shops: `<name>.html`, `produkte/<name>.html` oder `kategorie.html?id=SCH|NP|OA|SG` | produkte/notizbuch_a5_gedankenraum.html |
| link_text | text | optional; 2 bis 40 Zeichen; Pflicht, wenn `link_ziel` gesetzt ist (beide oder keines) | Zum Notizbuch |
| start_am | timestamptz | Pflicht; Beginn | 2026-12-15 00:00:00+01 |
| ende_am | timestamptz | Pflicht; nach `start_am` | 2026-12-31 23:59:00+01 |
| status | text | Pflicht; `entwurf` oder `veroeffentlicht`; Standard `entwurf` | veroeffentlicht |
| erstellt_am | timestamptz | Pflicht; setzt die Datenbank | 2026-12-14 10:00:00+01 |
| geaendert_am | timestamptz | Pflicht; setzt die Datenbank bei jeder Änderung | 2026-12-14 10:05:00+01 |
| veroeffentlicht_am | timestamptz | optional; setzt die Datenbank beim Veröffentlichen | 2026-12-14 10:05:00+01 |

- Sichtbar für Besucher nur, wenn `status = 'veroeffentlicht'` **und** jetzt zwischen `start_am` und `ende_am` liegt (Regel in der Datenbank). Keine Startdaten.

### cms_protokoll – Änderungsprotokoll des Mini-CMS
Festgelegt am 2026-12-14 (Tag 56). Eine Zeile = eine Änderung an `faq_eintraege` oder `aktionsbanner`. Schreibt nur ein Trigger der Datenbank; der Admin liest es im Reiter „Inhalte“ („Verlauf“).

| Spalte | Datentyp | Regel | Beispielwert |
|---|---|---|---|
| id | bigint | Primärschlüssel; fortlaufend | 1 |
| inhaltsart | text | Pflicht; `faq` oder `banner` | faq |
| eintrag_id | bigint | Pflicht; `id` des Eintrags (ohne Fremdschlüssel, damit das Protokoll gelöschte Einträge überdauert) | 2 |
| aktion | text | Pflicht; `anlegen`, `aendern`, `veroeffentlichen`, `zurueckziehen` oder `loeschen` | veroeffentlichen |
| alte_fassung | jsonb | optional; die ganze Zeile **vor** der Änderung (leer bei `anlegen`) | {"frage": "…", "status": "entwurf", …} |
| geaendert_von | uuid | optional; Konto-ID der Person (`auth.uid()`), leer bei Änderungen im SQL Editor | 9f1c…-…-… |
| geaendert_am | timestamptz | Pflicht; setzt die Datenbank | 2026-12-14 10:05:00+01 |

- **Personenbezug:** `geaendert_von` ist die Konto-ID des Admins (steht in der Datenschutzerklärung). Keine Namen, keine E-Mail-Adressen.
- **Aktion bestimmen:** neue Zeile = `anlegen`; gelöschte Zeile = `loeschen`; Status wechselt auf `veroeffentlicht` = `veroeffentlichen`, zurück auf `entwurf` = `zurueckziehen`; sonst `aendern`. Ein Speichern ohne inhaltliche Änderung wird nicht protokolliert.
- **Löschen:** ein täglicher Zeitauftrag löscht Zeilen, die älter als 12 Monate sind.

## 2. Schlüssel

### Primärschlüssel
| Tabelle | Primärschlüssel | Art |
|---|---|---|
| categories | id | fachlich (Kürzel) |
| products | id | fachlich (Artikelnummer) |
| product_variants | sku | fachlich (Artikelnummer + Farbe) |
| profiles | id | uuid vom Login-Dienst |
| orders | id | fortlaufende Zahl ab 1001 |
| order_items | id | fortlaufende Zahl |
| events | id | fortlaufende Zahl |
| chat_protokoll | id | fortlaufende Zahl |
| chatbot_einstellungen | id | feste Zahl 1 (nur eine Zeile) |
| kontaktanfragen | id | fortlaufende Zahl |
| faq_eintraege | id | fortlaufende Zahl |
| aktionsbanner | id | fortlaufende Zahl |
| cms_protokoll | id | fortlaufende Zahl |

### Fremdschlüssel und Verhalten beim Löschen
| Fremdschlüssel | zeigt auf | beim Löschen | Begründung |
|---|---|---|---|
| products.category_id | categories.id | **verhindern** (`restrict`) | Kein Produkt ohne Kategorie. Eine Kategorie mit Produkten kann nicht verschwinden. |
| product_variants.product_id | products.id | **verhindern** (`restrict`) | Varianten gehören zum Produkt; Produkte werden ohnehin nie gelöscht, nur `active = false`. |
| profiles.id | Konto beim Login-Dienst (`auth.users.id`) | **mitlöschen** (`cascade`) | 1:1-Verbindung. Wird ein Konto ohne Bestellungen gelöscht, verschwindet auch das Profil. Hat das Profil Bestellungen, verhindert `orders.customer_id` (`restrict`) das Löschen – die Bestellungen bleiben geschützt (siehe offene Frage „Löschwunsch“). |
| orders.customer_id | profiles.id | **verhindern** (`restrict`) | Bestellungen müssen aufbewahrt werden (Belege). Ein Profil mit Bestellungen kann nicht einfach gelöscht werden. |
| order_items.order_id | orders.id | **mitlöschen** (`cascade`) | Eine Position ohne Bestellung hat keinen Sinn. |
| order_items.sku | product_variants.sku | **verhindern** (`restrict`) | Was einmal bestellt wurde, muss nachvollziehbar bleiben. |

**Leeren** (`set null`) wird bewusst nirgends genutzt: Alle Fremdschlüssel sind Pflichtfelder. **Mitlöschen** gibt es nur zweimal: Positionen mit ihrer Bestellung und das Profil mit seinem Login-Konto.
`events`, `chat_protokoll`, `chatbot_einstellungen`, `kontaktanfragen`, `faq_eintraege`, `aktionsbanner` und `cms_protokoll` haben **keine** Fremdschlüssel (siehe oben).

Weitere eindeutige Regeln: `categories.slug`, `products.slug`, `product_variants (product_id, color)`, `order_items (order_id, sku)`.

## 3. ER-Diagramm

```mermaid
erDiagram
    categories ||--o{ products : "enthält"
    products ||--o{ product_variants : "hat"
    login_konto ||--|| profiles : "gehört zu"
    profiles ||--o{ orders : "gibt auf"
    orders ||--|{ order_items : "besteht aus"
    product_variants ||--o{ order_items : "steht in"

    categories {
        text id PK
        text name
        text slug UK
        text description
        text image_path
        text image_alt
    }
    products {
        text id PK
        text category_id FK
        text slug UK
        text name
        text description_short
        text description
        text description_simple
        text material
        text specification
        integer price_cents
        text image_path
        text image_alt
        jsonb details
        boolean featured
        boolean active
        timestamptz created_at
    }
    product_variants {
        text sku PK
        text product_id FK
        text color
        text color_hex
        integer stock
        boolean active
    }
    login_konto {
        uuid id PK
    }
    profiles {
        uuid id PK, FK
        text first_name
        text last_name
        text street
        text city
        text postal_code "optional, wenn gesetzt fünf Ziffern"
        text role
        timestamptz created_at
    }
    orders {
        bigint id PK
        uuid customer_id FK
        text status
        integer shipping_cents
        integer total_cents
        integer vat_cents
        text ship_first_name
        text ship_last_name
        text ship_street
        text ship_city
        text ship_postal_code "Pflicht, genau fünf Ziffern"
        timestamptz created_at
    }
    order_items {
        bigint id PK
        bigint order_id FK
        text sku FK
        integer quantity
        integer unit_price_cents
    }
    events {
        bigint id PK
        text event
        timestamptz occurred_at
        uuid session_id
        text page
        text item_id
        text item_variant
        integer quantity
        integer value_cents
        text transaction_id
    }
    chat_protokoll {
        bigint id PK
        timestamptz erstellt_am
        uuid gespraech_id
        smallint frage_nr
        text modell
        text anweisung_version
        integer tokens_ein
        integer tokens_aus
        integer tokens_cache_schreiben
        integer tokens_cache_lesen
        numeric kosten_usd
        text art
        text aktion
        text status
        text fehlercode
        integer antwortzeit_ms
        text seite
        text geraet
        text frage
        text antwort
        timestamptz anonymisiert_am
    }
    chatbot_einstellungen {
        smallint id PK
        text modell
        timestamptz geaendert_am
    }
    kontaktanfragen {
        bigint id PK
        timestamptz erstellt_am
        uuid gespraech_id
        text seite
        text name
        text email
        text anliegen
        text status
        timestamptz erledigt_am
    }
    faq_eintraege {
        bigint id PK
        smallint position
        text frage
        text antwort
        text frage_einfach
        text antwort_einfach
        text status
        timestamptz erstellt_am
        timestamptz geaendert_am
        timestamptz veroeffentlicht_am
    }
    aktionsbanner {
        bigint id PK
        text text
        text text_einfach
        text link_ziel
        text link_text
        timestamptz start_am
        timestamptz ende_am
        text status
        timestamptz erstellt_am
        timestamptz geaendert_am
        timestamptz veroeffentlicht_am
    }
    cms_protokoll {
        bigint id PK
        text inhaltsart
        bigint eintrag_id
        text aktion
        jsonb alte_fassung
        uuid geaendert_von
        timestamptz geaendert_am
    }
```

`login_konto` steht für das Konto beim Login-Dienst (keine eigene Tabelle des Shops). `events`, `chat_protokoll`, `chatbot_einstellungen`, `kontaktanfragen`, `faq_eintraege`, `aktionsbanner` und `cms_protokoll` haben bewusst keine Linie.

**Lesung jeder Linie in beide Richtungen**
- **categories – products:** Eine Kategorie enthält null bis viele Produkte. Ein Produkt gehört zu genau einer Kategorie.
- **products – product_variants:** Ein Produkt hat null bis viele Farbvarianten (heute immer drei). Eine Variante gehört zu genau einem Produkt.
- **login_konto – profiles:** Ein Login-Konto hat genau ein Profil. Ein Profil gehört zu genau einem Login-Konto.
- **profiles – orders:** Ein Profil gibt null bis viele Bestellungen auf. Eine Bestellung gehört zu genau einem Profil.
- **orders – order_items:** Eine Bestellung besteht aus einer bis vielen Positionen. Eine Position gehört zu genau einer Bestellung.
- **product_variants – order_items:** Eine Variante steht in null bis vielen Positionen. Eine Position nennt genau eine Variante.
- **Bestellungen und Varianten (n:m):** Eine Bestellung kann viele Varianten enthalten, und eine Variante kann in vielen Bestellungen vorkommen. Diese n:m-Beziehung wird durch `order_items` aufgelöst (mit Menge und Preis zum Kaufzeitpunkt).

## 4. Rollen: Wer darf was

Nach Folie 45 der Tag-47-Präsentation („Wer darf was“), ergänzt um `categories` und `product_variants` und angepasst an die Umsetzung in Supabase (Stand heute). Besucher = Rolle `anon`, Kunde und Admin = angemeldet (`authenticated`).

| Tabelle | Besucher ohne Login | Kunde | Admin |
|---|---|---|---|
| categories | lesen | lesen | alle lesen, anlegen, ändern |
| products | aktive lesen | aktive lesen | alle lesen, anlegen, ändern |
| product_variants | nur aktive lesen, deren Produkt aktiv ist | nur aktive lesen, deren Produkt aktiv ist | alle lesen, anlegen, ändern (Bestand) |
| profiles | – | eigenes lesen; ändern nur Vorname, Nachname, Straße, Ort und PLZ (nicht die Rolle) | alle lesen |
| orders | – | eigene lesen (anlegen kommt später) | alle lesen |
| order_items | – | eigene lesen (anlegen kommt später) | alle lesen |
| events | anlegen, nur mit Einwilligung | anlegen, nur mit Einwilligung | lesen und löschen; legt selbst nichts an (sendet keine Ereignisse) |
| chat_protokoll | – | – | nur die Zahlen-Spalten lesen (nicht `frage`, `antwort`); anlegen nur die Edge Function `chat` |
| chatbot_einstellungen | – | – | lesen; ändern nur `modell` |
| kontaktanfragen | – (anlegen nur über die Edge Function `chat`) | – (ebenso) | lesen; ändern nur `status` |
| faq_eintraege | veröffentlichte lesen | veröffentlichte lesen | alle lesen, anlegen, ändern, veröffentlichen, zurückziehen, löschen |
| aktionsbanner | veröffentlichte im Zeitraum lesen | veröffentlichte im Zeitraum lesen | alle lesen, anlegen, ändern, veröffentlichen, zurückziehen, löschen |
| cms_protokoll | – | – | lesen; schreiben nur der Trigger, ändern und löschen niemand (nur der Zeitauftrag nach 12 Monaten) |

> Versteckt ist nicht geschützt: Der Schlüssel zur Datenbank steht öffentlich im Code der Seite. Schützen können nur Regeln in der Datenbank; die werden ab morgen eingerichtet.

**Entscheidung:** Die Rolle steht nur in `profiles` und wird von niemandem über die Website geändert, auch nicht vom Admin. Admin-Konten legt die Betreiberin im SQL Editor an (`supabase/admin.sql`).

**Entscheidung:** Bestellungen anlegen und den Status ändern kommen später (Bonus). Heute gibt es keine Schreibrechte auf `orders` und `order_items`.

Anmerkungen: `categories` hat keine Spalte `active`; Kategorien sind immer lesbar. Löschen ist für Shop-Daten in keiner Rolle vorgesehen: Niemand löscht Produkte oder Varianten, sie werden nur auf `active = false` gesetzt. Ist ein Produkt ausgeblendet, sind auch seine Varianten (SKU, Farbe, Bestand) für Besucher und Kunden nicht mehr sichtbar; der Admin sieht weiterhin alles.

**Entscheidung (Statistik, `events`):** Besucher und Kunden dürfen nur anlegen, nie lesen, ändern oder löschen. Der Admin darf lesen und löschen (z. B. Testdaten), aber nicht anlegen: Wer als Admin angemeldet ist, sendet keine Ereignisse. Ändern darf niemand. Zusätzlich löscht ein täglicher Zeitauftrag alles, was älter als 30 Tage ist. `events` ist die einzige Tabelle, in der gelöscht wird (seit Tag 56 außerdem FAQ-Einträge und Aktionsbanner, siehe Entscheidung Mini-CMS).

**Entscheidung (Chatbot, 2026-12-09):** `chat_protokoll` hat Zeilenrechte, aber **keine** Regeln: Besucher, Kunden und Admin können über die Website nichts lesen, anlegen, ändern oder löschen. Nur die Edge Function `chat` legt Zeilen an und zählt sie (Stundengrenze), mit ihrem eingebauten Dienstschlüssel, der in keiner Datei steht. Gelesen wird nur im Supabase-Dashboard. **Geändert am 2026-12-10 (Tag 54):** Der Admin darf jetzt die Zahlen-Spalten lesen (Regel mit `is_admin()`, Spaltenrecht ohne `frage` und `antwort`) – für das Kosten-Dashboard. `chatbot_einstellungen` lesen und ändern (nur `modell`) darf nur der Admin; die Funktion liest den Wert mit ihrem Dienstschlüssel. Niemand legt dort Zeilen an oder löscht sie.

**Entscheidung (Kontaktformular, 2026-12-10):** `kontaktanfragen` legt nur die Edge Function `chat` an (mit ihrem Dienstschlüssel, nach Prüfung von Eingabe und Grenzen). Besucher und Kunden dürfen nichts, auch nicht die eigene Anfrage lesen. Der Admin liest alle und ändert nur `status`; `erledigt_am` setzt ein Trigger. Gelöscht wird nur durch den Zeitauftrag (erledigt und älter als 30 Tage).

**Entscheidung (Mini-CMS, 2026-12-14, Tag 56):** FAQ und Aktionsbanner pflegt der Admin über die Website; Besucher und Kunden lesen nur Veröffentlichtes (der Banner nur in seinem Zeitraum). Versand, Lieferzeit und Rückgabe stehen bewusst **nicht** als eigene Inhalte im CMS, weil der Warenkorb fest damit rechnet. Jede Änderung schreibt ein Trigger mit alter Fassung und Konto-ID in `cms_protokoll`; das darf nur der Admin lesen, ändern und löschen darf es niemand über die Website. Die Edge Function `chat` liest die FAQ (noch) nicht – das wäre ein späterer Schritt mit neuer Anweisungsversion.

## 5. Beispieldaten

Kategorien, Produkte und Varianten stammen 1:1 aus `daten/import/produkte.json` (Preis in Cent = `round(price_gross_eur × 100)`). Bildpfade sind die heutigen Website-Bilder unter `website/bilder/`. Kunden, Admin und Bestellungen sind erfunden.

### categories (4)
| id | name | slug | description | image_path | image_alt |
|---|---|---|---|---|---|
| SCH | Schreiben | schreiben | Füllfederhalter, Kugelschreiber, Rollerball und Stifte-Etuis | bilder/kategorie_schreiben.webp | Füllfederhalter mit goldfarbener Feder auf hellem Papier |
| NP | Notieren & Planen | notieren-planen | Notizbücher, Journals, Wochenplaner und Schreibtischblöcke | bilder/kategorie_notieren_planen.webp | Notizbuch mit elfenbeinfarbenem Einband und terrakottafarbenem Gummiband |
| OA | Ordnen & Aufbewahren | ordnen-aufbewahren | Dokumentenmappen und Ringordner | bilder/kategorie_ordnen_aufbewahren.webp | Dokumentenmappe in Elfenbein mit goldenem Druckknopf |
| SG | Sets & Geschenke | sets-geschenke | Kuratierte Schreib- und Geschenksets | bilder/kategorie_sets_geschenke.webp | Geschenkbox mit Etui, Stift und Notizbuch |

### products (12)
Texte (`description_short`, `description`, `description_simple`) werden unverändert aus `produkte.json` übernommen (`description_simple` ← `description_einfach`) und sind hier aus Platzgründen weggelassen. `details` enthält die technischen Angaben aus `detail_page.technical_details`.

| id | category_id | slug | name | material | specification | price_cents | featured | active | image_path | image_alt |
|---|---|---|---|---|---|---|---|---|---|---|
| ST-SCH-001 | SCH | fuellfederhalter-signature | Füllfederhalter „Signature“ | Metall, lackiert | Federstärke M | 5990 | true | true | bilder/fuellfederhalter_signature.webp | Füllfederhalter „Signature“ in Elfenbein mit goldfarbener Feder |
| ST-SCH-002 | SCH | kugelschreiber-pure | Kugelschreiber „Pure“ | Metall | Drehmechanik | 2490 | false | true | bilder/kugelschreiber_pure.webp | Kugelschreiber „Pure“ in Elfenbein mit goldfarbenem Clip und goldfarbener Spitze |
| ST-SCH-003 | SCH | rollerball-flow | Rollerball „Flow“ | Metall | Rollerball-Mine | 3490 | false | true | bilder/rollerball_flow.webp | Rollerball „Flow“ in Elfenbein mit goldfarbener Schreibspitze |
| ST-SCH-004 | SCH | stifte-etui-essence | Stifte-Etui „Essence“ | Lederoptik | Für 1–2 Stifte | 1990 | false | true | bilder/stifte_etui_essence.webp | Stifte-Etui „Essence“ in Terrakotta mit goldenem Druckknopf |
| ST-NP-001 | NP | notizbuch-a5-gedankenraum | Notizbuch A5 „Gedankenraum“ | Papier / Leinenrücken | A5 · 192 Seiten · punktiert | 1890 | true | true | bilder/notizbuch_a5_gedankenraum.webp | Notizbuch A5 „Gedankenraum“ mit elfenbeinfarbenem Leineneinband und terrakottafarbenem Gummiband |
| ST-NP-002 | NP | journal-daily-moments | Journal „Daily Moments“ | Papier / Stoffcover | Undatiert | 2490 | false | true | bilder/journal_daily_moments.webp | Journal „Daily Moments“ in Salbeigrün mit goldfarbener Prägung |
| ST-NP-003 | NP | wochenplaner-clear-week | Wochenplaner „Clear Week“ | Papier | 52 Blätter · abreißbar | 1690 | false | true | bilder/wochenplaner_clear_week.webp | Wochenplaner „Clear Week“ mit Wochentagen und To-do-Bereich |
| ST-NP-004 | NP | schreibtischblock-focus | Schreibtischblock „Focus“ | Papier | Prioritäten · Termine · Notizen | 1290 | false | true | bilder/schreibtischblock_focus.webp | Schreibtischblock „Focus“ mit Feldern für Prioritäten, Termine und Notizen |
| ST-OA-001 | OA | dokumentenmappe-classy | Dokumentenmappe „Classy“ | Lederoptik | A4 · 2 Innenfächer | 2990 | true | true | bilder/dokumentenmappe_classy.webp | Dokumentenmappe „Classy“ in Elfenbein mit Klappe und goldenem Druckknopf |
| ST-OA-002 | OA | ringordner-structure | Ringordner „Structure“ | Leinenbezug / Metall | A4 · 2-Ring-Mechanik | 2290 | false | true | bilder/ringordner_structure.webp | Ringordner „Structure“ in Salbeigrün mit Leinenstruktur und Rückenetikett |
| ST-SG-001 | SG | schreibset-first-words | Schreibset „First Words“ | Geschenkset / Materialmix | 3-teilig | 6990 | true | true | bilder/schreibset_first_words.webp | Schreibset „First Words“: Etui in Terrakotta, goldfarbener Stift und Notizbuch in einer Geschenkbox |
| ST-SG-002 | SG | geschenkbox-new-beginnings | Geschenkbox „New Beginnings“ | Geschenkset / Materialmix | 3-teilig | 8990 | false | true | bilder/geschenkbox_new_beginnings.webp | Geschenkbox „New Beginnings“ mit Füllfederhalter, terrakottafarbenem Journal und Kartenset |

### product_variants (36)
| sku | product_id | color | color_hex | stock | active |
|---|---|---|---|---|---|
| ST-SCH-001-IV | ST-SCH-001 | Elfenbein | #F0E9DF | 18 | true |
| ST-SCH-001-SG | ST-SCH-001 | Salbeigrün | #98A489 | 12 | true |
| ST-SCH-001-AN | ST-SCH-001 | Anthrazit | #383A3A | 10 | true |
| ST-SCH-002-IV | ST-SCH-002 | Elfenbein | #F0E9DF | 25 | true |
| ST-SCH-002-TE | ST-SCH-002 | Terrakotta | #B95A37 | 18 | true |
| ST-SCH-002-AN | ST-SCH-002 | Anthrazit | #383A3A | 14 | true |
| ST-SCH-003-IV | ST-SCH-003 | Elfenbein | #F0E9DF | 16 | true |
| ST-SCH-003-SG | ST-SCH-003 | Salbeigrün | #98A489 | 13 | true |
| ST-SCH-003-TE | ST-SCH-003 | Terrakotta | #B95A37 | 12 | true |
| ST-SCH-004-IV | ST-SCH-004 | Elfenbein | #F0E9DF | 22 | true |
| ST-SCH-004-SG | ST-SCH-004 | Salbeigrün | #98A489 | 17 | true |
| ST-SCH-004-TE | ST-SCH-004 | Terrakotta | #B95A37 | 20 | true |
| ST-NP-001-IV | ST-NP-001 | Elfenbein | #F0E9DF | 36 | true |
| ST-NP-001-SG | ST-NP-001 | Salbeigrün | #98A489 | 28 | true |
| ST-NP-001-TE | ST-NP-001 | Terrakotta | #B95A37 | 24 | true |
| ST-NP-002-IV | ST-NP-002 | Elfenbein | #F0E9DF | 22 | true |
| ST-NP-002-SG | ST-NP-002 | Salbeigrün | #98A489 | 25 | true |
| ST-NP-002-TE | ST-NP-002 | Terrakotta | #B95A37 | 17 | true |
| ST-NP-003-IV | ST-NP-003 | Elfenbein | #F0E9DF | 30 | true |
| ST-NP-003-SG | ST-NP-003 | Salbeigrün | #98A489 | 24 | true |
| ST-NP-003-TE | ST-NP-003 | Terrakotta | #B95A37 | 20 | true |
| ST-NP-004-IV | ST-NP-004 | Elfenbein | #F0E9DF | 30 | true |
| ST-NP-004-SG | ST-NP-004 | Salbeigrün | #98A489 | 29 | true |
| ST-NP-004-TE | ST-NP-004 | Terrakotta | #B95A37 | 25 | true |
| ST-OA-001-IV | ST-OA-001 | Elfenbein | #F0E9DF | 18 | true |
| ST-OA-001-SG | ST-OA-001 | Salbeigrün | #98A489 | 16 | true |
| ST-OA-001-TE | ST-OA-001 | Terrakotta | #B95A37 | 13 | true |
| ST-OA-002-IV | ST-OA-002 | Elfenbein | #F0E9DF | 23 | true |
| ST-OA-002-SG | ST-OA-002 | Salbeigrün | #98A489 | 18 | true |
| ST-OA-002-AN | ST-OA-002 | Anthrazit | #383A3A | 13 | true |
| ST-SG-001-IV | ST-SG-001 | Elfenbein | #F0E9DF | 10 | true |
| ST-SG-001-SG | ST-SG-001 | Salbeigrün | #98A489 | 8 | true |
| ST-SG-001-TE | ST-SG-001 | Terrakotta | #B95A37 | 7 | true |
| ST-SG-002-IV | ST-SG-002 | Elfenbein | #F0E9DF | 8 | true |
| ST-SG-002-SG | ST-SG-002 | Salbeigrün | #98A489 | 7 | true |
| ST-SG-002-TE | ST-SG-002 | Terrakotta | #B95A37 | 6 | true |

### profiles (2 Kunden, 1 Admin)
Die E-Mail-Adressen stehen nur zur Übersicht hier; gespeichert werden sie beim Login-Dienst (Konto), nicht in `profiles`. Alle Angaben erfunden, E-Mail-Adressen mit `example.org`.

| id | first_name | last_name | street | city | postal_code | role | created_at | (E-Mail beim Login-Dienst) |
|---|---|---|---|---|---|---|---|---|
| 00000000-0000-4000-8000-000000000001 | Mia | Beispiel | Musterweg 12 | Musterstadt | 12345 | kunde | 2026-11-20 09:15:00+01 | mia.beispiel@example.org |
| 00000000-0000-4000-8000-000000000002 | Jonas | Muster | Beispielallee 3 | Beispielhausen | 54321 | kunde | 2026-11-22 18:40:00+01 | jonas.muster@example.org |
| 00000000-0000-4000-8000-000000000099 | Alex | Admin | Demogasse 1 | Musterstadt | 12345 | admin | 2026-11-18 08:00:00+01 | admin@example.org |

### orders (3)
| id | customer_id | status | shipping_cents | total_cents | vat_cents | ship_first_name | ship_last_name | ship_street | ship_city | ship_postal_code | created_at |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1001 | 00000000-0000-4000-8000-000000000001 | versendet | 490 | 4270 | 682 | Mia | Beispiel | Musterweg 12 | Musterstadt | 12345 | 2026-11-28 10:05:00+01 |
| 1002 | 00000000-0000-4000-8000-000000000002 | eingegangen | 0 | 7680 | 1226 | Jonas | Muster | Beispielallee 3 | Beispielhausen | 54321 | 2026-11-29 16:30:00+01 |
| 1003 | 00000000-0000-4000-8000-000000000001 | storniert | 490 | 5470 | 873 | Mia | Beispiel | Musterweg 12 | Musterstadt | 12345 | 2026-11-30 11:45:00+01 |

### order_items (4)
| id | order_id | sku | quantity | unit_price_cents | (Artikel) |
|---|---|---|---|---|---|
| 1 | 1001 | ST-NP-001-IV | 2 | 1890 | Notizbuch A5 „Gedankenraum“, Elfenbein |
| 2 | 1002 | ST-SCH-001-AN | 1 | 5990 | Füllfederhalter „Signature“, Anthrazit |
| 3 | 1002 | ST-NP-003-SG | 1 | 1690 | Wochenplaner „Clear Week“, Salbeigrün |
| 4 | 1003 | ST-SCH-002-TE | 2 | 2490 | Kugelschreiber „Pure“, Terrakotta |

### Nachrechnung der Summen
Regeln: Versand 490 Cent (4,90 €), ab 5000 Cent (50,00 €) Warenwert 0 Cent. `total_cents` = Warenwert + Versand. `vat_cents` = total × 19 / 119, auf ganze Cent gerundet.

**Bestellung 1001** (Mia Beispiel, versendet)
- Warenwert: 2 × 1890 = **3780 Cent** (37,80 €)
- Versand: 3780 < 5000 → **490 Cent**
- total_cents: 3780 + 490 = **4270 Cent** (42,70 €)
- vat_cents: 4270 × 19 / 119 = 681,76 → **682 Cent** (6,82 €)

**Bestellung 1002** (Jonas Muster, eingegangen)
- Warenwert: 1 × 5990 + 1 × 1690 = **7680 Cent** (76,80 €)
- Versand: 7680 ≥ 5000 → **0 Cent**
- total_cents: 7680 + 0 = **7680 Cent** (76,80 €)
- vat_cents: 7680 × 19 / 119 = 1226,22 → **1226 Cent** (12,26 €)

**Bestellung 1003** (Mia Beispiel, storniert)
- Warenwert: 2 × 2490 = **4980 Cent** (49,80 €)
- Versand: 4980 < 5000 → **490 Cent** (knapp unter der Grenze: 49,80 € kostet noch Versand)
- total_cents: 4980 + 490 = **5470 Cent** (54,70 €)
- vat_cents: 5470 × 19 / 119 = 873,36 → **873 Cent** (8,73 €)

Gegenprobe: Der Warenkorb der Website (`summenBerechnen` in `website/js/shop.js`) rechnet MwSt. = Brutto − round(Brutto / 1,19). Für alle drei Bestellungen ergibt das dieselben Werte (682, 1226, 873 Cent). Beide Wege können nur bei einem Rest von genau einem halben Cent um 1 Cent auseinanderliegen.

Die stornierte Bestellung 1003 behält ihre Summen; storniert ändert nur den `status`.

## 6. Bewusste Ausnahmen von der Normalisierung

Normalerweise steht jede Angabe nur einmal in der Datenbank. Diese Werte werden **absichtlich doppelt** (als Kopie zum Kaufzeitpunkt) gespeichert, weil sich die Quelle später ändern kann, die Bestellung aber gleich bleiben muss:

| Spalte | Kopie von / ableitbar aus | Warum trotzdem gespeichert |
|---|---|---|
| order_items.unit_price_cents | products.price_cents | Preise ändern sich; die Bestellung zeigt den Preis, der beim Kauf galt. |
| orders.shipping_cents | Versandregel (4,90 €, ab 50 € frei) | Die Versandregel kann sich ändern; bezahlt wurde der damalige Betrag. |
| orders.total_cents | Summe der Positionen + Versand | Beleg muss unverändert bleiben, auch wenn sich Rechenregeln ändern; schnelles Lesen ohne Neuberechnung. |
| orders.vat_cents | total_cents × 19 / 119 | Der Steuersatz kann sich ändern; maßgeblich ist der Satz zum Kaufzeitpunkt. |
| orders.ship_first_name … ship_postal_code | profiles (Name, Adresse) | Zieht die Kundin um, bleibt die Lieferadresse der alten Bestellung richtig. |

## 7. Umsetzung in Supabase

Das SQL liegt im Ordner `supabase/` und wird im SQL Editor von Supabase ausgeführt, in dieser Reihenfolge:

1. `supabase/schema.sql` – Tabellen, Schlüssel, Prüfregeln, Rechte, Trigger (ohne `events`)
2. `supabase/seed.sql` – 4 Kategorien, 12 Produkte, 36 Varianten aus `daten/import/produkte.json`
3. `supabase/admin.sql` – macht ein bestehendes Konto zum Admin (E-Mail-Adresse nur im SQL Editor eintragen, nie in der Datei)
4. `supabase/statistik.sql` – Tabelle `events` mit Prüfregeln, Rechten, Zeilenregeln, Auswertungs-Ansichten und dem Zeitauftrag (30 Tage); braucht `is_admin()` aus `schema.sql`

5. `supabase/chatbot.sql` – Tabellen `chat_protokoll`, `chatbot_einstellungen` (Startzeile `haiku`) und `kontaktanfragen` mit Prüfregeln, Rechten, Zeilenregeln, vier Auswertungs-Ansichten und zwei Zeitaufträgen (Protokollzeilen nach 30 Tagen vom Gespräch lösen, erledigte Kontaktanfragen nach 30 Tagen löschen); braucht `is_admin()` aus `schema.sql`

6. `supabase/chat_protokoll_anonymisieren.sql` – einmalig für bestehende Projekte (Tag 55): Spalte `anonymisiert_am` anlegen und den Zeitauftrag in `chat_protokoll` auf „nach 30 Tagen vom Gespräch lösen“ umstellen; mehrfach ausführbar. Neue Projekte brauchen sie nicht (steht auch in `chatbot.sql`).

7. `supabase/cms.sql` – Mini-CMS (Tag 56): Tabellen `faq_eintraege` (mit den 9 Startfragen, nur wenn leer), `aktionsbanner` und `cms_protokoll` mit Prüfregeln, Rechten, Zeilenregeln, Triggern (Zeitstempel, Protokoll) und einem Zeitauftrag (Protokoll nach 12 Monaten löschen); braucht `is_admin()` aus `schema.sql`; ändert keine bestehende Tabelle, Regel oder keinen bestehenden Zeitauftrag. Gegenprobe: `supabase/cms_gegenprobe.sql` (nur lesen bzw. in `begin … rollback`).

Die Dateien 1, 2, 4, 5 und 7 dürfen mehrfach laufen und löschen keine Tabellen; `statistik.sql` löscht nur Ereignisse, die älter als 30 Tage sind (über den Zeitauftrag). Der Seed legt nur fehlende Zeilen an; Änderungen des Admins bleiben erhalten. Er scheitert auch dann nicht, wenn der Admin vorher etwas von Hand angelegt hat (`on conflict do nothing` ohne Spaltenangabe). Im Seed stehen keine Kunden, Bestellungen oder Passwörter.

**Wichtig:** Spätere Änderungen in `daten/import/produkte.json` (z. B. neue Preise, Texte oder Bestände) kommen **nicht** über den Seed in die Datenbank, weil er vorhandene Zeilen nie überschreibt. Solche Änderungen pflegt der Admin direkt in der Datenbank.

- **Profil beim Registrieren:** Ein Trigger auf dem Login-Konto (`auth.users`) legt automatisch eine Zeile in `profiles` an. Vor- und Nachname kommen aus den Registrierungsangaben (`raw_user_meta_data`) unter den Schlüsseln **`first_name`** und **`last_name`**; die Registrierung im Shop nutzt später genau diese Schlüssel. Zu lange Namen kürzt der Trigger auf 100 Zeichen. Fehlt ein Name, bleibt das Feld leer – keine Registrierung scheitert am Trigger. Die Rolle ist immer `kunde`.
- **Admin-Prüfung:** Die Funktion `is_admin()` sieht in `profiles` nach, ob die angemeldete Person die Rolle `admin` hat. Nur angemeldete Personen (`authenticated`) dürfen sie ausführen; alle Admin-Regeln gelten nur für `authenticated`. Besucher bekommen so 0 Zeilen statt einer Fehlermeldung.
- **Zeilenrechte (RLS):** auf allen Tabellen eingeschaltet. Was nicht ausdrücklich erlaubt ist, ist verboten.
- **Rechte per `grant`:** Neue Tabellen sind nicht automatisch freigegeben. Das SQL nimmt zuerst alle Rechte zurück und vergibt dann nur die aus Abschnitt 4. Auch auf den Zählern der Bestell- und Positionsnummern werden alle Rechte für Besucher und Angemeldete ausdrücklich zurückgenommen. Beim eigenen Profil dürfen nur die Spalten `first_name`, `last_name`, `street`, `city` und `postal_code` geändert werden; Ändern ist nur erlaubt, wenn die Zeile vorher **und** nachher die eigene ist. Ein Recht zum Löschen gibt es für niemanden – Ausnahmen: der Admin bei `events` und (seit Tag 56) bei `faq_eintraege` und `aktionsbanner`.
- **Statistik (`events`):** Besucher und Angemeldete bekommen nur das Recht `insert` auf die Spalten `event`, `session_id`, `page`, `item_id`, `item_variant`, `quantity`, `value_cents`, `transaction_id` (nicht `id`, nicht `occurred_at`). Die Zeilenregel zum Anlegen prüft die Werte (Ereignisname, Pfad, Pflichtfelder je Ereignis) und lehnt angemeldete Admins ab. Lesen und Löschen nur mit `is_admin()`; kein Recht `update`. Die Auswertungen (Tageszahlen, Trichter, je Produkt, Ausstiegsseiten) sind Ansichten mit `security_invoker`, damit die Zeilenrechte auch dort gelten. Ein täglicher Zeitauftrag (`pg_cron`) löscht Ereignisse, die älter als 30 Tage sind.
- **Chatbot (`chat_protokoll`, `chatbot_einstellungen`):** Beim Protokoll werden alle Rechte für Besucher und Angemeldete zurückgenommen, es gibt keine Regeln; nur die Rolle der Edge Function (`service_role`) darf anlegen und lesen. Bei der Einstellung bekommen Angemeldete `select` und `update` nur auf die Spalte `modell`, die Regeln lassen nur `is_admin()` durch; `geaendert_am` setzt ein Trigger. Ein täglicher Zeitauftrag (`pg_cron`) leert `frage` und `antwort` nach 30 Tagen. Seit Tag 54 bekommen Angemeldete `select` nur auf die Zahlen-Spalten des Protokolls, die Regel lässt nur `is_admin()` durch; die vier Auswertungs-Ansichten laufen mit `security_invoker`.
- **Mini-CMS (`faq_eintraege`, `aktionsbanner`, `cms_protokoll`):** Besucher und Angemeldete bekommen `select` auf FAQ und Banner; die Regel für alle (`to anon, authenticated`) lässt nur Veröffentlichtes durch (Banner nur im Zeitraum). Angemeldete bekommen zusätzlich `insert`, `update` (nur die Inhaltsspalten und `status`) und `delete`; die Regeln dafür und eine zweite Leseregel für alles gelten nur `to authenticated` mit `is_admin()`. Zeitstempel setzen Trigger. Das Protokoll schreibt ein Trigger mit `security definer`; Angemeldete bekommen nur `select`, die Regel lässt nur `is_admin()` durch. Täglicher Zeitauftrag: Protokollzeilen nach 12 Monaten löschen.
- **Kontaktanfragen:** Alle Rechte für Besucher und Angemeldete zurückgenommen; `service_role` darf anlegen und lesen (Grenzen zählen). Angemeldete bekommen `select` und `update (status)`, die Regeln lassen nur `is_admin()` durch. Ein Trigger setzt `erledigt_am`; ein täglicher Zeitauftrag löscht erledigte Anfragen nach 30 Tagen.

## 8. Offene Fragen

**Entschieden – Gastbestellung:** Ein Konto ist Pflicht (`orders.customer_id` ist Pflicht). Die Gast-Kasse der Demo bleibt bis zum Login eine reine Demo ohne Speicherung.

1. **Bestand:** Der Bestand (`product_variants.stock`) soll später **per Regel in der Datenbank** bei einer Bestellung sinken. Offen: Was passiert bei Storno (Bestand zurückbuchen?) und wenn der Bestand nicht reicht (Bestellung ablehnen)?
2. **Nie löschen:** Produkte und Varianten werden nie gelöscht, nur `active = false`. Offen: Gilt das auch für Kategorien (bisher ohne `active`-Spalte)?
3. **Löschwunsch eines Kunden (Datenschutz):** Bestellungen müssen aufbewahrt werden, deshalb verhindert `orders.customer_id` das Löschen des Profils. Offen: Profil stattdessen anonymisieren (Name und Adresse leeren) und Login-Konto löschen? Was passiert mit den Adresskopien in `orders` nach Ablauf der Aufbewahrungsfrist?
4. **Events – A/B-Spalte:** kommt ab Montag. (Entschieden am 2026-12-04: die sechs Ereignisnamen und die Einwilligung im Browser, siehe `events` und `implementierungsplan.md`.)
