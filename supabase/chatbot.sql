-- =====================================================================
-- studio.leerzeile – Chatbot (Tabellen chat_protokoll, chatbot_einstellungen, kontaktanfragen) für Supabase
-- Stand 2026-12-10: Cache-Tokens, Art und Aktion im Protokoll, Admin liest die Zahlen,
-- Auswertungs-Ansichten fürs Dashboard, Kontaktanfragen mit Zeitauftrag.
-- 11.12.2026 (2026-12-11): Protokollzeilen nach 30 Tagen vom Gespräch lösen (Spalte anonymisiert_am).
-- Quelle: datenmodell.md (Tabellen chat_protokoll, chatbot_einstellungen, kontaktanfragen, Abschnitte 4 und 7)
-- und chatbot_regeln.md. Änderungen zuerst dort.
--
-- Ausführen im SQL Editor von Supabase, NACH supabase/schema.sql (braucht public.is_admin()).
-- Darf mehrfach laufen:
--   - Tabellen nur anlegen, wenn sie fehlen; Prüfregeln, Trigger, Regeln und der Zeitauftrag
--     werden jedes Mal neu gesetzt (entfernt nur Regeln, keine Zeilen)
--   - die Startzeile der Einstellung nur anlegen, wenn sie fehlt (eine Admin-Wahl bleibt erhalten)
--   - Rechte erst zurücknehmen, dann ausdrücklich vergeben
--   - neue Spalten nur anlegen, wenn sie fehlen (vorhandene Zeilen bleiben)
--   - Gelöscht wird nur durch die Zeitaufträge: Protokollzeilen (älter als 30 Tage) verlieren Texte,
--     Seite, Gerät und ihre Gesprächskennung,
--     erledigte Kontaktanfragen (seit mehr als 30 Tagen erledigt) gelöscht
-- Keine Schlüssel, keine Passwörter, keine Personendaten in dieser Datei.
-- Der API-Schlüssel für Claude steht nur als Secret ANTHROPIC_API_KEY bei den Edge Functions.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Einstellung: genau eine Zeile (id = 1) mit dem Modell "haiku" oder "sonnet"
-- ---------------------------------------------------------------------
create table if not exists public.chatbot_einstellungen (
  id           smallint    primary key,
  modell       text        not null default 'haiku',
  geaendert_am timestamptz not null default now()
);

alter table public.chatbot_einstellungen drop constraint if exists chatbot_einstellungen_id_check;
alter table public.chatbot_einstellungen add  constraint chatbot_einstellungen_id_check check (id = 1);

alter table public.chatbot_einstellungen drop constraint if exists chatbot_einstellungen_modell_check;
alter table public.chatbot_einstellungen add  constraint chatbot_einstellungen_modell_check
  check (modell in ('haiku', 'sonnet'));

-- Startzeile: Haiku (vorhandene Wahl des Admins bleibt)
insert into public.chatbot_einstellungen (id, modell) values (1, 'haiku')
on conflict do nothing;

-- geaendert_am setzt immer die Datenbank, nie die Website
create or replace function public.chatbot_einstellungen_zeit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.geaendert_am := now();
  return new;
end;
$$;
revoke execute on function public.chatbot_einstellungen_zeit() from public, anon, authenticated;

drop trigger if exists chatbot_einstellungen_zeit on public.chatbot_einstellungen;
create trigger chatbot_einstellungen_zeit
  before update on public.chatbot_einstellungen
  for each row execute function public.chatbot_einstellungen_zeit();


-- ---------------------------------------------------------------------
-- 2. Protokoll: eine Zeile je Anfrage an die Edge Function "chat"
--    Bewusst ohne Fremdschlüssel, ohne Kunden-ID, ohne IP-Adresse.
--    frage und antwort kommen schon maskiert an ([E-Mail], [Telefon], [IBAN]).
-- ---------------------------------------------------------------------
create table if not exists public.chat_protokoll (
  id                bigint generated always as identity primary key,
  erstellt_am       timestamptz   not null default now(),
  gespraech_id      uuid          not null,
  frage_nr          smallint      not null,
  modell            text,
  anweisung_version text          not null,
  tokens_ein        integer       not null default 0,
  tokens_aus        integer       not null default 0,
  kosten_usd        numeric(10,6) not null default 0,
  status            text          not null,
  fehlercode        text,
  antwortzeit_ms    integer,
  seite             text,
  geraet            text,
  frage             text,
  antwort           text
);

