# A/B-Test-Konzept: Hinweis „ab 50 € versandkostenfrei“ beim Preis

**Status: Konzept, nicht durchgeführt.** Der Demo-Shop hat zu wenige Besucher für ein belastbares Ergebnis.
Die Gliederung folgt dem Testbericht aus dem Kurs (Tag 51, Folie 22). Alle Zahlen in diesem Dokument sind
**Annahmen** und als solche gekennzeichnet; echte Werte gibt es erst, wenn der Test läuft.

Stand: 13.12.2026

## Ausgangslage

- Der Shop zählt mit Einwilligung bereits Ereignisse in der Tabelle `events` (`page_view`, `view_item`,
  `add_to_cart`, `remove_from_cart`, `view_cart`, `purchase`) und zeigt die Quoten im Admin-Reiter „Statistik“.
- Die Versandregel ist im ganzen Shop gleich: Versand 4,90 €, **ab 50 € Warenwert versandkostenfrei**
  (in `js/shop.js` als `VERSANDFREI_AB_CENT = 5000`). Auf den Produktseiten steht beim Preis heute nur
  „inkl. MwSt., zzgl. Versand“; die Grenze von 50 € erfährt man erst im Warenkorb, in der FAQ oder im Fuß.
- Das Projektkonzept (§ 8) plante einen Test des Startbereichs (A: emotionales Lifestyle-Foto, B: produktorientierte
  Ansprache); getestet werden soll hier stattdessen der Versandhinweis, weil er ohne neue Bilder und ohne neues
  Layout auskommt und sich direkt mit den vorhandenen Ereignissen messen lässt.

## 1. Hypothese

> **Wenn** wir auf den Produktseiten beim Preis den Hinweis „ab 50 € versandkostenfrei“ zeigen
> (für Besucherinnen und Besucher, die der Statistik zugestimmt haben),
> **steigt** die Warenkorb-Quote je Sitzung von [heute: *Annahme 10 %*] auf mindestens [Ziel: *Annahme 13 %*],
> **weil** die Versandkosten früher sichtbar werden und die Grenze von 50 € einen Anreiz gibt, einen Artikel
> (oder einen zweiten) in den Warenkorb zu legen.

- **Woher der Ist-Wert käme:** Admin-Reiter „Statistik“, Kachel „Warenkorb-Quote“ (Ansicht `statistik_ueberblick`,
  Spalte `warenkorb_quote_prozent`), über mindestens zwei Wochen vor dem Test gemessen. Die 10 % sind nur ein
  Platzhalter für die Rechnung unten.
- **Ziel:** + 3 Prozentpunkte gilt als kleinster Unterschied, der sich lohnen würde (Annahme).

## 2. Aufbau

### Varianten

| Variante | Was die Besucherin sieht |
|---|---|
| **A (Kontrolle)** | Produktseite wie heute: Preis, darunter „inkl. MwSt., zzgl. Versand“ |
| **B (Test)** | wie A, zusätzlich direkt unter dem Preis: „Ab 50 € versandkostenfrei“ (klein, Salbeigrün, kein Terrakotta – es ist ein Hinweis, keine Handlung) |

Nur Angaben, die im Shop stimmen: Die 50 € entsprechen `VERSANDFREI_AB_CENT`; ändert sich der Wert, ändert sich
der Hinweis mit. Alles andere (Bild, Texte, Button, Warenkorb) bleibt gleich – es wird **genau eine** Sache geändert.

### Zielgruppe

- Nur Besuche **nach „Annehmen“** im Statistik-Banner. Ohne Einwilligung, nach „Ablehnen“ und auf `admin.html`
  sieht man **immer A** und wird nicht gezählt.
- Ausgeschlossen: Admin (Merker `studio-leerzeile-admin`), Aufrufe über `file:///`.

### Aufteilung

- **Zufall 50 zu 50** beim ersten Aufruf nach „Annehmen“ (`Math.random()`), nicht nach Uhrzeit oder Seite.
- **Variante merken**, damit dieselbe Person beim Neuladen nicht wechselt: im `localStorage`
  (z. B. `studio-leerzeile-ab-versand` = „A“ oder „B“), erst nach „Annehmen“ angelegt, bei „Ablehnen“ gelöscht.
