-- =====================================================================
-- studio.leerzeile – Datenbank-Schema für Supabase
-- Quelle: datenmodell.md (Abschnitte 1, 2, 4 und 7). Änderungen zuerst dort.
-- Ausführen im SQL Editor von Supabase. Darf mehrfach laufen und löscht keine Daten:
--   - Tabellen nur anlegen, wenn sie fehlen (create table if not exists)
--   - Funktionen ersetzen (create or replace), Trigger und Regeln neu setzen
--   - Rechte erst zurücknehmen, dann ausdrücklich vergeben
-- Die Tabelle events kommt am Donnerstag dazu.
-- Keine Schlüssel, keine Passwörter in dieser Datei.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Tabellen
-- ---------------------------------------------------------------------

-- Kategorien
create table if not exists public.categories (
  id          text primary key,
  name        text not null,
  slug        text not null,
  description text,
  image_path  text not null,
  image_alt   text not null,
  constraint categories_slug_unique unique (slug)
);

-- Produkte (Preis brutto in Cent)
create table if not exists public.products (
  id                 text primary key,
  category_id        text not null
                     references public.categories (id) on delete restrict,
  slug               text not null,
  name               text not null,
  description_short  text,
  description        text,
  description_simple text,
  material           text,
  specification      text,
  price_cents        integer not null,
  image_path         text not null,
  image_alt          text not null,
  details            jsonb not null default '{}'::jsonb,
  featured           boolean not null default false,
  active             boolean not null default true,
  created_at         timestamptz not null default now(),
  constraint products_slug_unique unique (slug),
  constraint products_price_cents_check check (price_cents >= 0)
);

