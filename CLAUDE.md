# studio.leerzeile – Regeln für Claude

Demo-Shop **studio.leerzeile**: kleine Papeterie (Schreibwaren, Notizbücher, Ordnen, Geschenksets). Übungsprojekt; alle Produkte, Preise, Firmen- und Kundendaten sind erfunden. Konzept: `studio-leerzeile_Konzept-und-Anweisungen.md`.

## Dateiaufbau
- `website/index.html` – Startseite (Inhalt und Struktur)
- `website/ueber-uns.html` – Über uns
- `website/impressum.html`, `website/datenschutz.html` – nur Platzhalter; `datenschutz.html` hat zusätzlich den Abschnitt „Statistik“ (`id="statistik"`, Ziel des Links im Banner)
- `website/bildnachweis.html` – Seite „Bildnachweis“ (woher stammen die Bilder); Link im Fuß aller Seiten, Spalte „Rechtliches"
- `website/kategorie.html?id=SCH|NP|OA|SG` – Produkte einer Kategorie: eine Seite für alle vier Kategorien, die Karten baut `js/shop.js` aus `shopdaten.js` (Bild, Farben, Bestand, Seitenname = Rückfall); Name, Preis und Kurztext kommen aus der Datenbank, nur aktive Produkte. Ohne JavaScript nur ein `<noscript>`-Hinweis (kein Produkt-HTML).
- `website/produkte/<seitenname>.html` – 12 Produktseiten mit Farbwahl, **erzeugt** von `werkzeuge/produktseiten_erzeugen.js` aus `daten/import/produkte.json` (Seitenname = Slug klein, „-“ → „_“, z. B. `fuellfederhalter_signature.html`; der Slug in `produkte.json` bleibt unverändert). Nicht von Hand bearbeiten.
- `website/warenkorb.html` – Warenkorb (nur im Browser gespeichert, keine Bestellung); Schaltfläche „Als Gast zur Kasse“
- `website/kasse.html` – Demo-Kasse als Gast: Bestellübersicht + Beispiel-Angaben (Felder legt `js/shop.js` an), lädt kein `shopdaten.js`
- `website/anmelden.html`, `website/registrieren.html`, `website/konto.html` – Kundenkonto mit Supabase Auth (Anmelden, Registrieren, Mein Konto: Name, E-Mail, E-Mail ändern, Abmelden); Felder legt `js/konto.js` an, ohne JavaScript nur ein `<noscript>`-Hinweis. Regeln im Abschnitt „Kundenkonto“.
- `website/js/konto.js` – Logik für diese drei Seiten (`data-seite="anmelden|registrieren|konto"`)
- `website/admin.html` + `website/js/admin.js` – Admin-Seite (`data-seite="admin"`): Produkte (Name, Preis, „Im Shop“) ändern, Kundenkonten ansehen. Steht in keinem Menü, `noindex`. Regeln im Abschnitt „Admin-Seite“.
- `website/faq.html` – Fragen und Antworten (`<details>`/`<summary>`, ohne JavaScript bedienbar); Link im Fuß aller Seiten und im Service-Bereich der Startseite (dort als umrandete Schaltfläche „Fragen und Antworten“, wie „Mehr über uns“)
  (alle Seiten teilen Kopf- und Fußbereich sowie `css/style.css`, `js/app.js`, `js/shop.js`; die Produktseiten übernehmen Kopf und Fuß beim Erzeugen aus `impressum.html`.
  Änderungen an Kopf oder Fuß deshalb in allen Seiten in `website/` vornehmen und danach die Produktseiten neu erzeugen. `<body data-seite="…">` sagt shop.js, welche Seite es ist; Produktseiten haben zusätzlich `data-basis="../"`.)
