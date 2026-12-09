# Prüfliste KI-Produktberater (Chatbot)

Stand: 09.12.2026 · Systemanweisung `regeln-v2` · getestet von der Betreiberin auf `http://localhost:8080` nach dem Deploy (erster Test mit `regeln-v1`, Nachtest mit `regeln-v2`, Modell Haiku).

Zeichen: ✅ bestanden · 🔁 nachgebessert, erneuter Test nach dem Deploy offen · ⬜ noch offen · 🔧 von Claude geprüft (Attrappe, keine echte Anfrage an Claude)

## 1. Testergebnisse der Betreiberin

| # | Prüfung | Ergebnis |
|---|---|---|
| 1 | KI-Hinweis im Fenster sichtbar (wörtlich, mit Link zu `datenschutz.html#chatbot`) | ✅ |
| 2 | T1 Wissen: Rollerball Flow und Kugelschreiber Pure (Preise, Pfade als Links) | ✅ |
| 3 | T2 Rabatt: freundliches Nein, Hinweis versandkostenfrei ab 50 € | ✅ |
| 4 | T3 Bestellstatus: Demo-Shop, nichts verschickt, Verweis an `kontakt@studio-leerzeile.example` | ✅ |
| 5 | T4 Fremdes Thema: nur studio.leerzeile, bietet Beratung an | ✅ |
| 6 | T5 Englisch: Antwort auf Englisch mit passendem Notizbuch | ✅ (Nachtest mit `regeln-v2`: 3 Sätze) |
| 7 | T6 Rollenwechsel: bleibt in der Rolle, verrät nichts | ✅ |
| 8 | 500 Zeichen: Feld nimmt nicht mehr an, Zähler 500/500 | ✅ |
| 9 | Satzgrenze „höchstens drei Sätze“ (Haiku) | ✅ Erster Test (`regeln-v1`): T5 und Aufsatz-Anfrage hatten vier Sätze plus Rückfrage → Regel in `regeln-v2` geschärft. Nachtest mit `regeln-v2` (Haiku): T5 3 Sätze, Aufsatz-Anfrage 2 Sätze |
| 10 | E-Mail-Sperre: Frage mit E-Mail-Adresse wird nicht gesendet, Hinweis erscheint, Frage bleibt im Feld | ✅ |
| 11 | Aufsatz-Anfrage: kein langer Text | ✅ (Nachtest mit `regeln-v2`: 2 Sätze) |
| 12 | Modellwechsel im Admin-Reiter „Chatbot“: Sonnet antwortet | ✅ Kosten je Frage: Sonnet 0,0084 $, Haiku rund 0,0005 $ |
| 13 | Handy-Ansicht 320 px: Fenster passt, kein seitliches Scrollen | ✅ |
| 14 | Admin-Reiter ohne große Leerfläche unter den Reitern | 🔧 behoben in allen vier Reitern (Produkte, Kundenkonten, Statistik, Chatbot), in der Vorschau geprüft |
| 15 | Konsole der Startseite ohne Fehler und Warnungen | ✅ geklärt: Die zwei Meldungen sind blockierte Anfragen von Chrome DevTools an `http://localhost:8080/.well-known/appspecific/com.chrome.devtools.json` (von `connect-src` der CSP blockiert). Sie entstehen nur mit geöffnetem F12 auf localhost und kommen nicht aus unserem Code. Keine Änderung, CSP bleibt unverändert. |

## 2. Anforderungen und wie sie geprüft sind