-- Farbvarianten
create table if not exists public.product_variants (
  sku        text primary key,
  product_id text not null
             references public.products (id) on delete restrict,
  color      text not null,
  color_hex  text not null,
  stock      integer not null,
  active     boolean not null default true,
  constraint product_variants_color_unique unique (product_id, color),
  constraint product_variants_color_hex_check check (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  constraint product_variants_stock_check check (stock >= 0)
);

-- Profile: 1:1 zum Login-Konto; kein Passwort, keine E-Mail (die liegen beim Login-Dienst)
create table if not exists public.profiles (
  id          uuid primary key
              references auth.users (id) on delete cascade,
  first_name  text,
  last_name   text,
  street      text,
  city        text,
  postal_code text,
  role        text not null default 'kunde',
  created_at  timestamptz not null default now(),
  constraint profiles_postal_code_check check (postal_code is null or postal_code ~ '^[0-9]{5}$'),
  constraint profiles_role_check check (role in ('kunde', 'admin'))
);

-- Bestellungen: Nummern ab 1001; Summen und Lieferadresse als Kopie zum Kaufzeitpunkt
create table if not exists public.orders (
  id               bigint generated always as identity (start with 1001) primary key,
  customer_id      uuid not null
                   references public.profiles (id) on delete restrict,
  status           text not null default 'eingegangen',
  shipping_cents   integer not null,
  total_cents      integer not null,
  vat_cents        integer not null,
  ship_first_name  text,
  ship_last_name   text,
  ship_street      text,
  ship_city        text not null,
  ship_postal_code text not null,
  created_at       timestamptz not null default now(),
  constraint orders_status_check check (status in ('eingegangen', 'versendet', 'storniert')),
  constraint orders_shipping_cents_check check (shipping_cents >= 0),
  constraint orders_total_cents_check check (total_cents >= 0),
  constraint orders_vat_cents_check check (vat_cents >= 0),
  constraint orders_ship_postal_code_check check (ship_postal_code ~ '^[0-9]{5}$')
);

-- Bestellpositionen: Stückpreis zum Kaufzeitpunkt
create table if not exists public.order_items (
  id               bigint generated always as identity primary key,
  order_id         bigint not null
                   references public.orders (id) on delete cascade,
  sku              text not null
                   references public.product_variants (sku) on delete restrict,
  quantity         integer not null,
  unit_price_cents integer not null,
  constraint order_items_order_sku_unique unique (order_id, sku),
  constraint order_items_quantity_check check (quantity between 1 and 10),
  constraint order_items_unit_price_cents_check check (unit_price_cents >= 0)
);

-- Indizes für die Fremdschlüssel (schnelleres Lesen und Prüfen)
create index if not exists products_category_id_idx         on public.products (category_id);
create index if not exists product_variants_product_id_idx  on public.product_variants (product_id);
create index if not exists orders_customer_id_idx           on public.orders (customer_id);
create index if not exists order_items_sku_idx              on public.order_items (sku);


-- ---------------------------------------------------------------------
-- 2. Admin-Prüfung: sieht in profiles nach, ob die angemeldete Person admin ist
--    security definer: liest profiles ohne die Zeilenregeln (sonst Schleife)
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

-- Nur Angemeldete dürfen die Prüfung aufrufen. Besucher (anon) erreichen sie nie,
-- weil alle Admin-Regeln unten nur "to authenticated" gelten – sie bekommen 0 Zeilen statt eines Fehlers.
revoke execute on function public.is_admin() from public, anon;
grant  execute on function public.is_admin() to authenticated;


-- ---------------------------------------------------------------------
-- 3. Profil beim Registrieren anlegen
--    Namen aus den Registrierungsangaben (raw_user_meta_data): first_name, last_name
--    zu lang -> auf 100 Zeichen gekürzt; fehlt ein Name -> Feld bleibt leer (null)
--    Die Rolle ist immer 'kunde'. Der Trigger darf eine Registrierung nie verhindern.
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, first_name, last_name)
  values (
    new.id,
    nullif(left(trim(coalesce(new.raw_user_meta_data ->> 'first_name', '')), 100), ''),
    nullif(left(trim(coalesce(new.raw_user_meta_data ->> 'last_name',  '')), 100), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Die Funktion läuft nur über den Trigger, niemand ruft sie direkt auf
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Trigger neu setzen (entfernt nur den Trigger, keine Daten)
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Konten, die schon vor diesem Trigger angelegt wurden, bekommen ihr fehlendes Profil (nur fehlende Zeilen)
insert into public.profiles (id, first_name, last_name)
select
  u.id,
  nullif(left(trim(coalesce(u.raw_user_meta_data ->> 'first_name', '')), 100), ''),
  nullif(left(trim(coalesce(u.raw_user_meta_data ->> 'last_name',  '')), 100), '')
from auth.users as u
on conflict (id) do nothing;


-- ---------------------------------------------------------------------
-- 4. Zeilenrechte (RLS) auf allen Tabellen einschalten
-- ---------------------------------------------------------------------
alter table public.categories       enable row level security;
alter table public.products         enable row level security;
alter table public.product_variants enable row level security;
alter table public.profiles         enable row level security;
alter table public.orders           enable row level security;
alter table public.order_items      enable row level security;


-- ---------------------------------------------------------------------
-- 5. Rechte ausdrücklich vergeben (neue Tabellen sind nicht automatisch freigegeben)
--    Erst alles zurücknehmen (betrifft nur Rechte, keine Daten), dann nur das Nötige.
--    Ein Recht zum Löschen (delete) bekommt niemand.
-- ---------------------------------------------------------------------
revoke all on table
  public.categories, public.products, public.product_variants,
  public.profiles, public.orders, public.order_items
from anon, authenticated;

-- Shop-Daten: alle lesen (die Zeilenregeln filtern auf aktive Produkte/Varianten)
grant select on table public.categories, public.products, public.product_variants to anon, authenticated;
-- Pflege durch den Admin (die Zeilenregeln lassen nur den Admin durch)
grant insert, update on table public.categories, public.products, public.product_variants to authenticated;

-- Profil: lesen; ändern nur diese Spalten – die Rolle nicht
grant select on table public.profiles to authenticated;
grant update (first_name, last_name, street, city, postal_code) on table public.profiles to authenticated;

-- Bestellungen: heute nur lesen (anlegen kommt später)
grant select on table public.orders, public.order_items to authenticated;

-- Zähler der Bestell- und Positionsnummern: Supabase vergibt für neue Objekte oft Standardrechte –
-- hier ausdrücklich zurücknehmen (Namen nach der Postgres-Regel <tabelle>_<spalte>_seq)
revoke all on sequence public.orders_id_seq, public.order_items_id_seq from anon, authenticated;


-- ---------------------------------------------------------------------
-- 6. Regeln (Policies) – jede wird neu gesetzt, damit die Datei mehrfach laufen kann
-- ---------------------------------------------------------------------

-- categories: alle lesen; Admin anlegen und ändern
drop policy if exists "categories: alle lesen" on public.categories;
create policy "categories: alle lesen" on public.categories
  for select to anon, authenticated
  using (true);

drop policy if exists "categories: Admin legt an" on public.categories;
create policy "categories: Admin legt an" on public.categories
  for insert to authenticated
  with check ((select public.is_admin()));

drop policy if exists "categories: Admin ändert" on public.categories;
create policy "categories: Admin ändert" on public.categories
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- products: aktive lesen; Admin liest alle, legt an und ändert
drop policy if exists "products: aktive lesen" on public.products;
create policy "products: aktive lesen" on public.products
  for select to anon, authenticated
  using (active);

drop policy if exists "products: Admin liest alle" on public.products;
create policy "products: Admin liest alle" on public.products
  for select to authenticated
  using ((select public.is_admin()));

drop policy if exists "products: Admin legt an" on public.products;
create policy "products: Admin legt an" on public.products
  for insert to authenticated
  with check ((select public.is_admin()));

drop policy if exists "products: Admin ändert" on public.products;
create policy "products: Admin ändert" on public.products
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- product_variants: nur lesbar, wenn Variante UND zugehöriges Produkt aktiv sind
-- (ist ein Produkt ausgeblendet, sind auch SKU, Farbe und Bestand nicht mehr sichtbar);
-- Admin liest alle, legt an und ändert (auch Bestand)
drop policy if exists "product_variants: aktive lesen" on public.product_variants;
create policy "product_variants: aktive lesen" on public.product_variants
  for select to anon, authenticated
  using (
    active
    and exists (
      select 1
      from public.products as p
      where p.id = product_variants.product_id
        and p.active
    )
  );

drop policy if exists "product_variants: Admin liest alle" on public.product_variants;
create policy "product_variants: Admin liest alle" on public.product_variants
  for select to authenticated
  using ((select public.is_admin()));

drop policy if exists "product_variants: Admin legt an" on public.product_variants;
create policy "product_variants: Admin legt an" on public.product_variants
  for insert to authenticated
  with check ((select public.is_admin()));

drop policy if exists "product_variants: Admin ändert" on public.product_variants;
create policy "product_variants: Admin ändert" on public.product_variants
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- profiles: eigenes lesen und ändern (vorher und nachher die eigene Zeile); Admin liest alle
drop policy if exists "profiles: eigenes lesen" on public.profiles;
create policy "profiles: eigenes lesen" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists "profiles: eigenes ändern" on public.profiles;
create policy "profiles: eigenes ändern" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "profiles: Admin liest alle" on public.profiles;
create policy "profiles: Admin liest alle" on public.profiles
  for select to authenticated
  using ((select public.is_admin()));

-- orders: eigene lesen; Admin liest alle
drop policy if exists "orders: eigene lesen" on public.orders;
create policy "orders: eigene lesen" on public.orders
  for select to authenticated
  using (customer_id = (select auth.uid()));

drop policy if exists "orders: Admin liest alle" on public.orders;
create policy "orders: Admin liest alle" on public.orders
  for select to authenticated
  using ((select public.is_admin()));

-- order_items: Positionen der eigenen Bestellungen lesen; Admin liest alle
drop policy if exists "order_items: eigene lesen" on public.order_items;
create policy "order_items: eigene lesen" on public.order_items
  for select to authenticated
  using (
    exists (
      select 1
      from public.orders as o
      where o.id = order_items.order_id
        and o.customer_id = (select auth.uid())
    )
  );

drop policy if exists "order_items: Admin liest alle" on public.order_items;
create policy "order_items: Admin liest alle" on public.order_items
  for select to authenticated
  using ((select public.is_admin()));