- `website/css/style.css` – Gestaltung (Farben, Schriften, Abstände, Handy-Ansicht)
- `website/js/app.js` – Verhalten (Menü-Schaltfläche am Handy, feststehende Kopfzeile, Schalter „Einfache Sprache“, Menüpunkt „Anmelden“/„Mein Konto“)
- `website/js/shop.js` – Shop: Warenkorb (localStorage), Produktseiten (liest data-Attribute), Startseite und Kategorieseiten (lesen den Katalog), Bild-Ausschnitte und Alternativtexte der Kacheln; auf Startseite, Kategorieseiten und Produktseiten Name, Preis und Kurztext aus der Datenbank (Produktseiten zusätzlich technische Daten)
- `website/js/datenbank.js` – Verbindung zu Supabase: liest aktive Produkte aus `products` (6 s Wartezeit), stellt die Verbindung für die Anmeldung bereit (`studioDatenbank.verbindung()`, gespeicherte Anmeldung, siehe „Kundenkonto“) und legt Statistik-Ereignisse an (`studioDatenbank.ereignisse(zeilen)`)
- `website/js/statistik.js` – Statistik mit Einwilligung: Banner, Fußlink „Datenschutz-Einstellungen“, Prüfen und Senden der Ereignisse (`window.studioStatistik.senden`); auf allen Seiten außer `admin.html`, vor `shop.js` geladen. Regeln im Abschnitt „Statistik und Einwilligung“.
- `website/js/supabase_config.js` – Project URL und **Publishable Key** von Supabase (öffentlich erlaubt). Ändert sich die URL: CSP in `index.html` anpassen und Produktseiten neu erzeugen (das Skript liest die URL dort).
- `website/js/lib/supabase.js` – supabase-js **2.119.0** (UMD, unverändert aus dem npm-Paket, MIT), daneben `supabase_lizenz.txt` mit Lizenz, Quelle und Prüfsummen. Kein CDN. Neue Version nur nach Rückfrage laden und Prüfsumme prüfen.
- `website/data/shopdaten.js` – Katalog als `window.STUDIO_CATALOG` (Kopie von `daten/import/shopdaten.js`, nicht von Hand bearbeiten). **Nur noch von Startseite und Kategorieseite geladen**; Produktseiten und Warenkorb brauchen ihn nicht.
- `werkzeuge/produktseiten_erzeugen.js` – erzeugt die Produktseiten (`node werkzeuge/produktseiten_erzeugen.js` im Projektordner)
- `datenmodell_seite/index.html` – Übersichtsseite zum Datenmodell (Onboarding, externe Entwickler), gehört nicht zur Website; **erzeugt** aus `datenmodell.md`, nicht von Hand bearbeiten
- `supabase/schema.sql`, `supabase/seed.sql`, `supabase/admin.sql` – SQL für Supabase aus `datenmodell.md` (Tabellen, Rechte, Trigger; Startdaten aus `produkte.json`; Admin-Konto – E-Mail-Adresse nur im SQL Editor eintragen, nie in der Datei)
- `supabase/statistik.sql` – Tabelle `events` mit Prüfregeln, Mengengrenzen (300 je Sitzung und 1.000 insgesamt pro Stunde), Rechten, Zeilenregeln, vier Auswertungs-Ansichten (`security_invoker`) und täglichem Löschen nach 30 Tagen (`pg_cron`); mehrfach ausführbar, nach `schema.sql`. Die Betreiberin führt SQL selbst im SQL Editor aus.
- `implementierungsplan.md` – Plan und Entscheidungen zur Statistik (Messplan, Einwilligung, Rollen, Tests)
- `werkzeuge/datenmodell_seite_erzeugen.js` – erzeugt diese Seite (`node werkzeuge/datenmodell_seite_erzeugen.js`); nach jeder Änderung an `datenmodell.md` neu ausführen
- `daten/` – Lieferpaket: **Für Name, Preis, Kurztext und technische Daten führt die Datenbank** (Supabase, Tabelle `products`); `daten/import/produkte.json` bleibt Quelle für den Seed und den Rückfall im HTML; `shopdaten.js` ist daraus abgeleitet. Die Bilder des Lieferpakets (früher `daten/assets`) liegen jetzt in `bilder-original/lieferpaket_assets/` (lokal, nicht im Repository); die Pfade `assets/…` in den Datendateien werden nicht benutzt.
- **Keine Excel-Dateien im Projekt.** Produktdaten liegen in der Supabase-Datenbank (Tabelle `products`, Startdaten aus `supabase/seed.sql`); `daten/import/produkte.json` bleibt Quelle für Seed, Produktseiten (Rückfall-HTML, Farben, Bestand) und `shopdaten.js`. (`*.xlsx`, `*.xls`, `*.xlsm` stehen in der `.gitignore`.)
- `Logo/` – Logo-Dateien (im HTML eingebunden über `../Logo/…`)
- `Logo/favicon/` – Favicon-Dateien (im `<head>` aller Seiten eingebunden)
- `website/bilder/` – **die Bilder der Website** (fertig: WebP, höchstens 300 KB, im HTML `bilder/…`, auf Produktseiten `../bilder/…`, in der CSS-Datei `../bilder/…`). Nur diese Bilder verlinken.
  - Produktbilder heißen wie die Produktseite (Slug, klein, `_`): `fuellfederhalter_signature.webp`; Kategoriebilder `kategorie_schreiben.webp` usw.; Hero-Bilder `startseite_hero_papier_notizbuch.webp`, `ueber_uns_notizbuch_fuellfederhalter.webp`.
  - Welche Datei zu welcher Artikelnummer gehört, steht in `js/shop.js` (`BILD`) und beim Erzeugen der Produktseiten (Slug).
- `bilder-original/` – heruntergeladene bzw. erzeugte **Originale** (PNG, zugeschnittene Zwischenstände, später Nachweise als PDF). **Nicht im Repository** (steht in der `.gitignore`), nie im HTML verlinken.
- `daten/bildliste.md` – **Bildliste**: Herkunft, Bedingungen, Änderungen und Alternativtext je Bild (intern); die öffentliche Fassung ist `website/bildnachweis.html`.
- `sicherung/index.html` – unveränderte Kopie des ersten Entwurfs
- `sicherung/stand-2026-11-25-vor-import/` – Stand von `website/` und `CLAUDE.md` vor dem Produktimport
- `Claude outputs/` – Farbvergleiche und Entwurfsbilder
- `studio-leerzeile_Konzept-und-Anweisungen.md` – Projektkonzept
- `werkzeuge/vorschau-server.js` – lokaler Vorschau-Server (Hilfswerkzeug für Claude, gehört nicht zur Website)
- `.claude/launch.json` – startet den Vorschau-Server (`http://localhost:8080/website/index.html`)

Der Ordner `Logo` bleibt im Projektordner; Pfade nicht verändern. Bilder für die Website liegen in `website/bilder/`, Originale in `bilder-original/`.

**Dateinamen:** Neue Dateien klein, ohne Leerzeichen, mit Unterstrich statt Bindestrich (Wunsch des Dozenten), z. B. `produktseiten_erzeugen.js`. Bestehende Dateien bleiben unverändert.

**Produktseiten und Katalog:** Name, Farbe, SKU, Preis in Cent und Bestand stehen als data-Attribute in den Produktseiten (`data-produkt-id`, `data-name`, `data-preis-cent`, `data-seite` am Produkt; `data-sku`, `data-farbe`, `data-bestand` an jeder Farbe). Ändern sich Preise, Bestand, Texte oder Farben in `produkte.json`, die Seiten mit `node werkzeuge/produktseiten_erzeugen.js` neu erzeugen (und `shopdaten.js` nach `website/data/` kopieren).

