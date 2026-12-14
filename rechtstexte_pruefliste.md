# Prüfliste Rechtstexte (Tag 55, Stand 12.12.2026)

Prüfen in der Vorschau `http://localhost:8080/website/…` und nach dem Veröffentlichen auf GitHub Pages.
Jeweils am **Desktop** und bei **320 px** Breite. Ergebnis: ✅ bestanden · ❌ Fehler (mit Notiz) · ⏳ offen.

## 1. Supabase (SQL, führt die Betreiberin selbst aus)
| Nr. | Prüfung | Erwartung | Ergebnis |
|---|---|---|---|
| 1.1 | `supabase/chat_protokoll_anonymisieren.sql` im SQL Editor ausführen | „Success“, keine Fehlermeldung | ✅ 12.12.2026, localhost, bestanden |
| 1.2 | `select jobname, schedule, command from cron.job where jobname = 'chat_texte_nach_30_tagen_leeren';` | eine Zeile, `27 3 * * *`, command enthält `gespraech_id = neu.neue_id` und `anonymisiert_am = now()` | ✅ 12.12.2026, localhost, bestanden |
| 1.3 | Spalte vorhanden (Abfrage am Ende der SQL-Datei) | eine Zeile `anonymisiert_am` | ✅ 12.12.2026, localhost, bestanden |
| 1.4 | Admin-Seite, Reiter „Chatbot“ | Dashboard lädt wie vorher (Kosten, Tage, Seiten/Geräte, Modelle) | ✅ 12.12.2026, localhost, bestanden |
| 1.5 | Supabase → Authentication → „Secure email change“ nachsehen | Wert notieren; in `datenschutz.html#konto` den passenden Teil der eckigen Klammer stehen lassen | ✅ 12.12.2026: „Secure email change“ ist an; Satz in `#konto` angepasst (E-Mail an alte und neue Adresse) |

## 2. Datenschutzerklärung (`datenschutz.html`)
| Nr. | Prüfung | Erwartung | Ergebnis |
|---|---|---|---|
| 2.1 | Seite öffnen | Demo-Hinweis oben, „Stand: 12. Dezember 2026“, Inhaltsverzeichnis mit 14 Einträgen | ✅ 12.12.2026, localhost, bestanden |
| 2.2 | Jeden Eintrag im Inhaltsverzeichnis anklicken | springt zum Abschnitt; am Desktop verdeckt die feststehende Kopfzeile die Überschrift nicht | ✅ 12.12.2026, localhost, bestanden |
| 2.3 | Statistik-Banner → Link „Datenschutzerklärung“ | landet bei „Statistik – nur mit Ihrer Einwilligung“ | ✅ 12.12.2026, localhost, bestanden |
| 2.4 | Chatfenster → Link im Hinweis | landet bei „Produktberater (Chat mit einer KI)“ | ✅ 12.12.2026, localhost, bestanden |
| 2.5 | Kontaktformular im Chat → Link im Zwecksatz | landet bei „Kontaktformular im Chatfenster“ | ✅ 12.12.2026, localhost, bestanden |
| 2.6 | Abschnitt „Ihr Widerspruchsrecht“ | deutlich hervorgehoben (Rahmen in Textfarbe, Fläche Salbei) | ✅ 12.12.2026, localhost, bestanden |
| 2.7 | Platzhalter | alle Betreiberangaben in eckigen Klammern, Datenschutzbeauftragter als „[Name, Kontakt des Datenschutzbeauftragten]“ | ✅ 12.12.2026, localhost, bestanden |
| 2.8 | Anthropic im Abschnitt Chatbot | Vertragspartner Anthropic Ireland, Limited; Verarbeitung auch in den USA; kein Training; 30 Tage / bis 2 Jahre bei Verstößen | ✅ 12.12.2026, localhost, bestanden |
| 2.9 | Schalter „Einfache Sprache“ an | Überschriften und Erklärsätze wechseln; Listen mit Rechtsgrundlagen und Speicher-Namen bleiben; keine Links verschwinden | ✅ 12.12.2026, localhost, bestanden |
| 2.10 | 320 px | kein seitliches Scrollen (auch lange Speicher-Namen wie `studio-leerzeile-warenkorb` brechen um) | ✅ 12.12.2026, localhost, bestanden |
| 2.11 | Tastatur (Tab) | Fokus sichtbar (2 px Terrakotta) auf allen Links des Inhaltsverzeichnisses | ✅ 12.12.2026, localhost, bestanden |