- Jedes Ereignis bekommt die Variante mit.

### Stichprobengröße und Laufzeit

Rechnung für zwei Anteile, **Signifikanz 5 %** (zweiseitig, z = 1,96), **Teststärke 80 %** (z = 0,84):

- Annahme: A = 10 %, B = 13 % (Unterschied 3 Prozentpunkte)
- n je Variante = (1,96 · √(2 · 0,115 · 0,885) + 0,84 · √(0,10 · 0,90 + 0,13 · 0,87))² / 0,03²
  ≈ **1.780 Sitzungen je Variante, rund 3.550 insgesamt**
- **Laufzeit** = 3.550 ÷ Sitzungen mit Einwilligung pro Tag. *Beispiel (Annahme):* bei 50 pro Tag rund 71 Tage,
  bei 200 pro Tag rund 18 Tage. Der echte Wert käme aus dem Statistik-Reiter (Tabelle „Je Tag“, Ansicht
  `statistik_tage`).
- **Mindestens zwei volle Wochen** (Wochentage und Wochenende), auch wenn die Zahl früher erreicht ist;
  **nicht vorzeitig** abbrechen, weil ein Zwischenstand gerade „gut aussieht“.
- Ist der Unterschied kleiner als angenommen, wächst die Stichprobe stark (bei 1 Prozentpunkt etwa das Neunfache).

### Was für die Umsetzung zu ändern wäre (nicht umgesetzt)

- `datenmodell.md` zuerst: neue Spalte `variant` in `events` (nur „A“ oder „B“ oder leer), dann `supabase/statistik.sql`
  (Prüfregel, Rechte, Ansichten je Variante).
- `js/statistik.js` (Zuteilung, Merken, Variante mitsenden) und das Erzeugungsskript bzw. `js/shop.js` (Hinweis in B).
- **Datenschutzerklärung** (Abschnitt `statistik` und `browser-speicher`): neuer Speicher-Eintrag und Zweck „A/B-Test“.

## 3. Kennzahlen

| Kennzahl | Rolle | Definition | Quelle in `events` |
|---|---|---|---|
| **Warenkorb-Quote je Sitzung** | Hauptkennzahl | Sitzungen mit mindestens einem `add_to_cart` ÷ Sitzungen mit `page_view` | wie `statistik_ueberblick.warenkorb_quote_prozent`, getrennt nach Variante |
| **Bestellquote** | Leitplanke (darf nicht sinken) | Sitzungen mit `purchase` (Demo-Bestellung) ÷ Sitzungen mit `page_view` | wie `bestell_quote_prozent` |
| Abbruch im Warenkorb | ergänzend | Anteil der Sitzungen mit `view_cart`, aber ohne `purchase` | wie `abbruch_warenkorb_prozent` |
| Warenkorbwert | ergänzend | durchschnittlicher `value_cents` bei `view_cart` | `view_cart.value_cents` |

Eine Sitzung ist die zufällige ID in `sessionStorage` (`studio-leerzeile-sitzung`); gezählt wird je Sitzung,
nicht je Klick.

## 4. Datenqualität

**Vor der Auswertung bereinigen bzw. prüfen:**

- **Aufteilung prüfen (Sample Ratio Mismatch):** Sind A und B etwa 50 zu 50? Weicht das deutlich ab
  (Chi-Quadrat-Test, p < 0,01), ist die Zuteilung fehlerhaft – dann nicht auswerten, sondern Fehler suchen.
- Ereignisse aus der Vorschau (`localhost`) vor dem Start löschen (Admin-Reiter „Statistik“, „Alle Statistikdaten löschen“);
  während des Tests nicht in der Vorschau mit Einwilligung klicken.
- Sitzungen ohne Variante oder mit beiden Varianten verwerfen.
- Auffällige Sitzungen prüfen (z. B. sehr viele Ereignisse in kurzer Zeit, Mengengrenze von 300 je Sitzung erreicht).

**Bekannte Fehlerquellen:**

