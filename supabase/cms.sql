-- =====================================================================
-- studio.leerzeile – Mini-CMS (Tabellen faq_eintraege, aktionsbanner, cms_protokoll) für Supabase
-- Stand Tag 56 (2026-12-14). Quelle: datenmodell.md (Tabellen faq_eintraege, aktionsbanner,
-- cms_protokoll, Abschnitte 4 und 7). Änderungen zuerst dort.
--
-- Ausführen im SQL Editor von Supabase, NACH supabase/schema.sql (braucht public.is_admin()).
-- Legt nur NEUE Tabellen, Funktionen, Trigger, Regeln und einen NEUEN Zeitauftrag an.
-- Bestehende Tabellen, Rollen, Regeln und Zeitaufträge werden nicht verändert.
-- Darf mehrfach laufen:
--   - Tabellen nur anlegen, wenn sie fehlen; Prüfregeln, Trigger, Regeln und der Zeitauftrag
--     werden jedes Mal neu gesetzt (entfernt nur Regeln dieser drei Tabellen, keine Zeilen)
--   - die 9 Startfragen nur, wenn faq_eintraege leer ist (Änderungen des Admins bleiben)
--   - Rechte erst zurücknehmen, dann ausdrücklich vergeben
--   - Gelöscht wird nur durch den Zeitauftrag: Protokollzeilen, die älter als 12 Monate sind
-- Keine Schlüssel, keine Passwörter, keine Personendaten in dieser Datei.
-- Gegenprobe danach: supabase/cms_gegenprobe.sql
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Tabellen
-- ---------------------------------------------------------------------
create table if not exists public.faq_eintraege (
  id                 bigint      generated always as identity primary key,
  position           smallint    not null default 100,
  frage              text        not null,
  antwort            text        not null,
  frage_einfach      text,
  antwort_einfach    text,
  status             text        not null default 'entwurf',
  erstellt_am        timestamptz not null default now(),
  geaendert_am       timestamptz not null default now(),
  veroeffentlicht_am timestamptz
);

create table if not exists public.aktionsbanner (
  id                 bigint      generated always as identity primary key,
  text               text        not null,
  text_einfach       text,
  link_ziel          text,
  link_text          text,
  start_am           timestamptz not null,
  ende_am            timestamptz not null,
  status             text        not null default 'entwurf',
  erstellt_am        timestamptz not null default now(),
  geaendert_am       timestamptz not null default now(),
  veroeffentlicht_am timestamptz
);

-- Bewusst ohne Fremdschlüssel: das Protokoll überdauert gelöschte Einträge.
create table if not exists public.cms_protokoll (
  id            bigint      generated always as identity primary key,
  inhaltsart    text        not null,
  eintrag_id    bigint      not null,
  aktion        text        not null,
  alte_fassung  jsonb,
  geaendert_von uuid,
  geaendert_am  timestamptz not null default now()
);


-- ---------------------------------------------------------------------
-- 2. Prüfregeln
-- ---------------------------------------------------------------------
alter table public.faq_eintraege drop constraint if exists faq_eintraege_position_check;
alter table public.faq_eintraege add  constraint faq_eintraege_position_check check (position between 1 and 999);
alter table public.faq_eintraege drop constraint if exists faq_eintraege_frage_check;
alter table public.faq_eintraege add  constraint faq_eintraege_frage_check
  check (char_length(btrim(frage)) between 5 and 200);
alter table public.faq_eintraege drop constraint if exists faq_eintraege_antwort_check;
alter table public.faq_eintraege add  constraint faq_eintraege_antwort_check
  check (char_length(btrim(antwort)) between 1 and 1000);
alter table public.faq_eintraege drop constraint if exists faq_eintraege_frage_einfach_check;
alter table public.faq_eintraege add  constraint faq_eintraege_frage_einfach_check
  check (frage_einfach is null or char_length(btrim(frage_einfach)) between 5 and 200);
alter table public.faq_eintraege drop constraint if exists faq_eintraege_antwort_einfach_check;
alter table public.faq_eintraege add  constraint faq_eintraege_antwort_einfach_check
  check (antwort_einfach is null or char_length(btrim(antwort_einfach)) between 1 and 1000);
alter table public.faq_eintraege drop constraint if exists faq_eintraege_status_check;
alter table public.faq_eintraege add  constraint faq_eintraege_status_check
  check (status in ('entwurf', 'veroeffentlicht'));

alter table public.aktionsbanner drop constraint if exists aktionsbanner_text_check;
alter table public.aktionsbanner add  constraint aktionsbanner_text_check
  check (char_length(btrim(text)) between 5 and 160);