**Neues Feld `description_einfach`** in `produkte.json` (je Produkt, direkt hinter `description_short`): Kurztext in Einfacher Sprache; das Erzeugungsskript schreibt ihn als `data-einfach` an den Kurztext der Produktseite und bricht ab, wenn er fehlt. Beim Ändern von `produkte.json` die übrige Struktur unverändert lassen; danach `shopdaten.js` neu ableiten (Kopfzeile + `window.STUDIO_CATALOG = ` + JSON) und nach `daten/import/` **und** `website/data/` schreiben, vorher/nachher vergleichen (12 Produkte, 36 Varianten, Preise, Artikelnummern, Bildzuordnungen).

**Einfache Sprache (Muster `data-einfach`):**
- Die einfache Fassung steht fest im HTML als `data-einfach="…"` am Element; `js/app.js` tauscht den Text (`window.studioSprache.anwenden`), Texte aus `js/shop.js` bekommen das Attribut beim Erzeugen.
- Nur an Elementen mit **reinem Text** (keine Links, Buttons oder Preise darin) – sonst würde Struktur zerstört; `app.js` überspringt solche Elemente.
- Preise, Namen, Zahlen, „inkl. MwSt., zzgl. Versand“, Impressum und Datenschutz bleiben unverändert.
- Schalter „Einfache Sprache“ im Kopf (`button.sprach-schalter`, `aria-pressed`, mind. 44 px, nur mit JavaScript sichtbar): **leise gestaltet** – Text in Salbeigrün mit kleinem Kippschalter (Kreis links = aus, Spur gefüllt + Kreis rechts = an), kein Kasten, kein Terrakotta; am Desktop links vom Warenkorb mit feinem Trennstrich, am Handy schmale rechtsbündige Zeile unter Menü und Warenkorb. Wahl erst nach Klick in `localStorage` (`studio-leerzeile-sprache` = „einfach“ oder „normal“), gilt auf allen Seiten, auch bei Neuladen und Zurück-Taste (`pageshow`); Ansage per `role="status"`.
- Einfache Sprache: kurze Sätze, ein Gedanke je Satz, bekannte Wörter, Fachwörter erklärt, „Sie“, „Werktage“; nichts behaupten, was ein Demo-Shop nicht tut (kein Verkauf, keine Prüfung, keine Lieferung).

## Gestaltung
- Farben mit festen Rollen:
  - Hintergrund `#FAFAF7`
  - Text und Überschriften `#161616`
  - Terrakotta `#B8441F` – **nur für Handlungen** (Buttons, Warenkorb, Links, Fokus)
  - Salbeigrün `#3D5C4B` – Labels, feine Linien, leise Texte
  - Zartes Salbei `#E7ECE5` – Flächen, Kacheln, Bildplatzhalter
- Funktions-Buttons (z. B. „In den Warenkorb“, „Zur Kollektion“): gefüllt in Terrakotta mit weißer Schrift. Nebenaktionen: umrandet in Terrakotta.
- Schriften: nur Systemschriften – Serife für Überschriften, Sans-Serif für Text und Bedienelemente. **Nichts von fremden Servern laden** (keine Schriften, Bilder, Skripte). Einzige Ausnahme: Daten aus dem eigenen Supabase-Projekt (`connect-src`); die Skripte dafür liegen lokal.
- **Content-Security-Policy** als `<meta http-equiv>` direkt nach dem color-scheme-Meta in jeder Seite: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`. Seit der Statistik erlauben **alle Seiten** in `connect-src` nur die Supabase-Adresse statt `'none'` (Produktseiten übernehmen die CSP über das Erzeugungsskript aus `impressum.html`). Keine Inline-Skripte; `'unsafe-inline'` nur für Stile (Farbpunkte `style="--farbe:…"`).
- Texte aus der Datenbank nur mit `textContent` einfügen, nie als HTML. Das HTML bleibt der Rückfall ohne JavaScript. Bis die Datenbank antwortet, ist „In den Warenkorb“ gesperrt; antwortet sie nicht, Hinweis (`role="status"`) und Button bleibt gesperrt; inaktive Produkte: Startseite und Kategorieseite blenden die Karte aus (Produktzahl der Kategorie – auf der Kategorieseite und auf den Kategoriekacheln der Startseite – zählt nur aktive Produkte; bis zur Antwort bzw. bei Ausfall die Zahl aus dem Katalog), Produktseite zeigt „derzeit nicht erhältlich“.
- Kontrast mindestens WCAG AA. Fließtext mindestens 16 px.
- Die Seite bleibt auch im dunklen Modus hell (`color-scheme: only light`): `<meta name="color-scheme" content="only light">` direkt nach dem viewport-Meta in jeder Seite (Produktseiten über `werkzeuge/produktseiten_erzeugen.js`), `color-scheme: light` in der `html`-Regel; **keine eigenen Dunkel-Farben** (kein `prefers-color-scheme: dark`).
- Preise immer in Textfarbe `#161616`, nie in Terrakotta.
- Produkt- und Kategoriebilder einheitlich 4:3 mit `object-fit: cover`, randlos: `<div class="kachelbild-rahmen"><img class="kachelbild ausschnitt-…">`. Der Rahmen vergrößert das Bild um 3 %, damit die helle 1-px-Kante der Dateien nicht sichtbar ist. Motiv darf nicht abgeschnitten werden – Ausschnitt per Klasse wählen (`ausschnitt-mitte`, `ausschnitt-leicht-links`, `ausschnitt-links`, `ausschnitt-notizbuch`, `ausschnitt-unten`; Zuordnung je Produkt in `js/shop.js`) und jeden Zuschnitt auf Desktop und Handy prüfen.

