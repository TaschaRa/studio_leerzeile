# studio.leerzeile – Demo-Shop (Abschlussprojekt)

> **Demo-Shop im Rahmen einer Weiterbildung.** Es gibt keine echten Bestellungen und keine Bezahlung.
> Alle Produkte, Preise, Firmen- und Kundendaten sind erfunden. Die Rechtstexte sind eine Übung und
> **keine Rechtsberatung**; Betreiberangaben stehen dort als Platzhalter in eckigen Klammern.

![Startseite des Demo-Shops](doku/screenshots/startseite.png)

## Idee und Zielgruppe

studio.leerzeile ist eine kleine, ruhige Papeterie: Schreibgeräte, Notizbücher, Ordnen und Geschenksets –
12 Produkte in 4 Kategorien mit je 3 Farben (36 Varianten). Zielgruppe sind Menschen, die gern mit der Hand
schreiben und schlichte, hochwertige Dinge für den Schreibtisch suchen.

Das Projekt zeigt, wie ein kleiner Shop mit Datenbank, Kundenkonto, Statistik und KI-Produktberater gebaut
werden kann – datensparsam, barrierearm und mit klaren Regeln für die Arbeit mit einem KI-Coding-Assistenten.

## Live

- **Shop:** <https://taschara.github.io/studio_leerzeile/>
- **Datenmodell (Übersichtsseite):** <https://taschara.github.io/studio_leerzeile/datenmodell_seite/>

## Funktionen

| Funktion | Was sie tut | Wo im Code |
|---|---|---|
| Shop | Startseite, 4 Kategorieseiten, 12 Produktseiten. Name, Preis und Kurztext kommen aus der Datenbank; ohne Antwort bleibt das HTML als Rückfall | `website/`, `js/shop.js`, `werkzeuge/produktseiten_erzeugen.js` |
| Variantenbilder | Bei Farbwahl wechselt das Produktbild ohne Neuladen; Hinweis unter dem Bild, dass die Farbe digital umgefärbt wurde | `js/shop.js` |
| Warenkorb | Nur im Browser gespeichert, nur Artikel (keine Personendaten), Rechnen in ganzen Cent, Versand ab 50 € frei | `js/shop.js` |
| Kasse ohne Bezahlung | Drei Schritte (Angaben → Prüfen → Fertig), Prüfung der Eingaben, Demo-Bestellnummer; nichts wird gespeichert oder gesendet. Bestellungen werden bewusst nicht gespeichert (Demo, keine Personendaten); die Tabellen orders/order_items sind vorbereitet | `kasse.html`, `js/shop.js` |
| Kundenkonto | Registrieren, Anmelden, Mein Konto (Name, E-Mail ändern, Adresse speichern, Abmelden) | `js/konto.js` |
| Admin-Seite | Produkte (Name, Preis, „Im Shop“) ändern; jedes Speichern wird nachgelesen und verglichen | `admin.html`, `js/admin.js` |
| Statistik mit Einwilligung | Banner mit gleichwertigen Knöpfen; gezählt wird nur nach „Annehmen“, ohne Personenbezug, 30 Tage | `js/statistik.js`, `supabase/statistik.sql` |
| KI-Produktberater | Chatfenster auf allen Kundenseiten; Claude beantwortet Fragen zu Produkten, Geschenken und Versand – mit **Kostenbremse**: höchstens 10 Fragen je Minute und Gespräch, 100 Antworten pro Stunde insgesamt, Standardmodell Haiku, Budget-Anzeige | `js/chatbot.js`, `supabase/functions/chat/index.ts` |
| Kontaktformular | Erscheint im Chat, wenn ein Mensch gebraucht wird; mit Mengengrenzen, ohne E-Mail-Versand | `js/chatbot.js`, Edge Function |
| Admin-Dashboard | Reiter „Statistik“ (Kennzahlen, Trichter, Produkte, Tage) und „Chatbot“ (Kosten, Hochrechnung, Tokens, Modellwahl, Kontaktanfragen mit Antwortvorschlag) | `js/admin.js` |
| Mini-CMS im Admin-Bereich | FAQ und Aktionsbanner anlegen, als Entwurf speichern, veröffentlichen, zurückziehen; Änderungsprotokoll mit Verlauf | `js/admin.js`, `js/inhalte.js`, `supabase/cms.sql` |
| Rechtstexte | Datenschutzerklärung nach Art. 13 DSGVO (mit Einfacher Sprache), Impressum nach § 5 DDG, Bildnachweis | `datenschutz.html`, `impressum.html`, `bildnachweis.html` |