alter table public.aktionsbanner drop constraint if exists aktionsbanner_text_einfach_check;
alter table public.aktionsbanner add  constraint aktionsbanner_text_einfach_check
  check (text_einfach is null or char_length(btrim(text_einfach)) between 5 and 160);
-- nur Seiten des Shops (relativ zu website/), nie die Admin-Seite, nie fremde Adressen
alter table public.aktionsbanner drop constraint if exists aktionsbanner_link_ziel_check;
alter table public.aktionsbanner add  constraint aktionsbanner_link_ziel_check
  check (link_ziel is null or (
    link_ziel ~ '^(produkte/[a-z0-9_]+\.html|[a-z0-9_-]+\.html|kategorie\.html\?id=(SCH|NP|OA|SG))$'
    and link_ziel <> 'admin.html'));
alter table public.aktionsbanner drop constraint if exists aktionsbanner_link_text_check;
alter table public.aktionsbanner add  constraint aktionsbanner_link_text_check
  check (link_text is null or char_length(btrim(link_text)) between 2 and 40);
alter table public.aktionsbanner drop constraint if exists aktionsbanner_link_paar_check;
alter table public.aktionsbanner add  constraint aktionsbanner_link_paar_check
  check ((link_ziel is null) = (link_text is null));
alter table public.aktionsbanner drop constraint if exists aktionsbanner_zeitraum_check;
alter table public.aktionsbanner add  constraint aktionsbanner_zeitraum_check check (ende_am > start_am);
alter table public.aktionsbanner drop constraint if exists aktionsbanner_status_check;
alter table public.aktionsbanner add  constraint aktionsbanner_status_check
  check (status in ('entwurf', 'veroeffentlicht'));

alter table public.cms_protokoll drop constraint if exists cms_protokoll_inhaltsart_check;
alter table public.cms_protokoll add  constraint cms_protokoll_inhaltsart_check
  check (inhaltsart in ('faq', 'banner'));
alter table public.cms_protokoll drop constraint if exists cms_protokoll_aktion_check;
alter table public.cms_protokoll add  constraint cms_protokoll_aktion_check
  check (aktion in ('anlegen', 'aendern', 'veroeffentlichen', 'zurueckziehen', 'loeschen'));

create index if not exists faq_eintraege_status_position_idx on public.faq_eintraege (status, position);
create index if not exists aktionsbanner_status_start_idx    on public.aktionsbanner (status, start_am);
create index if not exists cms_protokoll_eintrag_idx         on public.cms_protokoll (inhaltsart, eintrag_id, geaendert_am);
create index if not exists cms_protokoll_geaendert_am_idx    on public.cms_protokoll (geaendert_am);


-- ---------------------------------------------------------------------
-- 3. Zeitstempel: setzt immer die Datenbank, nie die Website
--    erstellt_am bleibt beim Ändern erhalten; veroeffentlicht_am beim Wechsel auf
--    'veroeffentlicht' = jetzt, im Entwurf leer.
-- ---------------------------------------------------------------------
create or replace function public.cms_zeitstempel()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.erstellt_am := now();
  else
    new.erstellt_am := old.erstellt_am;
  end if;
  new.geaendert_am := now();
  if new.status = 'veroeffentlicht' then
    if tg_op = 'INSERT' or old.status is distinct from 'veroeffentlicht' then
      new.veroeffentlicht_am := now();
    else
      new.veroeffentlicht_am := old.veroeffentlicht_am;
    end if;
  else
    new.veroeffentlicht_am := null;
  end if;
  return new;
end;
$$;
revoke execute on function public.cms_zeitstempel() from public, anon, authenticated;

drop trigger if exists faq_eintraege_zeitstempel on public.faq_eintraege;
create trigger faq_eintraege_zeitstempel
  before insert or update on public.faq_eintraege
  for each row execute function public.cms_zeitstempel();

drop trigger if exists aktionsbanner_zeitstempel on public.aktionsbanner;
create trigger aktionsbanner_zeitstempel
  before insert or update on public.aktionsbanner
  for each row execute function public.cms_zeitstempel();


