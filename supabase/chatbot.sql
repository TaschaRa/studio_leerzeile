-- =====================================================================
-- studio.leerzeile – Chatbot (Tabellen chat_protokoll und chatbot_einstellungen) für Supabase
-- Quelle: datenmodell.md (Tabellen chat_protokoll und chatbot_einstellungen, Abschnitte 4 und 7)
-- und chatbot_regeln.md. Änderungen zuerst dort.
--
-- Ausführen im SQL Editor von Supabase, NACH supabase/schema.sql (braucht public.is_admin()).
-- Darf mehrfach laufen:
--   - Tabellen nur anlegen, wenn sie fehlen; Prüfregeln, Trigger, Regeln und der Zeitauftrag
--     werden jedes Mal neu gesetzt (entfernt nur Regeln, keine Zeilen)
--   - die Startzeile der Einstellung nur anlegen, wenn sie fehlt (eine Admin-Wahl bleibt erhalten)
--   - Rechte erst zurücknehmen, dann ausdrücklich vergeben
--   - Gelöscht wird nichts; der Zeitauftrag leert nur Gesprächstexte, die älter als 30 Tage sind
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

-- schnelles Zählen der Antworten der letzten Stunde (Stundengrenze in der Funktion)
create index if not exists chat_protokoll_erstellt_am_idx on public.chat_protokoll (erstellt_am);


-- ---------------------------------------------------------------------
-- 3. Zeilenrechte (RLS) und Rechte
--    chat_protokoll: RLS an, KEINE Regeln – über die Website kann niemand etwas lesen oder schreiben.
--      Nur die Edge Function (Rolle service_role, umgeht RLS) legt Zeilen an und zählt sie.
--      Gelesen wird nur im Supabase-Dashboard.
--    chatbot_einstellungen: nur der Admin liest und ändert (nur die Spalte modell).
--      Die Edge Function liest mit service_role. Anlegen und Löschen darf niemand über die Website.
-- ---------------------------------------------------------------------
alter table public.chat_protokoll        enable row level security;
alter table public.chatbot_einstellungen enable row level security;

revoke all on table    public.chat_protokoll        from public, anon, authenticated;
revoke all on sequence public.chat_protokoll_id_seq from public, anon, authenticated;
revoke all on table    public.chatbot_einstellungen from public, anon, authenticated;

grant select, insert on table public.chat_protokoll to service_role;
grant usage on sequence public.chat_protokoll_id_seq to service_role;
grant select on table public.chatbot_einstellungen to service_role;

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
-- 4. Zeitauftrag einschalten (pg_cron) – wie in supabase/statistik.sql
--    Falls dieser Befehl abgelehnt wird: in Supabase unter Integrations → Cron einschalten
--    und die Datei danach noch einmal ausführen.
-- ---------------------------------------------------------------------
create extension if not exists pg_cron with schema pg_catalog;


-- ---------------------------------------------------------------------
-- 5. Täglich um 03:27 Uhr (UTC) Frage und Antwort leeren, wenn die Zeile älter als 30 Tage ist.
--    Die Zahlen (Modell, Tokens, Kosten, Status, Zeit, Seite, Gerät) bleiben.
--    cron.schedule mit festem Namen ersetzt einen vorhandenen Auftrag gleichen Namens.
--    Prüfen: select jobname, schedule, command from cron.job;
-- ---------------------------------------------------------------------
select cron.schedule(
  'chat_texte_nach_30_tagen_leeren',
  '27 3 * * *',
  $$update public.chat_protokoll set frage = null, antwort = null
    where erstellt_am < now() - interval '30 days' and (frage is not null or antwort is not null)$$
);


-- ---------------------------------------------------------------------
-- 6. Prüfen (nach dem Ausführen)
--    select * from public.chatbot_einstellungen;          -- eine Zeile: 1 | haiku | …
--    select jobname, schedule from cron.job;              -- enthält chat_texte_nach_30_tagen_leeren
-- ---------------------------------------------------------------------
