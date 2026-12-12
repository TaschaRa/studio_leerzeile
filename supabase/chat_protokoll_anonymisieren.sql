-- =====================================================================
-- studio.leerzeile – Chat-Protokoll nach 30 Tagen vom Gespräch lösen (Tag 55, 2026-12-11)
-- Für das BESTEHENDE Projekt einmal im SQL Editor ausführen (nach supabase/chatbot.sql).
-- Neue Projekte brauchen diese Datei nicht: Dasselbe steht inzwischen in supabase/chatbot.sql.
-- Quelle: datenmodell.md (Tabelle chat_protokoll, „30 Tage“). Darf mehrfach laufen.
--
-- Was sich ändert:
--   - neue Spalte anonymisiert_am (wann die Zeile vom Gespräch gelöst wurde; vorhandene Zeilen: leer)
--   - der Zeitauftrag chat_texte_nach_30_tagen_leeren (täglich 03:27 UTC) leert ab jetzt zusätzlich
--     seite und geraet und ersetzt gespraech_id je Gespräch durch eine neue Zufallskennung.
--     Danach führt nichts mehr zu einem Chatfenster oder zu einer Kontaktanfrage.
--   - Gelöscht werden keine Zeilen; die Zahlen bleiben für die Kostenübersicht.
-- Keine Schlüssel, keine Passwörter, keine Personendaten in dieser Datei.
-- =====================================================================

alter table public.chat_protokoll add column if not exists anonymisiert_am timestamptz;

-- Der Admin liest weiterhin nur die Zahlen-Spalten; die neue Spalte braucht er nicht.

select cron.schedule(
  'chat_texte_nach_30_tagen_leeren',
  '27 3 * * *',
  $$with alt as (
      select distinct gespraech_id from public.chat_protokoll
      where erstellt_am < now() - interval '30 days' and anonymisiert_am is null
    ), neu as (
      select gespraech_id, gen_random_uuid() as neue_id from alt
    )
    update public.chat_protokoll c
       set frage = null, antwort = null, seite = null, geraet = null,
           gespraech_id = neu.neue_id, anonymisiert_am = now()
      from neu
     where c.gespraech_id = neu.gespraech_id
       and c.erstellt_am < now() - interval '30 days'
       and c.anonymisiert_am is null$$
);

-- ---------------------------------------------------------------------
-- Prüfen (nach dem Ausführen)
--   select jobname, schedule, command from cron.job where jobname = 'chat_texte_nach_30_tagen_leeren';
--      → command enthält „gespraech_id = neu.neue_id“ und „anonymisiert_am = now()“
--   select column_name from information_schema.columns
--    where table_schema = 'public' and table_name = 'chat_protokoll' and column_name = 'anonymisiert_am';
--      → eine Zeile
--   Nach dem ersten Lauf (am nächsten Morgen, nur wenn es Zeilen älter als 30 Tage gibt):
--   select count(*) from public.chat_protokoll
--    where erstellt_am < now() - interval '30 days' and (anonymisiert_am is null or seite is not null);
--      → 0
-- ---------------------------------------------------------------------