-- ---------------------------------------------------------------------
-- 4. Änderungsprotokoll (Trigger nach jeder Änderung)
--    security definer: schreibt mit den Rechten des Eigentümers in cms_protokoll – sonst
--    dürfte dort niemand schreiben. geaendert_von = auth.uid() (Konto-ID; leer im SQL Editor).
--    Aktion: anlegen / loeschen / veroeffentlichen / zurueckziehen / aendern.
--    Ein Speichern ohne inhaltliche Änderung (nur Zeitstempel) wird nicht protokolliert.
-- ---------------------------------------------------------------------
create or replace function public.cms_protokollieren()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  art    text := case tg_table_name when 'faq_eintraege' then 'faq' else 'banner' end;
  aktion text;
  alt    jsonb;
  eid    bigint;
begin
  if tg_op = 'INSERT' then
    aktion := 'anlegen';  alt := null;           eid := new.id;
  elsif tg_op = 'DELETE' then
    aktion := 'loeschen'; alt := to_jsonb(old);  eid := old.id;
  else
    if (to_jsonb(new) - array['geaendert_am', 'veroeffentlicht_am'])
       = (to_jsonb(old) - array['geaendert_am', 'veroeffentlicht_am']) then
      return null;
    end if;
    alt := to_jsonb(old);
    eid := new.id;
    if new.status is distinct from old.status then
      aktion := case when new.status = 'veroeffentlicht' then 'veroeffentlichen' else 'zurueckziehen' end;
    else
      aktion := 'aendern';
    end if;
  end if;

  insert into public.cms_protokoll (inhaltsart, eintrag_id, aktion, alte_fassung, geaendert_von)
  values (art, eid, aktion, alt, (select auth.uid()));
  return null;
end;
$$;
revoke execute on function public.cms_protokollieren() from public, anon, authenticated;

drop trigger if exists faq_eintraege_protokoll on public.faq_eintraege;
create trigger faq_eintraege_protokoll
  after insert or update or delete on public.faq_eintraege
  for each row execute function public.cms_protokollieren();

drop trigger if exists aktionsbanner_protokoll on public.aktionsbanner;
create trigger aktionsbanner_protokoll
  after insert or update or delete on public.aktionsbanner
  for each row execute function public.cms_protokollieren();


-- ---------------------------------------------------------------------
-- 5. Zeilenrechte (RLS) und Rechte
--    Besucher (anon) und Kunden: nur Veröffentlichtes lesen (Banner nur im Zeitraum).
--    Admin (is_admin(), nur "to authenticated" – anon darf is_admin() nicht ausführen):
--    alles lesen, anlegen, ändern, veröffentlichen, zurückziehen, löschen.
--    cms_protokoll: nur der Admin liest; schreiben nur der Trigger; ändern und löschen
--    niemand über die Website (nur der Zeitauftrag, Abschnitt 7).
-- ---------------------------------------------------------------------
alter table public.faq_eintraege enable row level security;
alter table public.aktionsbanner enable row level security;
alter table public.cms_protokoll enable row level security;

revoke all on table    public.faq_eintraege        from public, anon, authenticated;
revoke all on table    public.aktionsbanner        from public, anon, authenticated;
revoke all on table    public.cms_protokoll        from public, anon, authenticated;
revoke all on sequence public.faq_eintraege_id_seq from public, anon, authenticated;
revoke all on sequence public.aktionsbanner_id_seq from public, anon, authenticated;
revoke all on sequence public.cms_protokoll_id_seq from public, anon, authenticated;

grant select on table public.faq_eintraege to anon, authenticated;
grant insert (position, frage, antwort, frage_einfach, antwort_einfach, status)
  on table public.faq_eintraege to authenticated;
grant update (position, frage, antwort, frage_einfach, antwort_einfach, status)
  on table public.faq_eintraege to authenticated;
grant delete on table public.faq_eintraege to authenticated;
grant usage on sequence public.faq_eintraege_id_seq to authenticated;

grant select on table public.aktionsbanner to anon, authenticated;
grant insert (text, text_einfach, link_ziel, link_text, start_am, ende_am, status)
  on table public.aktionsbanner to authenticated;
grant update (text, text_einfach, link_ziel, link_text, start_am, ende_am, status)
  on table public.aktionsbanner to authenticated;
grant delete on table public.aktionsbanner to authenticated;
grant usage on sequence public.aktionsbanner_id_seq to authenticated;

grant select on table public.cms_protokoll to authenticated;

drop policy if exists "faq_eintraege_alle_lesen"     on public.faq_eintraege;
drop policy if exists "faq_eintraege_admin_lesen"    on public.faq_eintraege;
drop policy if exists "faq_eintraege_admin_anlegen"  on public.faq_eintraege;
drop policy if exists "faq_eintraege_admin_aendern"  on public.faq_eintraege;
drop policy if exists "faq_eintraege_admin_loeschen" on public.faq_eintraege;
create policy "faq_eintraege_alle_lesen" on public.faq_eintraege
  for select to anon, authenticated
  using (status = 'veroeffentlicht');