| | |
|---|---|
| ![Produktseite mit Farbwahl](doku/screenshots/produktseite_farbwahl.png) | ![Warenkorb mit zwei Artikeln](doku/screenshots/warenkorb.png) |
| Produktseite: Farbe Terrakotta gewählt, Variantenbild mit Hinweis | Warenkorb mit Summen, „inkl. MwSt., zzgl. Versand“ |
| ![Kasse, Schritt Prüfen](doku/screenshots/kasse_pruefen.png) | ![Kasse, Schritt Fertig](doku/screenshots/kasse_fertig.png) |
| Kasse „Prüfen“ mit erfundenen Beispieldaten | Kasse „Fertig“ mit Demo-Bestellnummer |
| ![Chat mit Antwort des Produktberaters](doku/screenshots/chatbot_antwort.png) | ![Kontaktformular im Chat](doku/screenshots/chatbot_kontaktformular.png) |
| Produktberater auf der Live-Seite | Kontaktformular im Chat (Testdarstellung: Antwort nachgestellt, Angaben erfunden) |
| ![Admin: Produkte](doku/screenshots/admin_produkte.png) | ![Admin: Statistik](doku/screenshots/admin_statistik.png) |
| Admin-Reiter „Produkte“ | Admin-Reiter „Statistik“ |
| ![Admin: Wahl des Modells für den Chatbot](doku/screenshots/admin_chatbot.png) | ![Admin: Kosten und Budget des Chatbots](doku/screenshots/admin_chatbot_kosten.png) |
| Wahl des Modells | Kosten und Budget des Chatbots (Hochrechnung bis Monatsende) |
| ![Startseite mit Aktionsbanner](doku/screenshots/startseite_banner.png) | ![Admin: FAQ-Eintrag mit Verlauf](doku/screenshots/admin_inhalte.png) |
| Startseite mit Aktionsbanner | Admin-Reiter „Inhalte“: FAQ-Eintrag mit Verlauf |

## Technik

- **GitHub Pages:** statische Seiten (HTML, CSS, JavaScript ohne Build-Schritt). Die Seiten funktionieren auch
  per Doppelklick; Daten, Anmeldung, Statistik und Chat brauchen die Website.
- **Supabase** (Region Frankfurt): PostgreSQL-Datenbank, Anmeldung (Supabase Auth), Zeilenregeln (RLS),
  tägliche Zeitaufträge (`pg_cron`) zum Löschen und Anonymisieren.
- **Edge Function `chat`** (Deno, bei Supabase): prüft Herkunft, Eingabe, persönliche Daten und Grenzen,
  liest die aktiven Produkte, fragt Claude und schreibt ein Protokoll ohne Personenbezug.
- **Claude-API** (Anthropic): Modelle Haiku 5.5 (Standard) und Sonnet 5.5, Prompt-Caching,
  Antwortformat als JSON-Schema (`antwort`, `aktion`).
- Keine Bibliotheken, Schriften oder Bilder von fremden Servern; supabase-js liegt lokal im Projekt.

```
Browser ──(Publishable Key, RLS)──▶ Supabase-Datenbank
   │
   └──▶ Edge Function „chat“ ──(Secret ANTHROPIC_API_KEY)──▶ Claude-API
              │
              └──▶ chat_protokoll / kontaktanfragen
```

## Datenmodell

Tabellen für Kategorien, Produkte und Varianten, Profile (Kundenkonten mit Rolle), Statistik-Ereignisse
(`events`), Chat-Protokoll, Chatbot-Einstellung und Kontaktanfragen. Jede Tabelle ist mit Spalten, Regeln,
Beispielwerten, Rechten und Entscheidungen beschrieben in [`datenmodell.md`](datenmodell.md); daraus wird die
[Übersichtsseite](datenmodell_seite/index.html) erzeugt. Die SQL-Dateien liegen in [`supabase/`](supabase/).

## Sicherheit

- **Rollen:** Besucher, Kunde, Admin. Die Admin-Seite prüft die Rolle nur für die Bedienung –
  **der echte Schutz sind die Zeilenregeln (RLS)** in der Datenbank (`is_admin()`).
- **Rechte so knapp wie möglich:** Besucher dürfen Statistik-Ereignisse nur anlegen, nie lesen; der Admin
  liest beim Chat-Protokoll nur Zahlen-Spalten, nie Fragen und Antworten; Kontaktanfragen legt nur die Edge
  Function an, der Admin darf nur den Status ändern.
- **Content-Security-Policy** auf jeder Seite: Skripte nur vom eigenen Server, Verbindungen nur zur eigenen
  Supabase-Adresse, keine Formular-Ziele.