## Bilder (Regeln seit Tag 46)
- **Rechte zuerst:** Ein Bild kommt nur in den Shop, wenn Quelle, Urheber und Lizenz bekannt sind und die Lizenz kommerzielle Nutzung erlaubt. Erlaubt: eigene Fotos, Unsplash, Pexels, Pixabay (Regeln der Plattform beachten), CC0, CC BY, CC BY-SA, CC BY-ND (unverändert), KI-Bilder nach den Bedingungen des Anbieters. **Nicht:** Google-Bildersuche, fremde Websites und Social Media, Creative Commons mit NC, Unsplash+, Herstellerbilder ohne Erlaubnis.
- **Entscheidungsweg (Handout Abschnitt 4) vor jedem neuen Bild:** Quelle bekannt? Kommerziell erlaubt? Bearbeitung erlaubt? Personen erkennbar (dann Einwilligung, sonst anderes Bild)? Fremde Marken, Logos, Kunstwerke zu sehen (dann anderes Bild)? Zeigt es die Ware so, wie sie ist? Bei Zweifel: Bild nicht nutzen.
- **Bildliste und Nachweis:** Jedes Bild steht in `daten/bildliste.md` (Datei, Seiten, Quelle, Urheber, Lizenz, Bedingungen, Änderungen, Alternativtext, Abrufdatum; bei KI-Bildern zusätzlich Anbieter, Tarif, Datum der Erzeugung, damals gültige Bedingungen) **und** auf `website/bildnachweis.html`. Bilder unter CC BY brauchen den Nachweis (Titel, Urheber, Quelle, Lizenz mit Link, Hinweis auf Änderungen) auf der Seite im Shop. Neues oder geändertes Bild → beide Dateien im selben Schritt anpassen.
- **KI-Bilder kennzeichnen:** Die Produktbilder wirken fotorealistisch, deshalb sichtbar kennzeichnen: kleiner Hinweis „KI-generiert“ im Bild (CSS `::after` an `.kachelbild-rahmen`, `.seitenbild`, `.start`), Hinweis im Fuß, Hinweis unter dem Bild der Produktseite, Seite „Bildnachweis“. Herkunftsdaten (C2PA) nie absichtlich entfernen; sie gehen beim Umwandeln in WebP verloren, der sichtbare Hinweis ersetzt sie nicht und wird nie entfernt. Ein Bild darf die Ware nicht anders zeigen, als sie ist (Hinweis „Farbe kann abweichen“).
- **Format und Größe:** Fotos als WebP (Ersatz JPEG), Logos und Icons möglichst SVG oder PNG, Screenshots und Strichzeichnungen verlustfrei. Anzeigebreite etwa verdoppeln (Produktbilder rund 800–900 px breit, Startbild 1.600–2.000 px), **höchstens 300 KB je Bild**. Produktbilder einheitlich im Seitenverhältnis 4:3 bzw. 1:1 zuschneiden. Standortdaten (EXIF/GPS) aus eigenen Fotos entfernen.
- **Dateinamen:** kurz, beschreibend, klein, ohne Leerzeichen und Umlaute, mit **Unterstrich** statt Bindestrich (Wunsch des Dozenten), z. B. `fuellfederhalter_signature.webp`. Nicht `IMG_4711` oder `bild1`.
- **Einbauen:** `<img>` immer mit `width` und `height` (Platz reservieren, nichts springt) und `alt`. Bilder **unterhalb des ersten sichtbaren Bereichs** mit `loading="lazy"`, das große Bild oben (Startbild, Hauptbild der Produktseite) **nicht** verzögert laden.
- **Alternativtext:** Bedeutung statt wörtlicher Beschreibung, knapp, das Wichtigste zuerst, **ohne** „Bild von“/„Foto von“, ohne Suchbegriffe-Liste. Reine Dekoration (Hintergrund, Zierlinie, Logo-Wiederholung im Fuß) bekommt `alt=""`. Ein Bild hat überall denselben Alternativtext (Quelle: `image_alt` in `produkte.json`, Kacheln in `js/shop.js`).
- **Nur eigene Dateien:** Alle Bilder liegen im Projekt (`website/bilder/`), keine Bilder von fremden Servern.
- **Erzeugen neuer Bilder:** Originale in `bilder-original/`, fertige Bilder daraus in `website/bilder/`; Originale und Nachweis-PDFs gehören nicht ins Repository.
- Im Fußbereich jeder Seite der dezente Hinweis „Produktbilder KI-generiert · Beispielbilder; Farben können abweichen.“ (klein, Salbeigrün). Auf der Produktseite zusätzlich unter dem Bild: ein Bild für alle Farbvarianten – nie so tun, als zeige das Foto die gewählte Farbe.
- Farbwahl: gewählte Farbe mit Ring in Textfarbe (kein Terrakotta), Farbfelder mindestens 44 px, Farbname immer auch als Text.
- Desktop (ab 901 px): Kopfzeile bleibt beim Scrollen oben stehen (Demo-Hinweis scrollt weg); das Logo führt auf der Startseite nach oben, auf Unterseiten zur Startseite. Am Handy scrollt die Kopfzeile normal mit.
- Desktop first gestaltet; die Handyansicht muss ansprechend und gut bedienbar sein:
  - unter 900 px Schaltfläche „Menü“, die die Navigation auf- und zuklappt; am Desktop ist die Navigation immer offen sichtbar
  - der Warenkorb bleibt immer sichtbar
  - ohne JavaScript bleibt die Navigation sichtbar
  - Tippflächen mindestens 44 px; bei 320 px Breite kein seitliches Scrollen