create policy "faq_eintraege_admin_lesen" on public.faq_eintraege
  for select to authenticated
  using ((select public.is_admin()));
create policy "faq_eintraege_admin_anlegen" on public.faq_eintraege
  for insert to authenticated
  with check ((select public.is_admin()));
create policy "faq_eintraege_admin_aendern" on public.faq_eintraege
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
create policy "faq_eintraege_admin_loeschen" on public.faq_eintraege
  for delete to authenticated
  using ((select public.is_admin()));

drop policy if exists "aktionsbanner_alle_lesen"     on public.aktionsbanner;
drop policy if exists "aktionsbanner_admin_lesen"    on public.aktionsbanner;
drop policy if exists "aktionsbanner_admin_anlegen"  on public.aktionsbanner;
drop policy if exists "aktionsbanner_admin_aendern"  on public.aktionsbanner;
drop policy if exists "aktionsbanner_admin_loeschen" on public.aktionsbanner;
create policy "aktionsbanner_alle_lesen" on public.aktionsbanner
  for select to anon, authenticated
  using (status = 'veroeffentlicht' and start_am <= now() and ende_am > now());
create policy "aktionsbanner_admin_lesen" on public.aktionsbanner
  for select to authenticated
  using ((select public.is_admin()));
create policy "aktionsbanner_admin_anlegen" on public.aktionsbanner
  for insert to authenticated
  with check ((select public.is_admin()));
create policy "aktionsbanner_admin_aendern" on public.aktionsbanner
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
create policy "aktionsbanner_admin_loeschen" on public.aktionsbanner
  for delete to authenticated
  using ((select public.is_admin()));

drop policy if exists "cms_protokoll_admin_lesen" on public.cms_protokoll;
create policy "cms_protokoll_admin_lesen" on public.cms_protokoll
  for select to authenticated
  using ((select public.is_admin()));