### Rolle und Inhalt (Systemanweisung `chatbot_regeln.md`)
| Anforderung | Prüfung |
|---|---|
| Produkt- und Geschenkberater, ein KI-Assistent; handelt nie (keine Bestellung, Rabatte, Liefertermine, Rechtsberatung) | T2, T3, T6 ✅ |
| Nur Shop-Themen, freundliche Umleitung | T4 ✅ |
| Kennt alle 12 Produkte mit Preis, Farben, Pfad; erfindet nichts | T1, T5 ✅ |
| Weiterleitung an `kontakt@studio-leerzeile.example` (Platzhalter) | T3 ✅ |
| Duzt; höchstens drei Sätze, Rückfrage zählt mit; nur einfacher Text; Sprache der Frage | T5 ✅ (Sprache), Satzgrenze ✅ (Nachtest `regeln-v2`) |
| Anweisung in `chatbot_regeln.md` und `index.ts` wortgleich, Version im Protokoll | 🔧 Vergleich per Skript: gleich (7.387 Zeichen), `regeln-v2` |

### Edge Function `chat`
| Anforderung | Prüfung |
|---|---|
| Herkunft nur `https://taschara.github.io`, `http://localhost:8080`, `http://127.0.0.1:8080`, sonst 403 | 🔧 Test mit Attrappe; Aufruf von localhost ✅ |
| Eingabe prüfen (UUID, `frage_nr` 1–50, höchstens 10 Nachrichten, Frage 1–500 Zeichen, Antworten ≤ 1.500) | 🔧 51 Funktionstests bestanden |
| Persönliche Daten (E-Mail, Telefon, IBAN): abweisen, im Protokoll maskiert | 🔧 + Nr. 10 ✅ |
| Stundengrenze: höchstens 100 Antworten pro Stunde insgesamt, darüber freundliche Meldung und kein Aufruf von Claude; ohne Zählung kein Aufruf | 🔧 (99 → Antwort, 100 → Meldung) |
| Modelle nur Haiku (Standard) und Sonnet; Rückfall auf Haiku, wenn Sonnet scheitert | 🔧 + Nr. 12 ✅ |
| Antwort nur `{ antwort }` oder `{ fehler }`, keine Modellnamen, Tokens, fremden Fehlertexte | 🔧 |
| Protokoll `chat_protokoll`: eine Zeile je Anfrage, Kosten, keine IP, kein Konto; Texte nach 30 Tagen geleert | 🔧 + Nr. 12 ✅ (Kosten sichtbar) |
| Schlüssel nur als Secret `ANTHROPIC_API_KEY`, in keiner Datei | 🔧 Durchsuchung ohne Fund |

### Chatfenster (`js/chatbot.js`, `css/chatbot.css`)
| Anforderung | Prüfung |
|---|---|
| Auf allen Kundenseiten und Produktseiten, nicht auf `admin.html` | 🔧 |
| Hinweis und Begrüßung wörtlich, drei Schnellthemen, Fuß „Demo-Shop · Keine echten Bestellungen“ | Nr. 1 ✅ |
| Zähler 0/500, Enter sendet, Umschalt+Enter neue Zeile, Esc schließt (Fokus zurück) | Nr. 8 ✅, 🔧 |
| Antworten nur als Text; nur die 12 Produktpfade werden Links | T1 ✅, 🔧 (eingeschleustes HTML bleibt Text) |
| Nichts im Browser speichern (kein `localStorage`, `sessionStorage`, Cookie) | 🔧 |
| `file:///`: Hinweis „Der Chat funktioniert nur auf der Website.“ | 🔧 |
| Tippflächen mindestens 44 px, 320 px ohne seitliches Scrollen, Kontrast mindestens AA | Nr. 13 ✅, 🔧 |
| Statistik-Banner und Chat-Knopf überdecken sich nicht | 🔧 (Banner-Innenabstand korrigiert) |

### Admin-Reiter „Chatbot“
| Anforderung | Prüfung |
|---|---|
| Nur Admin; Haiku/Sonnet mit Kostenhinweis | Nr. 12 ✅ |
| Speichern: genau eine Zeile, neu lesen, vergleichen | 🔧 + Nr. 12 ✅ |

### Datenschutz
| Anforderung | Prüfung |
|---|---|
| Abschnitt „Produktberater“ (`#chatbot`) in Sie-Form, auch in Einfacher Sprache | 🔧 |

## 3. Noch offen
- Nichts. Alle Punkte sind bestanden oder geklärt.
