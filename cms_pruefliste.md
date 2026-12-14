# Prüfliste Mini-CMS (Tag 56, Stand 14.12.2026)

Grundlage: `datenmodell.md` (Tabellen `faq_eintraege`, `aktionsbanner`, `cms_protokoll`), `supabase/cms.sql`,
`supabase/cms_gegenprobe.sql`, `website/js/inhalte.js`, Reiter „Inhalte“ in `website/js/admin.js`.
Testeinträge in der echten Datenbank nur als **Entwurf** anlegen und danach löschen. Nichts mit echten Personendaten.

## 0. Vorab von Claude in der Vorschau geprüft (mit Attrappen, ohne echte Datenbank)
| Nr. | Prüfung | Ergebnis |
|---|---|---|
| 0.1 | Ohne die neuen Tabellen: FAQ zeigt die 9 Einträge aus dem HTML, kein Banner, Shop läuft weiter (Konsole: eine 404-Meldung je Seite, weil die Tabelle noch fehlt) | ✅ 14.12.2026 |
| 0.2 | FAQ aus der „Datenbank“ ersetzt die Liste; Einfache Sprache wechselt, ohne einfache Fassung bleibt der normale Text | ✅ 14.12.2026 |
| 0.3 | Eintrag mit `<script>…</script>` und `<img onerror=…>` in Frage, Antwort und Banner: erscheint als Text, nichts wird ausgeführt | ✅ 14.12.2026 |
| 0.4 | Banner auf der Startseite über dem Startbereich, Link 44 px hoch; 320 px ohne seitliches Scrollen | ✅ 14.12.2026 |
| 0.5 | Admin: fünfter Reiter „Inhalte“; Pflichtfeld-Fehler, falsches Link-Ziel, Ende vor Beginn, Position 0 → „Fehler: …“, Fokus aufs erste Feld | ✅ 14.12.2026 |
| 0.6 | Anlegen als Entwurf, Vorschau, Veröffentlichen, Zurückziehen, Speichern, „Keine Änderung“, Löschen (Abbrechen / Ja), Verwerfen | ✅ 14.12.2026 |
| 0.7 | Ungespeicherte Änderung → „Veröffentlichen“/„Zurückziehen“ verweigert; stille Ablehnung (0 Zeilen) → „Die Änderung wurde nicht gespeichert …“ | ✅ 14.12.2026 |
| 0.8 | Verlauf: angelegt, veröffentlicht, geändert, zurückgezogen, gelöscht (neueste zuerst); Warnhinweis bei der Versand-Frage | ✅ 14.12.2026 |
| 0.9 | 320 px im Reiter „Inhalte“: kein seitliches Scrollen, Schaltflächen mind. 44 px | ✅ 14.12.2026 |

## 1. SQL (führt die Betreiberin selbst aus)
| Nr. | Prüfung | Erwartung | Ergebnis |
|---|---|---|---|
| 1.1 | `supabase/cms.sql` im SQL Editor ausführen | „Success“, keine Fehlermeldung | ✅ 14.12.2026, localhost, bestanden |
| 1.2 | Abfragen aus Abschnitt 8 der Datei | 9 FAQ-Zeilen `veroeffentlicht`; Protokoll `faq / anlegen / 9`; Auftrag `cms_protokoll_nach_12_monaten_loeschen` (`47 3 * * *`) | ✅ 14.12.2026, localhost, bestanden |
| 1.3 | `cms.sql` ein zweites Mal ausführen | „Success“, weiterhin 9 FAQ-Zeilen (keine doppelten) | ✅ 14.12.2026, localhost, bestanden |
| 1.4 | Bestehendes unverändert: `select jobname from cron.job;` | die alten Aufträge (Statistik, Chat, Kontaktanfragen) sind noch da, nur einer neu | ✅ 14.12.2026, localhost, bestanden |
| 1.5 | `supabase/cms_gegenprobe.sql`, Blöcke A bis I **einzeln** ausführen | Ergebnis wie über jedem Block beschrieben (A, D, E, G, H: Zahlen; B, C, F, I: Fehlermeldung) | ✅ 14.12.2026, localhost, bestanden |

## 2. Shop
| Nr. | Prüfung | Erwartung | Ergebnis |
|---|---|---|---|
| 2.1 | `faq.html` nicht angemeldet | 9 Fragen wie bisher (jetzt aus der Datenbank); Konsole ohne Fehler | ✅ 14.12.2026, localhost, bestanden |
| 2.2 | Einfache Sprache auf `faq.html` | Fragen und Antworten wechseln | ✅ 14.12.2026, localhost, bestanden |
| 2.3 | Startseite ohne Banner in der Datenbank | kein Banner, Startbereich wie bisher | ✅ 14.12.2026, localhost, bestanden |
| 2.4 | `faq.html` als Kunde angemeldet | dieselben 9 Fragen, keine Entwürfe | ✅ 14.12.2026, localhost, bestanden |