-- Neu am 10.12.2026 (fehlen sie, werden sie angelegt; vorhandene Zeilen bekommen die Standardwerte)
alter table public.chat_protokoll add column if not exists tokens_cache_schreiben integer not null default 0;
alter table public.chat_protokoll add column if not exists tokens_cache_lesen     integer not null default 0;
alter table public.chat_protokoll add column if not exists art                    text    not null default 'chat';
alter table public.chat_protokoll add column if not exists aktion                 text;
alter table public.chat_protokoll add column if not exists anonymisiert_am        timestamptz;

alter table public.chat_protokoll drop constraint if exists chat_protokoll_frage_nr_check;
alter table public.chat_protokoll add  constraint chat_protokoll_frage_nr_check check (frage_nr between 1 and 50);

alter table public.chat_protokoll drop constraint if exists chat_protokoll_modell_check;
alter table public.chat_protokoll add  constraint chat_protokoll_modell_check
  check (modell is null or modell in ('claude-haiku-5-5', 'claude-sonnet-5-5'));

alter table public.chat_protokoll drop constraint if exists chat_protokoll_version_check;
alter table public.chat_protokoll add  constraint chat_protokoll_version_check
  check (anweisung_version ~ '^regeln-v[0-9]{1,3}$');

alter table public.chat_protokoll drop constraint if exists chat_protokoll_zahlen_check;
alter table public.chat_protokoll add  constraint chat_protokoll_zahlen_check
  check (
    tokens_ein >= 0 and tokens_aus >= 0 and kosten_usd >= 0
    and tokens_cache_schreiben >= 0 and tokens_cache_lesen >= 0
    and (antwortzeit_ms is null or antwortzeit_ms between 0 and 120000)
  );

alter table public.chat_protokoll drop constraint if exists chat_protokoll_status_check;
alter table public.chat_protokoll add  constraint chat_protokoll_status_check
  check (
    status in ('ok', 'rueckfall', 'fehler', 'abgewiesen')
    and (fehlercode is null or fehlercode ~ '^[a-z0-9_]{1,40}$')
  );

-- Pfad wie bei events.page: nur ab /website/, klein, ohne ? und #, höchstens 200 Zeichen
alter table public.chat_protokoll drop constraint if exists chat_protokoll_seite_check;
alter table public.chat_protokoll add  constraint chat_protokoll_seite_check
  check (seite is null or (
    char_length(seite) <= 200
    and seite ~ '^/website/([a-z0-9_-]+/)*([a-z0-9_-]+\.html)?$'
  ));

alter table public.chat_protokoll drop constraint if exists chat_protokoll_geraet_check;
alter table public.chat_protokoll add  constraint chat_protokoll_geraet_check
  check (geraet is null or geraet in ('handy', 'desktop'));

alter table public.chat_protokoll drop constraint if exists chat_protokoll_texte_check;
alter table public.chat_protokoll add  constraint chat_protokoll_texte_check
  check (
    (frage   is null or char_length(frage)   <= 500)
    and (antwort is null or char_length(antwort) <= 1500)
  );

alter table public.chat_protokoll drop constraint if exists chat_protokoll_art_check;
alter table public.chat_protokoll add  constraint chat_protokoll_art_check
  check (art in ('chat', 'vorschlag'));

alter table public.chat_protokoll drop constraint if exists chat_protokoll_aktion_check;
alter table public.chat_protokoll add  constraint chat_protokoll_aktion_check
  check (aktion is null or aktion in ('keine', 'kontaktformular'));

-- schnelles Zählen der Antworten der letzten Stunde (Stundengrenze in der Funktion)
create index if not exists chat_protokoll_erstellt_am_idx on public.chat_protokoll (erstellt_am);
-- schnelles Zählen je Gespräch (Minutengrenze)
create index if not exists chat_protokoll_gespraech_idx on public.chat_protokoll (gespraech_id, erstellt_am);


-- ---------------------------------------------------------------------
-- 2a. Kontaktanfragen aus dem Chatfenster (seit 10.12.2026)
--    Anlegen nur die Edge Function (service_role) nach Prüfung von Eingabe und Grenzen
--    (3 je Gespräch und Stunde, 30 je Stunde insgesamt). Bewusst ohne Fremdschlüssel und Kunden-ID.
-- ---------------------------------------------------------------------
create table if not exists public.kontaktanfragen (
  id           bigint generated always as identity primary key,
  erstellt_am  timestamptz not null default now(),
  gespraech_id uuid        not null,
  seite        text,
  name         text        not null,
  email        text        not null,
  anliegen     text        not null,
  status       text        not null default 'neu',
  erledigt_am  timestamptz
);

alter table public.kontaktanfragen drop constraint if exists kontaktanfragen_name_check;
alter table public.kontaktanfragen add  constraint kontaktanfragen_name_check
  check (char_length(btrim(name)) between 2 and 100);

