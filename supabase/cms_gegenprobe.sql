-- =====================================================================
-- studio.leerzeile – Gegenprobe Mini-CMS (Rechte für Besucher, Kunde, Admin)
-- Ausführen im SQL Editor von Supabase NACH supabase/cms.sql.
-- Jeden Block EINZELN markieren und ausführen ("Run selected"). Jeder Block läuft in
-- begin … rollback: Nichts bleibt in der Datenbank, auch kein Protokolleintrag.
-- Erwartetes Ergebnis steht über jedem Block. Keine Schlüssel, keine Personendaten.
-- =====================================================================


-- A. Besucher (anon) sieht nur Veröffentlichtes.
--    Erwartet: eine Zeile mit den Zahlen  sichtbar_faq = 9 (bzw. Anzahl veröffentlichter Einträge),
--    entwurf_sichtbar = 0, banner_entwurf_sichtbar = 0.
begin;
insert into public.faq_eintraege (position, frage, antwort, status)
  values (999, 'Gegenprobe Entwurf?', 'Darf niemand außer dem Admin sehen.', 'entwurf');
insert into public.aktionsbanner (text, start_am, ende_am, status)
  values ('Gegenprobe Banner im Entwurf', now() - interval '1 day', now() + interval '1 day', 'entwurf');
set local role anon;
select
  (select count(*) from public.faq_eintraege)                                   as sichtbar_faq,
  (select count(*) from public.faq_eintraege where status = 'entwurf')          as entwurf_sichtbar,
  (select count(*) from public.aktionsbanner where status = 'entwurf')          as banner_entwurf_sichtbar;
rollback;


-- B. Besucher (anon) darf das Protokoll nicht lesen.
--    Erwartet: FEHLER "permission denied for table cms_protokoll".
begin;
set local role anon;
select count(*) from public.cms_protokoll;
rollback;


-- C. Besucher (anon) darf nichts anlegen.
--    Erwartet: FEHLER "permission denied for table faq_eintraege".
begin;
set local role anon;
insert into public.faq_eintraege (position, frage, antwort, status)
  values (1, 'Besucher schreibt?', 'Darf nicht gehen.', 'veroeffentlicht');
rollback;


-- D. Banner außerhalb des Zeitraums ist für Besucher unsichtbar, im Zeitraum sichtbar.
--    Erwartet: im_zeitraum = 1, abgelaufen = 0, geplant = 0.
begin;
insert into public.aktionsbanner (text, start_am, ende_am, status) values
  ('Gegenprobe läuft gerade', now() - interval '1 day',  now() + interval '1 day',  'veroeffentlicht'),
  ('Gegenprobe abgelaufen',   now() - interval '3 days', now() - interval '2 days', 'veroeffentlicht'),
  ('Gegenprobe geplant',      now() + interval '2 days', now() + interval '3 days', 'veroeffentlicht');
set local role anon;
select
  (select count(*) from public.aktionsbanner where text = 'Gegenprobe läuft gerade') as im_zeitraum,
  (select count(*) from public.aktionsbanner where text = 'Gegenprobe abgelaufen')   as abgelaufen,
  (select count(*) from public.aktionsbanner where text = 'Gegenprobe geplant')      as geplant;
rollback;


-- E. Kunde (angemeldet, Rolle kunde) sieht keine Entwürfe und kein Protokoll.
--    Braucht mindestens ein Kundenkonto (Rolle 'kunde') in profiles.
--    Erwartet: entwurf_sichtbar = 0, protokoll_sichtbar = 0, ist_kunde = true.
begin;
insert into public.faq_eintraege (position, frage, antwort, status)
  values (999, 'Gegenprobe Entwurf?', 'Darf niemand außer dem Admin sehen.', 'entwurf');
select set_config('request.jwt.claims',
  json_build_object('sub', (select id from public.profiles where role = 'kunde' limit 1), 'role', 'authenticated')::text, true);
set local role authenticated;
select
  (select count(*) from public.faq_eintraege where status = 'entwurf') as entwurf_sichtbar,
  (select count(*) from public.cms_protokoll)                          as protokoll_sichtbar,
  not public.is_admin()                                                as ist_kunde;
rollback;


-- F. Kunde darf nicht anlegen.
--    Erwartet: FEHLER "new row violates row-level security policy for table faq_eintraege".
begin;
select set_config('request.jwt.claims',
  json_build_object('sub', (select id from public.profiles where role = 'kunde' limit 1), 'role', 'authenticated')::text, true);
set local role authenticated;
insert into public.faq_eintraege (position, frage, antwort, status)
  values (1, 'Kunde schreibt?', 'Darf nicht gehen.', 'veroeffentlicht');
rollback;


-- G. Kunde kann nichts ändern, zurückziehen oder löschen.
--    Erwartet: geaendert = 0, geloescht = 0 (keine Fehlermeldung – die Regeln liefern still 0 Zeilen).
begin;
select set_config('request.jwt.claims',
  json_build_object('sub', (select id from public.profiles where role = 'kunde' limit 1), 'role', 'authenticated')::text, true);
set local role authenticated;
with geaendert as (
  update public.faq_eintraege set status = 'entwurf' where status = 'veroeffentlicht' returning id
), geloescht as (
  delete from public.aktionsbanner returning id
)
select (select count(*) from geaendert) as geaendert, (select count(*) from geloescht) as geloescht;
rollback;


-- H. Admin: anlegen, ändern, veröffentlichen, zurückziehen, löschen – und das Protokoll schreibt mit.
--    Braucht ein Admin-Konto (Rolle 'admin'). Erwartet: aktionen = anlegen, aendern, veroeffentlichen,
--    zurueckziehen, loeschen (in dieser Reihenfolge), mit_konto_id = 5, alte_fassung_beim_loeschen = true.
begin;
select set_config('request.jwt.claims',
  json_build_object('sub', (select id from public.profiles where role = 'admin' limit 1), 'role', 'authenticated')::text, true);
set local role authenticated;
with neu as (
  insert into public.faq_eintraege (position, frage, antwort, status)
  values (998, 'Gegenprobe Admin?', 'Wird gleich wieder gelöscht.', 'entwurf') returning id
)
select set_config('cms.gegenprobe_id', (select id from neu)::text, true);
update public.faq_eintraege set antwort = 'Geändert.'     where id = current_setting('cms.gegenprobe_id')::bigint;
update public.faq_eintraege set status = 'veroeffentlicht' where id = current_setting('cms.gegenprobe_id')::bigint;
update public.faq_eintraege set status = 'entwurf'         where id = current_setting('cms.gegenprobe_id')::bigint;
delete from public.faq_eintraege                            where id = current_setting('cms.gegenprobe_id')::bigint;
select string_agg(aktion, ', ' order by id)                         as aktionen,
       count(geaendert_von)                                          as mit_konto_id,
       bool_or(aktion = 'loeschen' and alte_fassung ? 'frage')       as alte_fassung_beim_loeschen
from public.cms_protokoll
where inhaltsart = 'faq' and eintrag_id = current_setting('cms.gegenprobe_id')::bigint;
rollback;


-- I. Admin darf das Protokoll nicht ändern oder löschen.
--    Erwartet: FEHLER "permission denied for table cms_protokoll".
begin;
select set_config('request.jwt.claims',
  json_build_object('sub', (select id from public.profiles where role = 'admin' limit 1), 'role', 'authenticated')::text, true);
set local role authenticated;
delete from public.cms_protokoll;
rollback;
