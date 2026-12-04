-- =====================================================================
-- studio.leerzeile – Statistik (Tabelle events) für Supabase
-- Quelle: datenmodell.md (Tabelle events, Abschnitte 4 und 7) und implementierungsplan.md.
-- Änderungen zuerst dort.
--
-- Ausführen im SQL Editor von Supabase, NACH supabase/schema.sql (braucht public.is_admin()).
-- Darf mehrfach laufen:
--   - Tabelle nur anlegen, wenn sie fehlt; Prüfregeln, Funktionen, Regeln, Ansichten und
--     der Zeitauftrag werden jedes Mal neu gesetzt (entfernt nur Regeln, keine Zeilen)
--   - Rechte erst zurücknehmen, dann ausdrücklich vergeben
--   - Gelöscht werden nur Ereignisse, die älter als 30 Tage sind (Zeitauftrag, Abschnitt 8)
-- Keine Schlüssel, keine Passwörter, keine Personendaten in dieser Datei.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Tabelle
--    Bewusst ohne Fremdschlüssel und ohne Kunden-ID: kein Ereignis gehört zu einer Person.
--    id und occurred_at setzt nur die Datenbank (der Browser darf sie nicht mitschicken, Abschnitt 4).
-- ---------------------------------------------------------------------
create table if not exists public.events (
  id             bigint generated always as identity primary key,
  event          text        not null,
  occurred_at    timestamptz not null default now(),
  session_id     uuid        not null,
  page           text,
  item_id        text,
  item_variant   text,
  quantity       integer,
  value_cents    integer,
  transaction_id text
);


-- ---------------------------------------------------------------------
-- 2. Prüfregeln – gelten für jeden, der schreibt (auch für Fehler im eigenen Code).
--    Neu setzen, damit Änderungen beim erneuten Ausführen greifen.
--    Kein freies Textfeld: Jede Spalte hat ein festes, enges Format. So lässt sich kein Name,
--    keine E-Mail-Adresse (kein "@", keine Großbuchstaben im Pfad) und kein Eingabetext ablegen.
-- ---------------------------------------------------------------------
alter table public.events drop constraint if exists events_event_check;
alter table public.events add  constraint events_event_check
  check (event in ('page_view', 'view_item', 'add_to_cart', 'remove_from_cart', 'view_cart', 'purchase'));

-- Pfad nur ab /website/, klein, ohne Parameter (?), ohne Anker (#), ohne ".." , höchstens 200 Zeichen
alter table public.events drop constraint if exists events_page_check;
alter table public.events add  constraint events_page_check
  check (page is null or (
    char_length(page) <= 200
    and page ~ '^/website/([a-z0-9_-]+/)*([a-z0-9_-]+\.html)?$'
  ));

-- Produkt-ID wie in products.id (z. B. ST-SCH-001); SKU = Produkt-ID + "-" + Farbkürzel (z. B. ST-SCH-001-AN)
alter table public.events drop constraint if exists events_item_check;
alter table public.events add  constraint events_item_check
  check (
    (item_id is null or item_id ~ '^ST-[A-Z]{2,3}-[0-9]{3}$')
    and (item_variant is null or (
      item_variant ~ '^ST-[A-Z]{2,3}-[0-9]{3}-[A-Z]{2}$'
      and item_id is not null
      and left(item_variant, char_length(item_id) + 1) = item_id || '-'
    ))
  );

alter table public.events drop constraint if exists events_zahlen_check;
alter table public.events add  constraint events_zahlen_check
  check (
    (quantity    is null or quantity    between 1 and 10)
    and (value_cents is null or value_cents between 0 and 1000000)
  );

-- Bestellnummer der Demo: "demo-" + zufällige UUID (klein geschrieben)
alter table public.events drop constraint if exists events_transaction_check;
alter table public.events add  constraint events_transaction_check
  check (transaction_id is null
         or transaction_id ~ '^demo-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');

-- Welche Felder zu welchem Ereignis gehören (alle anderen müssen leer sein)
alter table public.events drop constraint if exists events_felder_check;
alter table public.events add  constraint events_felder_check
  check (case event
    when 'page_view' then
      page is not null and item_id is null and item_variant is null
      and quantity is null and value_cents is null and transaction_id is null
    when 'view_item' then
      page is not null and item_id is not null and item_variant is null
      and quantity is null and value_cents is null and transaction_id is null
    when 'add_to_cart' then
      page is null and item_id is not null and item_variant is not null
      and quantity is not null and value_cents is not null and transaction_id is null
    when 'remove_from_cart' then
      page is null and item_id is not null and item_variant is not null
      and quantity is not null and value_cents is not null and transaction_id is null
    when 'view_cart' then
      page is not null and item_id is null and item_variant is null
      and quantity is null and value_cents is not null and transaction_id is null
    when 'purchase' then
      page is null and item_id is not null and item_variant is not null
      and quantity is not null and value_cents is not null and transaction_id is not null
    else false
  end);

-- Eine Bestellposition zählt nur einmal (Schutz gegen doppeltes Absenden derselben Bestellung)
create unique index if not exists events_purchase_zeile_uq
  on public.events (transaction_id, item_variant)
  where event = 'purchase';

-- Für Auswertungen, das Löschen nach 30 Tagen und die Grenze je Sitzung
create index if not exists events_occurred_at_idx         on public.events (occurred_at);
create index if not exists events_session_occurred_at_idx on public.events (session_id, occurred_at);


-- ---------------------------------------------------------------------
-- 3. Mengengrenzen gegen Fluten der Tabelle
--    a) je Sitzung höchstens 300 Ereignisse pro Stunde (bremst Schleifen und einfache Massen-Einträge)
--    b) insgesamt höchstens 1.000 Ereignisse pro Stunde (wer für jede Anfrage eine neue
--       Sitzungs-ID erfindet, umgeht a) – b) hält dann wenigstens die Datenbank klein;
--       die Statistik dieser Stunde ist dann aber unvollständig)
--    security definer: muss zählen können, obwohl Besucher events nicht lesen dürfen.
--    Die Funktion liefert nichts nach außen außer der Ablehnung.
-- ---------------------------------------------------------------------
create or replace function public.events_grenze_je_sitzung()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (
    select count(*)
    from public.events
    where session_id = new.session_id
      and occurred_at > now() - interval '1 hour'
  ) >= 300 then
    raise exception 'Zu viele Ereignisse für diese Sitzung' using errcode = 'P0001';
  end if;

  if (
    select count(*)
    from public.events
    where occurred_at > now() - interval '1 hour'
  ) >= 1000 then
    raise exception 'Zu viele Ereignisse insgesamt' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