- **Schlüssel:** Im Code steht nur der öffentliche Publishable Key. Der Claude-Schlüssel und der
  Service-Role-Schlüssel stehen nur als Secret bei der Edge Function, nie im Repository.
- **Mengengrenzen** gegen Missbrauch und Kosten (Statistik, Chat, Kontaktformular).
- **Mini-CMS:** Zeilenregeln in der Datenbank – Besucher sehen nur veröffentlichte Inhalte, nur der Admin legt an,
  ändert und löscht. Inhalte erscheinen nur als Text (Schutz vor XSS, mit Script-Code getestet). Das
  Änderungsprotokoll schreibt nur ein Trigger; über die Website kann es niemand ändern oder löschen.
- Texte aus der Datenbank und vom Modell werden nur als Text eingefügt, nie als HTML.
- **Regeln für Claude Code:** [`CLAUDE.md`](CLAUDE.md) legt fest, was der KI-Assistent darf und wie er
  arbeitet – z. B. keine Schlüssel in Dateien, keine echten Personendaten, Plan vor jeder Änderung,
  Commit nur auf Ansage.

## Datenschutz

- Keine Cookies, keine Werbung, keine Analyse-Dienste anderer Anbieter.
- Statistik nur nach Einwilligung, ohne IP-Adresse und ohne Personenbezug; Löschen nach 30 Tagen.
- Chat: persönliche Daten (E-Mail, Telefon, IBAN) werden erkannt und nicht an die KI gesendet; das Protokoll
  wird nach 30 Tagen vom Gespräch gelöst, übrig bleiben nur Zahlen.
- Warenkorb und Kasse speichern keine Personendaten; die einzige Ausnahme im Browser ist die Anmeldung.
- Mini-CMS: Änderungen werden mit der Konto-ID des Admins protokolliert und nach 12 Monaten automatisch gelöscht.
- Ausführlich in der [Datenschutzerklärung](website/datenschutz.html).

| | |
|---|---|
| ![Statistik-Banner](doku/screenshots/statistik_banner.png) | ![Widerspruchsrecht als hervorgehobener Kasten](doku/screenshots/datenschutz_widerspruch.png) |
| Einwilligung: „Ablehnen“ und „Annehmen“ gleichwertig | Widerspruchsrecht in der Datenschutzerklärung |

## Barrierefreiheit

- Kontrast mindestens WCAG AA, Fließtext mindestens 16 px, Farben mit festen Rollen.
- Vollständig mit der Tastatur bedienbar, Fokus immer sichtbar, Tippflächen mindestens 44 px.
- Fehler in Formularen mit Text („Fehler: …“), Fokus auf das erste fehlerhafte Feld, nie nur über Farbe.
- Statusmeldungen für Screenreader (`role="status"`).
- Handy-Ansicht ab 320 px Breite ohne seitliches Scrollen.
- **Einfache Sprache** per Schalter im Kopf, auf allen Kundenseiten.

| | |
|---|---|
| ![Normale und Einfache Sprache nebeneinander](doku/screenshots/einfache_sprache.png) | ![Produktseite bei 320 px Breite](doku/screenshots/handy_320.png) |
| Normale und Einfache Sprache | Handy-Ansicht bei 320 px |

## Qualität (PageSpeed Insights)

| | Leistung | Barrierefreiheit | Best Practices | SEO |
|---|---|---|---|---|
| Handy | 100 | 100 | 100 | 100 |
| Desktop | 100 | 100 | 100 | 100 |

Gemessen mit PageSpeed Insights (Lighthouse), Startseite, am 14.12.2026. Der Score prüft Technik, nicht das Ranking.

Verbessert: Das Logo hat jetzt `width` und `height`; Statistik-Banner und Aktionsbanner erscheinen ohne Layout-Verschiebung. Damit sank der Cumulative Layout Shift am Handy von 0,366 auf 0 (in der Vorschau gemessen); Leistung am Handy von 82 auf 100.
## Tests

Getestet wurde nach Prüflisten, zuerst in der lokalen Vorschau (mit Attrappen statt echter Datenbank bzw.
KI), danach von der Betreiberin mit echten Konten und Fragen:

- [`chatbot_pruefliste.md`](chatbot_pruefliste.md) – Chatbot, Testfragen, Kontaktformular, Dashboard, Variantenbilder
- [`rechtstexte_pruefliste.md`](rechtstexte_pruefliste.md) – Datenschutzerklärung, Impressum, Fußzeile, Registrierung
- [`cms_pruefliste.md`](cms_pruefliste.md) – Mini-CMS (SQL, Shop, Admin-Reiter „Inhalte“) und
  [`supabase/cms_gegenprobe.sql`](supabase/cms_gegenprobe.sql) – Gegenprobe der Rechte als Besucher, Kunde und Admin