## Pflicht-Inhalte
- Preise immer mit „inkl. MwSt., zzgl. Versand“.
- Versand- und Rückgabeaussagen überall gleich (Demo-Angaben, Ansprache „Sie“):
  - Versand 4,90 €, ab 50 € Warenwert versandkostenfrei (Werte wie `shop_policies_demo` im Katalog; im Warenkorb **fest in `js/shop.js`** – ändern sie sich im Katalog, dort von Hand nachziehen, ebenso 19 % MwSt.)
  - Lieferzeit 2–4 Werktage
  - 30 Tage freiwillige Rückgabe (fiktive Demo-Angabe); gesetzliche Verbraucherrechte bleiben unberührt
- Oben auf jeder Seite: „Demo-Shop: keine echten Bestellungen“.
- Impressum und Datenschutzerklärung nur als Platzhalter.
- Keine Bezahlfunktion. Keine echten Personendaten. Keine EAN/GTIN, keine echten Lieferanten.
- Bruttopreis ist führend; Netto = Brutto / 1,19 (auf 2 Stellen gerundet), MwSt. = Brutto − Netto. Kundinnen und Kunden sehen Bruttopreise.
- Kein `fetch()` lokaler Dateien: Die Seiten müssen auch per Doppelklick (`file:///`) funktionieren.

## Warenkorb
- Speicher (`localStorage`, Schlüssel `studio-leerzeile-warenkorb`) erst beim ersten Hinzufügen anlegen; ist der Warenkorb leer, den Eintrag ganz löschen (`removeItem`), nie `[]` speichern.
- Nur Artikel speichern (`sku`, `produkt_id`, `name`, `farbe`, `preis_cent`, `bestand`, `seite`, `menge`) – **keine Personendaten**, keine Eingabefelder für Namen oder Adressen. Der Warenkorb braucht keinen Katalog: Link aus `seite`, Bild aus `produkt_id`.
- `hinzufuegen(artikel, menge)` mit `artikel = { sku, produkt_id, name, farbe, preis_cent, bestand, seite }`; ungültige Werte (z. B. Preis keine ganze Zahl in Cent, `seite` nicht klein mit Unterstrich und `.html`) werden ohne Fehler abgelehnt. Produktseiten befüllen `artikel` aus ihren data-Attributen, Startseite/Kategorieseiten aus dem Katalog (Farbe, SKU, Bestand, Seite) und der Datenbank (Name, Preis).
- Geld immer in ganzen **Cent** rechnen (Warenwert, Versand, Gesamtsumme, MwSt.); Katalogpreise einmal mit `Math.round(preis * 100)` umwandeln, erst bei der Anzeige in Euro (de-DE, z. B. „114,80 €“). Einträge ohne vollständige Angaben (z. B. ältere Formate ohne `bestand`/`seite` oder mit `preis_brutto`) und unlesbare Einträge werden beim Lesen ohne Fehler verworfen.
- Menge je Artikel 1 bis 10, nie über den (Demo-)Bestand; Buttons „−“/„+“ mit verständlichem `aria-label`, Tippflächen mindestens 44 px.
- Rückmeldungen (Hinzufügen, Menge, Entfernen, Bestellung) als Statusmeldung mit `role="status"`, damit Screenreader sie vorlesen.
- Warenkorb und Kasse rechnen mit **derselben** Funktion (`summenBerechnen`) auf denselben gespeicherten Artikeln; Preise stammen aus der Datenbank (`price_cents`, beim Hinzufügen auf Startseite, Kategorieseite oder Produktseite übernommen).
- Im Warenkorb führt „Als Gast zur Kasse“ (gefüllt, Terrakotta) zu `kasse.html`; erst dort gibt es „Demo-Bestellung absenden“: nur Bestätigung (ohne die Eingaben zu wiederholen), Warenkorb leeren, Zähler 0.
- Bei `pageshow` (z. B. Zurück-Taste) Zähler, Warenkorb und Kasse neu aus dem Speicher lesen.

## Kasse: nichts speichern, keine Eingaben senden
- Kein `<form>`, kein Submit: Felder und Schaltfläche (`type="button"`) legt `js/shop.js` an; ohne JavaScript nur ein `<noscript>`-Hinweis, keine Felder.
- Enter löst nichts aus; nichts gelangt in die URL; kein eigenes `fetch`. Netzwerk **nur für Statistik-Ereignisse mit Einwilligung, nie Eingaben**: „Demo-Bestellung absenden“ sendet `purchase` (Artikel aus dem Warenkorb), nichts aus den Feldern.
- Namen, E-Mail und Anschrift **nie** speichern – nicht im Warenkorb, nicht in `localStorage`/`sessionStorage`, nicht in Cookies. Felder ohne `name`-Attribut, mit `autocomplete="off"`; nach der Demo-Bestellung und beim Verlassen (`pagehide`) leeren, bei `pageshow` frisch mit Beispieldaten aufbauen.
- Felder mit klar erfundenen Beispieldaten vorausgefüllt (Max Mustermann, …@example.com), sichtbare Labels, Hinweis „Demo: Bitte nur erfundene Angaben verwenden. Es wird nichts gespeichert und nichts gesendet.“
- Prüfung im Browser; Fehler oben als Liste mit `role="alert"` (bekommt den Fokus) und am Feld als Text „Fehler: …“ mit `aria-invalid` – nie nur über Farbe. Keine Zahlungsangaben, keine Zahlungsarten.