alter table public.kontaktanfragen drop constraint if exists kontaktanfragen_email_check;
alter table public.kontaktanfragen add  constraint kontaktanfragen_email_check
  check (char_length(email) <= 200 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$');

alter table public.kontaktanfragen drop constraint if exists kontaktanfragen_anliegen_check;
alter table public.kontaktanfragen add  constraint kontaktanfragen_anliegen_check
  check (char_length(btrim(anliegen)) between 1 and 1000);

alter table public.kontaktanfragen drop constraint if exists kontaktanfragen_status_check;
alter table public.kontaktanfragen add  constraint kontaktanfragen_status_check
  check (status in ('neu', 'erledigt'));

alter table public.kontaktanfragen drop constraint if exists kontaktanfragen_seite_check;
alter table public.kontaktanfragen add  constraint kontaktanfragen_seite_check
  check (seite is null or (
    char_length(seite) <= 200
    and seite ~ '^/website/([a-z0-9_-]+/)*([a-z0-9_-]+\.html)?$'
  ));

create index if not exists kontaktanfragen_erstellt_am_idx on public.kontaktanfragen (erstellt_am);
create index if not exists kontaktanfragen_gespraech_idx   on public.kontaktanfragen (gespraech_id, erstellt_am);

-- erledigt_am setzt immer die Datenbank: beim Wechsel auf "erledigt" jetzt, zurück auf "neu" leer.
-- Neue Anfragen beginnen immer mit "neu".
create or replace function public.kontaktanfragen_status_zeit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.status := 'neu';
    new.erledigt_am := null;
  elsif new.status = 'erledigt' and old.status is distinct from 'erledigt' then
    new.erledigt_am := now();
  elsif new.status = 'neu' then
    new.erledigt_am := null;
  else
    new.erledigt_am := old.erledigt_am;
  end if;
  return new;
end;
$$;
revoke execute on function public.kontaktanfragen_status_zeit() from public, anon, authenticated;

drop trigger if exists kontaktanfragen_status_zeit on public.kontaktanfragen;
create trigger kontaktanfragen_status_zeit
  before insert or update on public.kontaktanfragen
  for each row execute function public.kontaktanfragen_status_zeit();


-- ---------------------------------------------------------------------
-- 3. Zeilenrechte (RLS) und Rechte
--    chat_protokoll: Nur die Edge Function (Rolle service_role, umgeht RLS) legt Zeilen an und zählt sie.
--      Seit 10.12.2026 liest der Admin über die Website die ZAHLEN-Spalten (Spaltenrecht ohne frage und
--      antwort, Regel mit is_admin()) – für das Kosten-Dashboard. Die Texte bleiben nur im
--      Supabase-Dashboard lesbar. Besucher und Kunden: nichts.
--    kontaktanfragen: anlegen nur die Edge Function; der Admin liest alle und ändert nur status.
--    chatbot_einstellungen: nur der Admin liest und ändert (nur die Spalte modell).
--      Die Edge Function liest mit service_role. Anlegen und Löschen darf niemand über die Website.
-- ---------------------------------------------------------------------
alter table public.chat_protokoll        enable row level security;
alter table public.chatbot_einstellungen enable row level security;
alter table public.kontaktanfragen       enable row level security;

revoke all on table    public.chat_protokoll          from public, anon, authenticated;
revoke all on sequence public.chat_protokoll_id_seq   from public, anon, authenticated;
revoke all on table    public.chatbot_einstellungen   from public, anon, authenticated;
revoke all on table    public.kontaktanfragen         from public, anon, authenticated;
revoke all on sequence public.kontaktanfragen_id_seq  from public, anon, authenticated;

grant select, insert on table public.chat_protokoll to service_role;
grant usage on sequence public.chat_protokoll_id_seq to service_role;
grant select on table public.chatbot_einstellungen to service_role;
grant select, insert on table public.kontaktanfragen to service_role;
grant usage on sequence public.kontaktanfragen_id_seq to service_role;

-- Admin: nur die Zahlen-Spalten des Protokolls (NICHT frage, antwort)
grant select (id, erstellt_am, gespraech_id, frage_nr, modell, anweisung_version,
              tokens_ein, tokens_aus, tokens_cache_schreiben, tokens_cache_lesen, kosten_usd,
              status, fehlercode, antwortzeit_ms, seite, geraet, art, aktion)
  on table public.chat_protokoll to authenticated;

-- Admin: Kontaktanfragen lesen, nur den Status ändern
grant select on table public.kontaktanfragen to authenticated;
grant update (status) on table public.kontaktanfragen to authenticated;

drop policy if exists "chat_protokoll_admin_lesen" on public.chat_protokoll;
create policy "chat_protokoll_admin_lesen" on public.chat_protokoll
  for select to authenticated
  using ((select public.is_admin()));

drop policy if exists "kontaktanfragen_admin_lesen"   on public.kontaktanfragen;
drop policy if exists "kontaktanfragen_admin_aendern" on public.kontaktanfragen;
create policy "kontaktanfragen_admin_lesen" on public.kontaktanfragen
  for select to authenticated
  using ((select public.is_admin()));
create policy "kontaktanfragen_admin_aendern" on public.kontaktanfragen
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

grant select on table public.chatbot_einstellungen to authenticated;
grant update (modell) on table public.chatbot_einstellungen to authenticated;

drop policy if exists "chatbot_einstellungen_admin_lesen"  on public.chatbot_einstellungen;
drop policy if exists "chatbot_einstellungen_admin_aendern" on public.chatbot_einstellungen;

create policy "chatbot_einstellungen_admin_lesen" on public.chatbot_einstellungen
  for select to authenticated
  using (public.is_admin());

create policy "chatbot_einstellungen_admin_aendern" on public.chatbot_einstellungen
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());