-- Läuft nur über den Trigger, niemand ruft sie direkt auf
revoke execute on function public.events_grenze_je_sitzung() from public, anon, authenticated;

drop trigger if exists events_grenze_je_sitzung on public.events;
create trigger events_grenze_je_sitzung
  before insert on public.events
  for each row execute function public.events_grenze_je_sitzung();


-- ---------------------------------------------------------------------
-- 4. Zeilenrechte (RLS) einschalten und Rechte ausdrücklich vergeben
--    Supabase gibt neuen Tabellen oft Standardrechte – deshalb erst alles zurücknehmen.
--    Besucher und Angemeldete: nur anlegen, nur diese Spalten (nicht id, nicht occurred_at).
--    Angemeldete zusätzlich lesen und löschen – die Zeilenregeln lassen dabei nur den Admin durch.
--    Ändern (update) bekommt niemand.
-- ---------------------------------------------------------------------
alter table public.events enable row level security;

revoke all on table public.events from public, anon, authenticated;
revoke all on sequence public.events_id_seq from public, anon, authenticated;

grant insert (event, session_id, page, item_id, item_variant, quantity, value_cents, transaction_id)
  on table public.events to anon, authenticated;
grant select, delete on table public.events to authenticated;


-- ---------------------------------------------------------------------
-- 5. Regeln (Policies) – jede wird neu gesetzt
--    Anlegen: Besucher immer (die Einwilligung prüft der Browser, die Werte prüfen die Regeln oben);
--             Angemeldete nur, wenn sie KEIN Admin sind (der Admin sendet nichts).
--             Zwei getrennte Regeln, weil Besucher is_admin() nicht aufrufen dürfen.
--    Lesen und Löschen: nur der Admin.
-- ---------------------------------------------------------------------
drop policy if exists "events: Besucher legen an" on public.events;
create policy "events: Besucher legen an" on public.events
  for insert to anon
  with check (true);

drop policy if exists "events: Angemeldete ohne Admin legen an" on public.events;
create policy "events: Angemeldete ohne Admin legen an" on public.events
  for insert to authenticated
  with check (not (select public.is_admin()));

drop policy if exists "events: Admin liest" on public.events;
create policy "events: Admin liest" on public.events
  for select to authenticated
  using ((select public.is_admin()));

drop policy if exists "events: Admin löscht" on public.events;
create policy "events: Admin löscht" on public.events
  for delete to authenticated
  using ((select public.is_admin()));


-- ---------------------------------------------------------------------
-- 6. Auswertungen als Ansichten (Views), immer die letzten 30 Tage
--    security_invoker = true: Die Ansicht liest mit den Rechten der fragenden Person –
--    die Zeilenregeln von events gelten also auch hier (nur der Admin sieht Zahlen).
--    Tage nach deutscher Zeit (Europe/Berlin). Quoten in Prozent, eine Nachkommastelle.
-- ---------------------------------------------------------------------