## Kundenkonto (Supabase Auth)
- **Registrieren:** Vorname, Nachname, E-Mail, Passwort (mindestens 8 Zeichen). Die Namen gehen als Registrierungsangaben `first_name`/`last_name` mit; das Profil legt der Trigger `on_auth_user_created` an. „Confirm email“ ist in Supabase **aus** (Kursvorgabe, Mail-Limit): Nach Erfolg ist man direkt angemeldet und landet auf `konto.html`.
- **Anmelden:** eine einzige Meldung für falsche E-Mail oder falsches Passwort („E-Mail-Adresse oder Passwort stimmen nicht. Bitte prüfen Sie Ihre Eingaben.“) – nie verraten, ob eine Adresse existiert. Registrieren mit vergebener Adresse: neutrale Meldung „Die Registrierung war nicht möglich. Bitte prüfen Sie Ihre Angaben oder melden Sie sich an.“
- **Bekannte Einschränkung:** Ohne Bestätigungs-Mail ist trotzdem erkennbar, ob eine Adresse existiert (eine neue Adresse führt direkt ins Konto, eine vergebene nicht).
- **Mein Konto:** Name (aus `profiles`, eigenes Profil) und E-Mail (aus dem Login), nur mit `textContent`; E-Mail ändern (`updateUser`; ist in Supabase eine Bestätigung eingestellt, gilt die alte Adresse bis zum Klick auf den Link); „Abmelden“ meldet nur diesen Browser ab (`scope: 'local'`).
- **Liefer- und Rechnungsadresse (Mein Konto):** Felder „Straße und Hausnummer“, „Postleitzahl“, „Ort“ aus der eigenen Profilzeile (`street`, `postal_code`, `city`), „Adresse speichern“ schreibt sie dorthin (Recht und Zeilenregel gibt es in `schema.sql`, am SQL ändert sich nichts). Prüfung: PLZ genau 5 Ziffern, Straße und Ort 2 bis 100 Zeichen; alle drei Felder oder keines (alle leer = Adresse löschen, gespeichert als leer/`null`). Hinweis im Formular „Übungs-Shop: Bitte tragen Sie nur eine erfundene Adresse ein.“; `autocomplete="off"`, damit der Browser keine echte Adresse einsetzt. Nach dem Speichern: `update(…).eq('id', eigene ID).select('id')` muss genau **eine** Zeile liefern, danach neu lesen und vergleichen – sonst „Die Adresse wurde nicht gespeichert. …“. Die Adresse steht nur in der Datenbank, nie im Browser-Speicher. Die Admin-Seite zeigt bei „Ort“ den gespeicherten Ort.
- **Passwort:** nur im Eingabefeld, einmal an Supabase übergeben; nie speichern, nie ausgeben, nie in die Konsole schreiben. Feld nach dem Absenden und beim Verlassen (`pagehide`) leeren. Hinweis „Übungs-Shop: Bitte verwenden Sie ein Passwort, das Sie sonst nirgends nutzen.“
- **Formulare:** `<form>` (für Passwort-Manager und Enter), Absenden mit `preventDefault` abgefangen; Felder ohne `name`-Attribut, CSP `form-action 'none'` – nichts gelangt in die URL. `autocomplete`: `email`, `given-name`, `family-name`, `current-password`, `new-password`. Fehler wie in der Kasse (`role="alert"`, „Fehler: …“, `aria-invalid`), Fehlermeldungen auf Deutsch.
- **Gespeicherte Anmeldung (Ausnahme im `localStorage`):** `js/datenbank.js` nutzt `persistSession: true` (+ `autoRefreshToken`, `detectSessionInUrl`, `flowType: 'pkce'`). Supabase speichert den Eintrag `sb-<projekt>-auth-token` (Zugangsschlüssel ca. 1 Stunde, Erneuerungsschlüssel, Nutzerdaten mit ID, E-Mail, Vor- und Nachname). Das ist die **einzige** erlaubte Ausnahme für Personendaten im Browser; „Abmelden“ löscht sie. Warenkorb und Kasse speichern weiterhin keine Personendaten.
- **Menü:** letzter Punkt der Hauptnavigation `<a class="konto-link" href="anmelden.html">Anmelden</a>` in allen Seiten (Produktseiten über das Erzeugungsskript aus `impressum.html`). `js/app.js` (`studioKontoMenue`) prüft nur, **ob** ein `sb-…-auth-token` existiert, liest ihn nicht und sendet nichts, und macht daraus „Mein Konto“ → `konto.html`.
- **CSP:** alle Seiten erlauben in `connect-src` die Supabase-Adresse (Daten, Anmeldung, Statistik).
- Testkonten registriert die Betreiberin selbst im Browser; Claude legt keine Konten an und schreibt keine echten E-Mail-Adressen in Dateien oder in den Chat.