## 3. Impressum (`impressum.html`)
| Nr. | Prüfung | Erwartung | Ergebnis |
|---|---|---|---|
| 3.1 | Seite öffnen | Demo-Hinweis, Angaben nach § 5 DDG, Kontakt (E-Mail + Telefon), Register und Steuern, § 18 Abs. 2 MStV, Verbraucherstreitbeilegung (§ 36 VSBG), Link zur Datenschutzerklärung | ✅ 12.12.2026, localhost, bestanden |
| 3.2 | Kein Link zur OS-Plattform der EU | fehlt (Plattform abgeschaltet) | ✅ 12.12.2026, localhost, bestanden |
| 3.3 | 320 px | kein seitliches Scrollen | ✅ 12.12.2026, localhost, bestanden |

## 4. Fußzeile und Registrierung
| Nr. | Prüfung | Erwartung | Ergebnis |
|---|---|---|---|
| 4.1 | Fuß auf Startseite, Kategorie, Warenkorb, Kasse, Anmelden, Registrieren, Konto, FAQ, Über uns, Bildnachweis, Admin | „Impressum“ und „Datenschutzerklärung“ ohne „(Platzhalter)“, „AGB (Platzhalter)“ unverändert | ✅ 12.12.2026, localhost, bestanden |
| 4.2 | Drei Produktseiten (z. B. Füllfederhalter, Journal, Geschenkbox) | Fuß wie 4.1, Links führen zu `../impressum.html` usw. ohne 404 | ✅ 12.12.2026, localhost, bestanden |
| 4.3 | `registrieren.html` | Satz „Wie wir Ihre Daten verarbeiten, lesen Sie in der Datenschutzerklärung.“ über dem Formular; Link führt zu `datenschutz.html#konto` | ✅ 12.12.2026, localhost, bestanden |
| 4.4 | Registrieren mit Einfacher Sprache | Satz lautet „Was wir mit Ihren Daten machen, steht in der Datenschutzerklärung.“, Link bleibt | ✅ 12.12.2026, localhost, bestanden |
| 4.5 | Konsole auf allen geprüften Seiten | keine Fehler | ✅ 12.12.2026, localhost, bestanden |

## 5. Mini-CMS (Tag 56, Stand 14.12.2026)
| Nr. | Prüfung | Erwartung | Ergebnis |
|---|---|---|---|
| 5.1 | `datenschutz.html`: „Stand“ | „Stand: 14. Dezember 2026“ | ✅ 14.12.2026, localhost, bestanden |
| 5.2 | Abschnitt „Datenbank und Server (Supabase)“ | nennt die Inhalte der Seite „Fragen und Antworten“, die Hinweise der Startseite und ihr Änderungsprotokoll | ✅ 14.12.2026, localhost, bestanden |
| 5.3 | Abschnitt „Kundenkonto und Anmeldung“, Punkt „Änderungen durch den Admin“ | Zeitpunkt, Art, vorherige Fassung, Konto-ID des Admins; Zweck, Art. 6 Abs. 1 lit. f DSGVO, nur der Admin liest, 12 Monate, automatisch gelöscht | ✅ 14.12.2026, localhost, bestanden |
| 5.4 | Einfache Sprache an | „Änderungen durch den Admin“ wechselt in die einfache Fassung | ✅ 14.12.2026, localhost, bestanden |
| 5.5 | Abgleich mit `supabase/cms.sql` | Zeitauftrag `cms_protokoll_nach_12_monaten_loeschen` löscht nach 12 Monaten; kein neuer Browser-Speicher, kein neuer Dienst | ✅ 14.12.2026, localhost, bestanden |

## Offene Punkte für einen echten Betrieb
- Platzhalter in eckigen Klammern ausfüllen (Verantwortlicher, Datenschutzbeauftragter, Aufsichtsbehörde, Impressum).
- Aufbewahrungsfrist des Anmeldeprotokolls (`auth.audit_log_entries`) festlegen und in `#konto` eintragen.
- Auftragsverarbeitungsverträge (DPA) mit Supabase und Anthropic abschließen bzw. ablegen; Unterauftragnehmer-Listen ansehen.
- Rechtliche Prüfung durch eine Fachperson (die Texte sind eine Übung, keine Rechtsberatung).