## 3. Admin-Reiter „Inhalte“ (als Admin angemeldet)
| Nr. | Prüfung | Erwartung | Ergebnis |
|---|---|---|---|
| 3.1 | Reiter „Inhalte“ öffnen | Abschnitte „Aktionsbanner (Startseite) (0)“ und „Fragen und Antworten (9)“ | ✅ 14.12.2026, localhost, bestanden |
| 3.2 | Karte „Was kostet der Versand?“ | Warnhinweis zu Versand, Lieferzeit, Rückgabe und Steuer sichtbar | ✅ 14.12.2026, localhost, bestanden |
| 3.3 | „Neuer FAQ-Eintrag“: Frage `Test <script>alert(1)</script>?`, Antwort `<b>fett</b>`, „Als Entwurf anlegen“ | „Angelegt als Entwurf …“; Status „Entwurf“ | ✅ 14.12.2026, localhost, bestanden |
| 3.4 | Vorschau des Testeintrags | Script-Code und `<b>` erscheinen als Text, kein Hinweisfenster | ✅ 14.12.2026, localhost, bestanden |
| 3.5 | `faq.html` in einem zweiten Tab (Admin angemeldet) und in einem privaten Fenster (nicht angemeldet) | Testeintrag erscheint **nicht** (Entwurf) | ✅ 14.12.2026, localhost, bestanden |
| 3.6 | Testeintrag „Veröffentlichen“, dann Position auf 1 und speichern | „Veröffentlicht …“ bzw. „Gespeichert …“; im privaten Fenster steht er oben, Script-Code nur als Text | ✅ 14.12.2026, localhost, bestanden |
| 3.7 | „Zurückziehen“ | im privaten Fenster wieder verschwunden | ✅ 14.12.2026, localhost, bestanden |
| 3.8 | „Verlauf“ öffnen | angelegt, veröffentlicht, geändert, zurückgezogen (neueste zuerst), mit Datum und Uhrzeit | ✅ 14.12.2026, localhost, bestanden |
| 3.9 | „Löschen“ → „Abbrechen“, dann „Löschen“ → „Ja, endgültig löschen“ | erst „Abgebrochen …“, dann „Gelöscht: …“, Zähler wieder 9 | ✅ 14.12.2026, localhost, bestanden |
| 3.10 | SQL Editor: `select aktion, geaendert_von is not null as mit_id, alte_fassung ? 'frage' as alt from cms_protokoll order by id desc limit 5;` | die Aktionen des Tests, `mit_id` = true, beim Löschen `alt` = true | ✅ 14.12.2026, localhost, bestanden |
| 3.11 | „Neuer Hinweis“: Text, Link-Ziel `produkte/notizbuch_a5_gedankenraum.html`, Linktext, Beginn jetzt, Ende morgen → anlegen, veröffentlichen | Status „läuft gerade“; Startseite (privates Fenster) zeigt den Banner mit Link; Link führt zur Produktseite | ✅ 14.12.2026, localhost, bestanden |
| 3.12 | Link-Ziel `https://example.com` oder `admin.html` | „Fehler: Bitte nur eine Seite des Shops angeben …“ | ✅ 14.12.2026, localhost, bestanden |
| 3.13 | Ende des Hinweises auf gestern setzen und speichern | Status „abgelaufen“, Startseite ohne Banner | ✅ 14.12.2026, localhost, bestanden |
| 3.14 | Hinweis löschen | Startseite ohne Banner, Zähler (0) | ✅ 14.12.2026, localhost, bestanden |
| 3.15 | 320 px und Tastatur (Tab, Pfeiltasten in den Reitern) | kein seitliches Scrollen, Fokus sichtbar | ✅ 14.12.2026, localhost, bestanden |

## 4. Rechtstexte
Siehe `rechtstexte_pruefliste.md`, Abschnitt 5 (Stand, Supabase-Abschnitt, „Änderungen durch den Admin“).

## Später (nicht Teil dieses Zweigs)
- Chatbot liest die veröffentlichten FAQ (Edge Function `chat`, neue Anweisungsversion, neu deployen) – nur auf Ansage.
- Rückfall-HTML in `faq.html` bei größeren FAQ-Änderungen von Hand nachziehen.

## Offene Punkte
- Bannertexte am Handy kurz halten (bis ca. 100 Zeichen), sonst verdeckt der Banner den oberen Rand des Startkastens.