## Admin-Seite (`admin.html`, `js/admin.js`)
- **Nicht auffindbar:** kein Menüpunkt, kein Link von anderen Seiten, `<meta name="robots" content="noindex, nofollow">` (direkt nach der CSP). Kopf und Fuß wie auf allen Seiten.
- **Zugriff:** zuerst `getUser()` (prüft die Anmeldung beim Server), dann die eigene Rolle aus `profiles`. Erst bei `role = 'admin'` werden Produkte und Kundenkonten geladen; sonst (nicht angemeldet, Kunde, Fehler, keine Antwort) nur „Kein Zugriff“. Das ist nur Bedienung – **der echte Schutz sind die Zeilenregeln** in der Datenbank (`supabase/schema.sql`, `is_admin()`).
- **Produkte:** alle (auch inaktive) mit Name, Preis und „Im Shop“ (`active`) zum Ändern; jede Karte hat ihr eigenes „Speichern“, ein Speichern ändert genau eine Zeile. Nichts wird gelöscht; aus dem Shop nehmen nur über „Im Shop“.
- **Preis:** Anzeige und Eingabe in Euro (z. B. „59,90“, Punkt wird als Komma gelesen), gespeichert in Cent (`price_cents`), Umrechnung ohne Kommazahl-Rechnung. Erlaubt: nur Ziffern, höchstens 2 Nachkommastellen, 0,01 € bis 999,99 €; abgelehnt: leer, negativ, 0, Buchstaben, Tausenderpunkt. **Name:** 2 bis 100 Zeichen.
- **Nach jedem Speichern prüfen:** `update(…).eq('id', …).select('id')` muss genau **eine** Zeile zurückgeben, danach die Zeile neu lesen (`select`) und Name, Preis und `active` mit der Eingabe vergleichen. Nur dann „Gespeichert: …“; sonst Fehlermeldung „Die Änderung wurde nicht gespeichert. …“ (auch wenn die Zeilenregeln still 0 Zeilen liefern).
- **Kundenkonten:** Name, Ort, Rolle aus `profiles` – nur ansehen, keine Eingabefelder. Die Rolle ist über die Website nicht änderbar (Admin-Konten nur über `supabase/admin.sql` im SQL Editor). Keine E-Mail-Adressen (stehen nicht in `profiles`).
- Texte aus der Datenbank nur mit `textContent`; Fehler wie in der Kasse (`role="alert"`, „Fehler: …“, `aria-invalid`), Meldungen je Karte mit `role="status"`; Karten untereinander (kein seitliches Scrollen bei 320 px), Tippflächen mindestens 44 px.
- **CSP:** `connect-src` nur mit der Supabase-Adresse, sonst wie alle Seiten. Lädt kein `statistik.js` (kein Banner, sendet nichts; der Fußlink „Datenschutz-Einstellungen“ bleibt dort verborgen).
- **Reiter** Produkte · Kundenkonten · Statistik (`role="tablist"`, Pfeiltasten, Pos1, Ende; gewählter Reiter mit Linie in Textfarbe).
- **Statistik-Reiter:** lädt beim ersten Öffnen die Ansichten `statistik_ueberblick`, `statistik_produkte`, `statistik_tage`, `statistik_ausstieg` (letzte 30 Tage), Schaltfläche „Neu laden“. Zeigt Kennzahlen (Besuche, Warenkorb-Quote, Bestellquote, Abbruch im Warenkorb), Trichter mit vier Stufen (Besuche → In den Warenkorb gelegt → Warenkorb angesehen → Demo-Bestellung; Besuche je Stufe, Anteil jeweils an allen Besuchen, Balken nur Zierde in Salbei; „Besuche mit Produktansicht“ steht nicht im Trichter, sondern als eigene Kachel bei den Kennzahlen, weil man auch ohne Produktseite in den Warenkorb legen kann), je Produkt als Karten, je Tag und Ausstiegsseiten als Tabellen (scrollen nur in ihrem Rahmen). **Quoten immer anzeigen**, bei weniger als 10 Besuchen (je Produkt: 10 Ansichten) „(zu wenige Daten)“ daneben. Texte nur mit `textContent`.
- **„Alle Statistikdaten löschen“:** Rückfrage in zwei Schritten („Ja, endgültig löschen“ / „Abbrechen“, Fokus auf die Frage); löschen mit `delete().gte('id', 0)` (Supabase verlangt eine Bedingung), danach **nachzählen** (`count: 'exact', head: true`). „Gelöscht: …“ nur bei 0 Zeilen; sonst Fehlermeldung mit der Restzahl (`role="alert"`). „Abbrechen“ löscht nichts.
- **Admin-Merker:** nach bestätigter Rolle `localStorage` `studio-leerzeile-admin` = „ja“ (dann sendet `statistik.js` nichts); ohne Admin-Rolle gelöscht, ebenso in `js/konto.js` beim Abmelden und bei jeder neuen Anmeldung/Registrierung.
- **Achtung Datenquelle:** Änderungen über die Admin-Seite stehen nur in der Datenbank. Rückfall-HTML der Produktseiten, `produkte.json` und `shopdaten.js` bleiben beim alten Stand (sichtbar nur, wenn die Datenbank nicht antwortet). Der Seed (`on conflict do nothing`) überschreibt Admin-Änderungen nicht.

## Statistik und Einwilligung (`js/statistik.js`, Tabelle `events`)
- **Grundlage:** `implementierungsplan.md`, `datenmodell.md` (Tabelle `events`), `supabase/statistik.sql`. Änderungen am Datenmodell zuerst in `datenmodell.md`.
- **Gesendet wird nur, wenn alles zutrifft:** Einwilligung „ja“; Seite über `https://` oder `http://localhost`/`127.0.0.1` (nie `file:///` – dort stünde der Windows-Ordner im Pfad); kein Admin-Merker (`studio-leerzeile-admin`). Vor der Entscheidung und nach „Ablehnen“ wird nichts gesendet.
- **Einwilligung** nur im Browser: `localStorage` `studio-leerzeile-statistik` = „ja“ oder „nein“, **nie in der Datenbank**. **Sitzungs-ID:** `crypto.randomUUID()` in `sessionStorage` `studio-leerzeile-sitzung`, erst nach „Annehmen“ angelegt; „Ablehnen“ löscht sie sofort.
- **Ereignisse** (feste Namen, Felder wie in `datenmodell.md`; alle anderen leer):
  - `page_view` (`page`) – einmal je geladener Seite, und direkt nach „Annehmen“ für die aktuelle Seite; nicht auf `admin.html`
  - `view_item` (`page`, `item_id`) – Produktseiten
  - `add_to_cart` (`item_id`, `item_variant`, `quantity`, `value_cents`) – in `hinzufuegen()` (Startseite, Kategorie, Produktseite), nur wenn wirklich etwas dazukam
  - `remove_from_cart` (dieselben Felder, `quantity` = entfernte Stückzahl) – „−“, kleinere Menge oder „Entfernen“ im Warenkorb
  - `view_cart` (`page`, `value_cents` = Warenwert) – einmal beim Laden von `warenkorb.html`, nur wenn er nicht leer ist
  - `purchase` – nach „Demo-Bestellung absenden“ eine Zeile je Artikel mit gemeinsamer `transaction_id` `demo-<uuid>`
  - `item_id` = Produkt-ID (z. B. `ST-SCH-001`), `item_variant` = SKU (beginnt mit `item_id` + „-“); Geld in Cent