-- ---------------------------------------------------------------------
-- 3a. Auswertungs-Ansichten für das Admin-Dashboard (Reiter „Chatbot“)
--     security_invoker: Es gelten die Rechte der lesenden Person – nur der Admin sieht Zeilen.
--     Nur Zahlen-Spalten, keine Texte. Zeiten in Europe/Berlin; „Monat“ = aktueller Kalendermonat.
-- ---------------------------------------------------------------------
drop view if exists public.chatbot_ueberblick;
create view public.chatbot_ueberblick with (security_invoker = true) as
with jetzt as (
  select (now() at time zone 'Europe/Berlin') as t
),
p as (
  select c.gespraech_id, c.art, c.status, c.fehlercode, c.aktion, c.kosten_usd,
         c.tokens_ein, c.tokens_aus, c.tokens_cache_schreiben, c.tokens_cache_lesen,
         (c.erstellt_am at time zone 'Europe/Berlin') as lokal
  from public.chat_protokoll as c
  where c.erstellt_am >= date_trunc('month', (select t from jetzt)) at time zone 'Europe/Berlin'
),
gespraeche as (
  select gespraech_id, sum(kosten_usd) as kosten
  from p
  where art = 'chat'
  group by gespraech_id
)
select
  (select t::date from jetzt)                                                      as heute,
  extract(day from (select t from jetzt))::int                                     as tag_im_monat,
  extract(day from date_trunc('month', (select t from jetzt))
                   + interval '1 month' - interval '1 day')::int                   as tage_im_monat,
  coalesce(sum(kosten_usd) filter (where lokal::date = (select t::date from jetzt)), 0) as kosten_heute,
  coalesce(sum(kosten_usd), 0)                                                     as kosten_monat,
  count(*) filter (where art = 'chat' and lokal::date = (select t::date from jetzt)) as fragen_heute,
  count(*) filter (where art = 'chat')                                             as fragen_monat,
  count(*) filter (where art = 'chat' and status in ('ok', 'rueckfall'))           as antworten_monat,
  count(*) filter (where art = 'chat' and status = 'fehler')                       as fehler_monat,
  count(*) filter (where art = 'chat' and status = 'abgewiesen')                   as abgewiesen_monat,
  count(*) filter (where art = 'chat' and aktion = 'kontaktformular')              as kontaktformular_angeboten,
  count(*) filter (where art = 'vorschlag')                                        as vorschlaege_monat,
  coalesce(sum(kosten_usd) filter (where art = 'vorschlag'), 0)                    as kosten_vorschlaege,
  coalesce(sum(tokens_ein), 0)                                                     as tokens_ein,
  coalesce(sum(tokens_aus), 0)                                                     as tokens_aus,
  coalesce(sum(tokens_cache_schreiben), 0)                                         as tokens_cache_schreiben,
  coalesce(sum(tokens_cache_lesen), 0)                                             as tokens_cache_lesen,
  (select count(*) from gespraeche)                                                as gespraeche,
  (select coalesce(avg(kosten), 0) from gespraeche)                                as kosten_je_gespraech,
  (select coalesce(max(kosten), 0) from gespraeche)                                as kosten_teuerstes_gespraech
from p;