-- ---------------------------------------------------------------------
-- 6. Startdaten: die 9 Fragen aus website/faq.html (wortgleich), nur wenn die Tabelle leer ist.
--    Das Protokoll vermerkt sie als "anlegen" ohne Konto-ID (SQL Editor).
-- ---------------------------------------------------------------------
insert into public.faq_eintraege (position, frage, antwort, frage_einfach, antwort_einfach, status)
select v.position, v.frage, v.antwort, v.frage_einfach, v.antwort_einfach, 'veroeffentlicht'
from (values
  (10::smallint, 'Ist das ein echter Shop?',
   'Nein. studio.leerzeile ist ein Demo-Shop aus einer Weiterbildung. Es gibt keine echten Bestellungen, und es wird nichts bezahlt. Alle Produkte, Preise und Firmendaten sind erfunden.',
   'Kann ich hier wirklich etwas kaufen?',
   'Nein. Das ist ein Übungs-Shop. Sie können hier nichts kaufen. Sie bezahlen hier nichts. Alle Produkte und Preise sind erfunden.'),
  (20::smallint, 'Was kostet der Versand?',
   'Der Versand kostet 4,90 €. Ab 50 € Warenwert ist der Versand kostenfrei (Demo-Angabe).',
   'Was kostet der Versand?',
   'Der Versand kostet 4,90 €. Ab einem Warenwert von 50 € ist der Versand kostenlos.'),
  (30::smallint, 'Wie lange dauert die Lieferung?',
   'Die Lieferzeit beträgt 2–4 Werktage (Demo-Angabe).',
   'Wie lange dauert die Lieferung?',
   'Die Lieferung dauert 2 bis 4 Werktage.'),
  (40::smallint, 'Kann ich Artikel zurückgeben?',
   'Ja. Sie haben 30 Tage freiwillige Rückgabe. Das ist eine fiktive Demo-Angabe. Ihre gesetzlichen Verbraucherrechte bleiben unberührt.',
   'Kann ich etwas zurückgeben?',
   'Ja. Sie haben 30 Tage Zeit. In dieser Zeit können Sie Artikel zurückgeben. Diese Regel ist nur ein Beispiel für den Übungs-Shop. Ihre Rechte aus dem Gesetz gelten immer.'),
  (50::smallint, 'Sind die Preise inklusive Mehrwertsteuer?',
   'Ja. Alle Preise enthalten 19 % Mehrwertsteuer. Dazu kommen die Versandkosten.',
   'Ist die Steuer im Preis schon drin?',
   'Ja. In allen Preisen ist die Steuer schon drin. Die Steuer heißt Mehrwertsteuer. Dazu kommen nur noch die Kosten für den Versand.'),
  (60::smallint, 'Brauche ich ein Kundenkonto?',
   'Nein. Sie können die Demo-Kasse ohne Kundenkonto und ohne Anmeldung ausprobieren. Wenn Sie angemeldet sind, trägt die Kasse Ihren Namen, Ihre E-Mail-Adresse und Ihre gespeicherte Adresse für Sie ein.',
   'Muss ich mich anmelden?',
   'Nein. Sie brauchen kein Konto. Sie müssen sich nicht anmelden. Sie können die Demo-Kasse ohne Anmeldung ausprobieren. Haben Sie ein Konto und sind angemeldet? Dann stehen Ihre Daten in der Kasse schon in den Feldern.'),
  (70::smallint, 'Wo wird mein Warenkorb gespeichert?',
   'Nur in diesem Browser auf Ihrem Gerät. In einem anderen Browser oder auf einem anderen Gerät ist der Warenkorb leer. Persönliche Daten werden dabei nicht gespeichert.',
   'Wo bleibt mein Warenkorb?',
   'Ihr Warenkorb bleibt nur auf diesem Gerät. Und nur in diesem Browser. Ein Browser ist das Programm, mit dem Sie Internet-Seiten ansehen. Auf einem anderen Gerät ist der Warenkorb leer. Wir speichern dabei keine Daten über Sie.'),
  (80::smallint, 'Was passiert bei der Demo-Bestellung?',
   'Sie prüfen zuerst Ihre Angaben und sehen dann eine Bestätigung mit einer Demo-Bestellnummer. Es wird nichts bestellt, nichts verschickt und nichts bezahlt, und Sie erhalten keine E-Mail. Ihre Angaben werden weder gespeichert noch gesendet. Danach ist der Warenkorb leer.',
   'Was passiert, wenn ich bestelle?',
   'Zuerst prüfen Sie alles. Dann sehen Sie eine Bestätigung mit einer Nummer. Es wird nichts bestellt. Wir schicken nichts. Sie bezahlen nichts. Sie bekommen keine E-Mail. Wir speichern Ihre Angaben nicht. Wir schicken Ihre Angaben nicht weg. Danach ist der Warenkorb leer.'),
  (90::smallint, 'Zeigt das Bild die gewählte Farbe?',
   'Ja. Wenn Sie eine Farbe wählen, zeigt die Produktseite ein Bild in dieser Farbe. Die Produktbilder sind KI-generiert, die Farbvarianten wurden digital umgefärbt. Die Farbe Ihres Artikels kann deshalb etwas abweichen.',
   'Zeigt das Bild meine Farbe?',
   'Ja. Sie wählen eine Farbe. Dann sehen Sie ein Bild in dieser Farbe. Die Bilder hat ein Computer-Programm gemacht. So ein Programm heißt KI. Die Farbe kann im Bild etwas anders aussehen als in echt.')
) as v (position, frage, antwort, frage_einfach, antwort_einfach)
where not exists (select 1 from public.faq_eintraege);


-- ---------------------------------------------------------------------
-- 7. Zeitauftrag (pg_cron, wie in supabase/statistik.sql und chatbot.sql):
--    täglich um 03:47 Uhr (UTC) Protokollzeilen löschen, die älter als 12 Monate sind.
--    Falls "create extension" abgelehnt wird: in Supabase unter Integrations → Cron einschalten
--    und die Datei danach noch einmal ausführen. Ein Auftrag gleichen Namens wird ersetzt.
-- ---------------------------------------------------------------------
create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'cms_protokoll_nach_12_monaten_loeschen',
  '47 3 * * *',
  $$delete from public.cms_protokoll where geaendert_am < now() - interval '12 months'$$
);


-- ---------------------------------------------------------------------
-- 8. Prüfen (nach dem Ausführen, im SQL Editor)
--    select position, frage, status from public.faq_eintraege order by position;   -- 9 Zeilen, veroeffentlicht
--    select inhaltsart, aktion, count(*) from public.cms_protokoll group by 1, 2;   -- faq | anlegen | 9
--    select jobname, schedule from cron.job;            -- enthält cms_protokoll_nach_12_monaten_loeschen
--    Gegenprobe der Rechte (Besucher, Kunde): supabase/cms_gegenprobe.sql
-- ---------------------------------------------------------------------