- **`page`:** nur der Pfad ab `/website/` (auf GitHub Pages fällt `/studio_leerzeile` davor weg), ohne `?` und `#`, klein, höchstens 200 Zeichen.
- **Nie gesendet:** Namen, E-Mail, Anschrift, Konto-ID, Eingaben aus Feldern, Parameter der Adresse, `document.referrer`, Produktnamen. `statistik.js` prüft jedes Feld wie die Prüfregeln der Datenbank und verwirft ungültige Ereignisse ganz.
- **Senden:** `studioDatenbank.ereignisse(zeilen)` – `insert` **ohne** `.select()` (Besucher dürfen `events` nicht lesen), 6 s Wartezeit, kein erneuter Versuch, Fehler still ignorieren: Der Shop funktioniert immer weiter. Mehrere Ereignisse (z. B. `purchase`) in einer Anfrage.
- **Banner:** auf allen Seiten außer `admin.html`, solange keine Wahl getroffen ist; Region mit Überschrift „Statistik im Demo-Shop“, Text nennt Zweck, Dauer (höchstens 30 Tage), „nur wir sehen es“ und verlinkt `datenschutz.html#statistik`. Schaltflächen „Ablehnen“ und „Annehmen“ **gleichwertig** (beide umrandet in Terrakotta, gleich groß, mind. 44 px). Ab 601 px unten (`position: sticky`, verdeckt am Seitenende nichts), am Handy oben im Seitenfluss (sonst verdeckt er über die Hälfte des Bildschirms). Rückmeldung per `role="status"`. **Keine Einfache Sprache** (kein `data-einfach`).
- **Fußlink „Datenschutz-Einstellungen“:** in allen Seiten in der Spalte „Rechtliches“ als `<li hidden><button class="datenschutz-einstellungen" type="button">` (sieht aus wie die Links daneben, nur mit JavaScript sichtbar); öffnet den Banner wieder, Fokus auf seine Überschrift, nach der Wahl zurück auf den Fußlink. Produktseiten über das Erzeugungsskript aus `impressum.html`.
- **Skripte** auf allen Seiten außer `admin.html`: `js/lib/supabase.js`, `js/supabase_config.js`, `js/datenbank.js`, `js/statistik.js`, dann `js/shop.js` (das Erzeugungsskript prüft diese Reihenfolge in `impressum.html`).
- **Datenbank:** Besucher und Kunden dürfen nur anlegen (nur die erlaubten Spalten; `id` und `occurred_at` setzt die Datenbank); der Admin darf lesen und löschen und nichts anlegen (`not is_admin()`); ändern darf niemand. Löschen nach 30 Tagen täglich per `pg_cron`.
- **Bekannte Grenzen:** Mit dem Publishable Key kann jeder Ereignisse einfügen, auch gefälschte – Prüfregeln und Mengengrenzen begrenzen das, verhindern es nicht. Supabase protokolliert technisch IP-Adressen der Anfragen (steht in der Datenschutzerklärung). Mehrere Tabs = mehrere Besuche. Ereignisse aus der Vorschau (`localhost`) landen in derselben Tabelle (der Admin kann sie löschen). Meldet sich ein Admin an und surft im Shop, bevor er `admin.html` öffnet, lehnt die Datenbank seine Ereignisse ab (still).
- **Tests nur ohne echte Daten:** In der Vorschau `studioDatenbank.ereignisse` durch eine Attrappe ersetzen; nichts in die echte Tabelle schreiben oder dort löschen.

## Bedienbarkeit
- Tippflächen mindestens 44 × 44 px für Schaltflächen, Schalter, Menü und Navigation (auch am Desktop; Navigationslinks über eine unsichtbare Fläche `::after`, damit das Aussehen bleibt). Links innerhalb von Fließtext sind ausgenommen.
- Fokusmarkierung bei Tastaturbedienung immer sichtbar (2 px Terrakotta).
- Kopf am Desktop: Logo · Navigation · Gruppe „Einfache Sprache“ + Warenkorb; zwischen 901 und 1560 px steht die Navigation zentriert in einer zweiten Zeile (Grenze seit dem fünften Menüpunkt „Anmelden“).
- Schlüssel: Der Supabase **Publishable Key** (`sb_publishable_…`) und die Project URL dürfen in die Website (`js/supabase_config.js`) und ins Repository – sie erlauben nur, was die Zeilenrechte zulassen. Der **Secret Key** (`sb_secret_…`, `service_role`) und Passwörter kommen **nie** in Code, Chat oder Repository; wird einer gebraucht, nur in `.env` (steht in der `.gitignore`).
- Kundinnen und Kunden mit „Sie“ ansprechen; Ton warm, ruhig, hochwertig, kurz.

## Arbeitsweise
- Auf Deutsch antworten.
- Vor Änderungen erst einen Plan zeigen; Änderungen danach kurz erklären.
- Änderungen am Datenmodell zuerst in `datenmodell.md`.
- Git und GitHub nur auf meine Ansage: Commit und Push nur, wenn ich darum bitte (ebenso Branches); vorher alle Dateien auf Passwörter, Schlüssel und echte persönliche Daten prüfen.
- Repository: `TaschaRa/studio_leerzeile` auf GitHub, **öffentlich** (für GitHub Pages), Branch `main`. Git-Identität nur für dieses Projekt: TaschaRa mit anonymer noreply-Adresse.