-- 6.1 Überblick: Besuche, Trichter und Quoten in einer Zeile
create or replace view public.statistik_ueberblick
with (security_invoker = true) as
with e as (
  select * from public.events
  where occurred_at >= now() - interval '30 days'
),
s as (
  select
    count(distinct session_id) filter (where event = 'page_view')   as besuche,
    count(distinct session_id) filter (where event = 'view_item')   as besuche_mit_produktansicht,
    count(distinct session_id) filter (where event = 'add_to_cart') as besuche_mit_warenkorb,
    count(distinct session_id) filter (where event = 'view_cart')   as besuche_mit_warenkorbansicht,
    count(distinct session_id) filter (where event = 'purchase')    as besuche_mit_bestellung,
    count(distinct transaction_id)                                  as bestellungen
  from e
)
select
  s.*,
  round(100.0 * besuche_mit_warenkorb  / nullif(besuche, 0), 1)                          as warenkorb_quote_prozent,
  round(100.0 * besuche_mit_bestellung / nullif(besuche, 0), 1)                          as bestell_quote_prozent,
  round(100.0 - 100.0 * besuche_mit_bestellung / nullif(besuche_mit_warenkorbansicht, 0), 1) as abbruch_warenkorb_prozent,
  (besuche < 10)                                                                          as zu_wenige_daten
from s;

-- 6.2 Je Tag
create or replace view public.statistik_tage
with (security_invoker = true) as
select
  (occurred_at at time zone 'Europe/Berlin')::date                     as tag,
  count(distinct session_id) filter (where event = 'page_view')         as besuche,
  count(*)                   filter (where event = 'page_view')         as seitenaufrufe,
  count(distinct session_id) filter (where event = 'add_to_cart')       as besuche_mit_warenkorb,
  count(distinct transaction_id)                                        as bestellungen
from public.events
where occurred_at >= now() - interval '30 days'
group by 1
order by 1 desc;

-- 6.3 Je Produkt (Name aus products; der Admin sieht auch inaktive)
create or replace view public.statistik_produkte
with (security_invoker = true) as
select
  e.item_id                                                                    as produkt_id,
  p.name                                                                       as produkt_name,
  count(*)                   filter (where e.event = 'view_item')              as ansichten,
  coalesce(sum(e.quantity)   filter (where e.event = 'add_to_cart'), 0)        as in_warenkorb_stueck,
  coalesce(sum(e.quantity)   filter (where e.event = 'remove_from_cart'), 0)   as entfernt_stueck,
  coalesce(sum(e.quantity)   filter (where e.event = 'purchase'), 0)           as bestellt_stueck,
  round(100.0 * count(distinct e.session_id) filter (where e.event = 'add_to_cart')
        / nullif(count(distinct e.session_id) filter (where e.event = 'view_item'), 0), 1)
                                                                               as warenkorb_quote_prozent
from public.events as e
left join public.products as p on p.id = e.item_id
where e.occurred_at >= now() - interval '30 days'
  and e.item_id is not null
group by e.item_id, p.name
order by ansichten desc, e.item_id;

-- 6.4 Ausstiegsseiten: letzte Seite jedes Besuchs
create or replace view public.statistik_ausstieg
with (security_invoker = true) as
with letzte as (
  select distinct on (session_id) session_id, page
  from public.events
  where event = 'page_view'
    and occurred_at >= now() - interval '30 days'
  order by session_id, occurred_at desc, id desc
)
select page as seite, count(*) as besuche
from letzte
group by page
order by besuche desc, page;

-- Ansichten: nur Angemeldete dürfen sie abfragen (Zahlen bekommt trotzdem nur der Admin, siehe oben)
revoke all on table
  public.statistik_ueberblick, public.statistik_tage, public.statistik_produkte, public.statistik_ausstieg
from public, anon, authenticated;
grant select on table
  public.statistik_ueberblick, public.statistik_tage, public.statistik_produkte, public.statistik_ausstieg
to authenticated;


-- ---------------------------------------------------------------------
-- 7. Zeitauftrag einschalten (pg_cron)
--    Falls dieser Befehl abgelehnt wird: in Supabase unter Integrations → Cron einschalten
--    und die Datei danach noch einmal ausführen.
-- ---------------------------------------------------------------------
create extension if not exists pg_cron with schema pg_catalog;


-- ---------------------------------------------------------------------
-- 8. Täglich um 03:17 Uhr (UTC) alles löschen, was älter als 30 Tage ist.
--    cron.schedule mit festem Namen ersetzt einen vorhandenen Auftrag gleichen Namens –
--    beim erneuten Ausführen entsteht also kein zweiter Auftrag.
--    Prüfen: select jobname, schedule, command from cron.job;
-- ---------------------------------------------------------------------
select cron.schedule(
  'statistik_nach_30_tagen_loeschen',
  '17 3 * * *',
  $$delete from public.events where occurred_at < now() - interval '30 days'$$
);
