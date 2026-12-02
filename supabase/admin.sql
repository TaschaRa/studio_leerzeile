-- studio.leerzeile – ein bestehendes Konto zum Admin machen
-- Die Betreiberin führt diese Zeile selbst im SQL Editor von Supabase aus,
-- nachdem sich das Konto registriert hat (dann gibt es dazu eine Zeile in profiles).
--
-- WICHTIG: Die E-Mail-Adresse NUR im SQL Editor eintragen, NIE in dieser Datei speichern –
-- das Repository ist öffentlich. Das Muster unten bleibt so stehen.
-- (Keine Adresse mit example.org verwenden: Supabase lehnt diese Domain bei der Registrierung ab.)

update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'DEINE-ADRESSE+admin@DEIN-ANBIETER.de');