drop view if exists public.chatbot_tage;
create view public.chatbot_tage with (security_invoker = true) as
select
  (c.erstellt_am at time zone 'Europe/Berlin')::date                     as tag,
  count(*) filter (where c.art = 'chat')                                 as fragen,
  count(*) filter (where c.art = 'chat' and c.status in ('ok', 'rueckfall')) as antworten,
  count(*) filter (where c.art = 'chat' and c.status in ('fehler', 'abgewiesen')) as ohne_antwort,
  coalesce(sum(c.kosten_usd), 0)                                         as kosten
from public.chat_protokoll as c
where c.erstellt_am >= now() - interval '30 days'
group by 1;

drop view if exists public.chatbot_seiten_geraete;
create view public.chatbot_seiten_geraete with (security_invoker = true) as
select 'seite'::text as merkmal, coalesce(c.seite, '(unbekannt)') as wert, count(*) as fragen
from public.chat_protokoll as c
where c.art = 'chat' and c.erstellt_am >= now() - interval '30 days'
group by 2
union all
select 'geraet'::text, coalesce(c.geraet, '(unbekannt)'), count(*)
from public.chat_protokoll as c
where c.art = 'chat' and c.erstellt_am >= now() - interval '30 days'
group by 2;

drop view if exists public.chatbot_modelle_versionen;
create view public.chatbot_modelle_versionen with (security_invoker = true) as
select
  coalesce(c.modell, '(kein Modell)') as modell,
  c.anweisung_version,
  c.art,
  count(*)                            as anfragen,
  coalesce(sum(c.kosten_usd), 0)      as kosten,
  coalesce(sum(c.tokens_ein), 0)      as tokens_ein,
  coalesce(sum(c.tokens_aus), 0)      as tokens_aus,
  coalesce(sum(c.tokens_cache_lesen), 0) as tokens_cache_lesen
from public.chat_protokoll as c
where c.erstellt_am >= date_trunc('month', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin'
group by 1, 2, 3;

revoke all on public.chatbot_ueberblick, public.chatbot_tage, public.chatbot_seiten_geraete,
              public.chatbot_modelle_versionen from public, anon, authenticated;
grant select on public.chatbot_ueberblick, public.chatbot_tage, public.chatbot_seiten_geraete,
                public.chatbot_modelle_versionen to authenticated;


-- ---------------------------------------------------------------------
-- 4. Zeitauftrag einschalten (pg_cron) – wie in supabase/statistik.sql
--    Falls dieser Befehl abgelehnt wird: in Supabase unter Integrations → Cron einschalten
--    und die Datei danach noch einmal ausführen.
-- ---------------------------------------------------------------------
create extension if not exists pg_cron with schema pg_catalog;


-- ---------------------------------------------------------------------
-- 5. Täglich um 03:27 Uhr (UTC) Zeilen, die älter als 30 Tage sind, vom Gespräch lösen (seit 11.12.2026):
--    Frage, Antwort, Seite und Gerät leeren, gespraech_id je Gespräch durch eine neue Zufallskennung
--    ersetzen (Pflichtfeld; die Zeilen eines alten Gesprächs bleiben zusammen), anonymisiert_am setzen.
--    Die Zahlen (Modell, Version, Tokens, Kosten, Status, Zeit) bleiben für die Kostenübersicht.
--    Der Name des Auftrags bleibt, damit er den alten Auftrag ersetzt.
--    cron.schedule mit festem Namen ersetzt einen vorhandenen Auftrag gleichen Namens.
--    Prüfen: select jobname, schedule, command from cron.job;
-- ---------------------------------------------------------------------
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


-- 5a. Täglich um 03:37 Uhr (UTC) erledigte Kontaktanfragen löschen, die seit mehr als 30 Tagen erledigt sind.
--     Offene Anfragen (status = 'neu') bleiben.
select cron.schedule(
  'kontaktanfragen_erledigt_nach_30_tagen_loeschen',
  '37 3 * * *',
  $$delete from public.kontaktanfragen
    where status = 'erledigt' and erledigt_am < now() - interval '30 days'$$
);


-- ---------------------------------------------------------------------
-- 6. Prüfen (nach dem Ausführen)
--    select * from public.chatbot_einstellungen;          -- eine Zeile: 1 | haiku | …
--    select jobname, schedule from cron.job;              -- enthält chat_texte_nach_30_tagen_leeren
--                                                         -- und kontaktanfragen_erledigt_nach_30_tagen_loeschen
--    select * from public.chatbot_ueberblick;             -- im SQL Editor (Rolle postgres) eine Zeile mit Zahlen
--    Gegenprobe: Besucher und Kunden bekommen über die Website 0 Zeilen (siehe chatbot_pruefliste.md).
-- ---------------------------------------------------------------------