- [`implementierungsplan.md`](implementierungsplan.md) – Messplan und Tests der Statistik

## Arbeitsweise

- Entwickelt auf dem Branch `develop`; veröffentlicht wird über `main` (nur Fast-Forward, nie `force`),
  GitHub Pages baut automatisch.
- Umgesetzt mit **Claude Code** nach festem Ablauf: Plan zeigen → Freigabe → Umsetzung → Prüfung in der
  Vorschau → Sicherheitsprüfung aller Dateien → Commit nur auf Ansage.
- Änderungen am Datenmodell immer zuerst in `datenmodell.md`; neue Dienste oder Daten immer zusammen mit der
  Datenschutzerklärung.

## Projektstruktur

```
index.html                  Einstieg für GitHub Pages (Weiterleitung)
website/                    der Shop (Seiten, css/, js/, bilder/, produkte/)
supabase/                   SQL (Tabellen, Rechte, Zeitaufträge) und Edge Function chat
daten/                      Katalog (produkte.json), Bildliste
datenmodell.md              Datenmodell (Quelle der Übersichtsseite)
datenmodell_seite/          erzeugte Übersichtsseite
werkzeuge/                  Erzeugungsskripte und Vorschau-Server
doku/screenshots/           Bilder für diese README
doku/ab_test_konzept.md     Konzept für den A/B-Test (nicht durchgeführt)
CLAUDE.md                   Regeln für Claude Code
```

## A/B-Test (Konzept)

Ein A/B-Test ist geplant, aber nicht durchgeführt: Der Demo-Shop hat zu wenige Besucher für ein belastbares Ergebnis. Getestet würde, ob der Hinweis „ab 50 € versandkostenfrei“ direkt beim Preis auf den Produktseiten die Warenkorb-Quote je Sitzung erhöht; die Bestellquote (Demo-Bestellungen) dient als Leitplanke. Teilnehmen würden nur Besucherinnen und Besucher, die der Statistik zugestimmt haben, zufällig 50 zu 50 verteilt; gemessen wird mit den vorhandenen Ereignissen in der Tabelle `events`. Hypothese, Aufbau, Stichprobengröße, Datenqualität und Entscheidungsregeln stehen in [doku/ab_test_konzept.md](doku/ab_test_konzept.md).

## Offene Punkte

- Bestellungen werden bewusst nicht gespeichert (Demo, keine Personendaten); die Tabellen orders/order_items sind vorbereitet
- Platzhalter in Impressum und Datenschutzerklärung (Betreiber, Datenschutzbeauftragter, Aufsichtsbehörde)
- Aufbewahrungsfrist des Anmeldeprotokolls festlegen
- Auftragsverarbeitungsverträge mit Supabase und Anthropic für einen echten Betrieb
- AGB fehlen (Platzhalter in der Fußzeile)
- Bekannte Grenzen: Statistik-Ereignisse und Chat-Anfragen lassen sich mit dem öffentlichen Schlüssel fälschen
  (Mengengrenzen begrenzen das); die Erkennung persönlicher Daten im Chat arbeitet mit Mustern

## Reflexion

Am meisten stolz bin ich auf das Design von studio.leerzeile und darauf, dass der Shop mit Datenbank und Chatbot wirklich funktioniert. Schwierig war für mich, dass ich nachmittags nicht am Unterricht teilnehmen konnte. Die Aufgaben habe ich deshalb neben meinem Beruf erarbeitet. Über KI habe ich gelernt: Mit ihr kann ich Dinge umsetzen, die ich allein nicht hätte programmieren können. Verstehen und prüfen muss ich sie trotzdem selbst. Als Nächstes möchte ich die Bestellungen in der Datenbank speichern, mit einer Übersicht im Admin-Bereich und unter „Mein Konto“. Außerdem fehlen im Shop noch Suche und Filter. Sobald genug Besucher da sind, möchte ich den A/B-Test tatsächlich durchführen.

## Bilder und Lizenzen

Alle Produkt- und Seitenbilder sind KI-generiert und im Shop gekennzeichnet; Herkunft und Bearbeitung stehen
im [Bildnachweis](website/bildnachweis.html). supabase-js steht unter der MIT-Lizenz
(`website/js/lib/supabase_lizenz.txt`).