- **Nur wer einwilligt, wird gezählt** – das ist keine Zufallsauswahl aller Besucher.
- Mehrere Tabs = mehrere Sitzungen; ein anderes Gerät oder ein anderer Browser bekommt neu eine Variante.
- Mit dem öffentlichen Schlüssel lassen sich Ereignisse fälschen (Prüfregeln und Mengengrenzen begrenzen das).
- Mengengrenze 1.000 Ereignisse pro Stunde insgesamt – bei viel Andrang gehen Ereignisse verloren.
- **Daten werden nach 30 Tagen gelöscht** (`pg_cron`). Läuft der Test länger, müssen die Zahlen je Variante
  vorher gesichert werden (z. B. wöchentlich die Summen notieren), sonst fehlt der Anfang.
- **Demo-Bestellungen** sind keine Käufe – die Bestellquote zeigt nur, ob jemand die Kasse durchklickt.
- Neuheitseffekt: Ein neuer Hinweis fällt anfangs mehr auf; deshalb mindestens zwei Wochen.

## 5. Ergebnis

**Noch offen – der Test wurde nicht durchgeführt.** So würde das Ergebnis festgehalten:

| | Variante A | Variante B |
|---|---|---|
| Sitzungen | – | – |
| Warenkorb-Quote | – | – |
| Bestellquote | – | – |

- **Unterschied:** B − A in Prozentpunkten, mit 95-%-Konfidenzintervall.
- **Zufall oder echt?** Zwei-Anteile-Test (z-Test); p-Wert < 0,05 und die geplante Stichprobe erreicht → echter
  Unterschied. Erst auswerten, wenn die Stichprobe erreicht ist.

## 6. Deutung

- **Lohnt es sich?** Der Hinweis kostet fast nichts (eine Zeile Text, keine Bilder). Lohnend wäre er, wenn die
  Warenkorb-Quote um mindestens 3 Prozentpunkte steigt und die Bestellquote nicht sinkt.
- **Grenzen:** Demo-Shop mit Demo-Bestellungen, nur Besucher mit Einwilligung, kleine Zahlen – ein Ergebnis
  gilt nur für diesen Shop und diesen Zeitraum und sagt nichts über echtes Kaufverhalten.
  Eine höhere Warenkorb-Quote heißt noch nicht mehr Umsatz.

## 7. Entscheidung

Regeln **vor dem Start** festgelegt:

| Ergebnis | Entscheidung |
|---|---|
| Warenkorb-Quote B signifikant höher (p < 0,05), Unterschied ≥ 3 Prozentpunkte, Bestellquote nicht signifikant niedriger | **übernehmen** – Hinweis für alle |
| Bestellquote in B signifikant niedriger | **verwerfen** – auch wenn die Warenkorb-Quote steigt |
| kein signifikanter Unterschied nach geplanter Stichprobe | **verwerfen** (bei A bleiben) oder mit größerem Unterschied neu planen |
| Aufteilung fehlerhaft (Abschnitt 4) | **nicht entscheiden** – Fehler beheben und neu starten |

## 8. Maßnahmen

- **Nächste Schritte:** Ist-Wert der Warenkorb-Quote zwei Wochen lang messen, Stichprobe und Laufzeit mit echten
  Zahlen neu rechnen, Datenmodell und Datenschutzerklärung anpassen, Test erst starten, wenn genug Besucher da sind.
- **Nächste Hypothese (Idee für später):** Wenn wir im Warenkorb „Noch … € bis zum kostenlosen Versand“ zeigen
  (Betrag aus Warenwert und `VERSANDFREI_AB_CENT`, nur solange der Warenwert unter 50 € liegt), steigt der
  durchschnittliche Warenkorbwert, weil der fehlende Betrag konkret wird. Hauptkennzahl dort: Warenkorbwert
  (`view_cart.value_cents`) bzw. Anteil der Warenkörbe ab 50 €, nicht die Warenkorb-Quote – der Hinweis erscheint
  erst, wenn schon etwas im Warenkorb liegt.
- Danach: der Test des Startbereichs aus dem Projektkonzept (§ 8).
