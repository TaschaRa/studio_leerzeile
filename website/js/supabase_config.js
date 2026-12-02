/* studio.leerzeile – Zugang zur Supabase-Datenbank für die Website
   - Project URL und Publishable Key sind für den Browser gedacht und dürfen öffentlich sein:
     Sie erlauben nur, was die Zeilenrechte (RLS) in supabase/schema.sql zulassen
     (Besucher lesen aktive Produkte, ändern nichts).
   - Der Secret Key (sb_secret_… bzw. service_role) kommt NIE hierher, nie in Code, Chat oder Repository.
     js/datenbank.js nimmt nur einen Schlüssel an, der mit sb_publishable_ beginnt.
   - Ändert sich die Adresse, auch die Content-Security-Policy (connect-src) in index.html anpassen
     und die Produktseiten neu erzeugen (node werkzeuge/produktseiten_erzeugen.js liest die Adresse hier). */
window.STUDIO_SUPABASE = {
  url: 'https://mldvixrmzqmogxhpcklp.supabase.co',
  publishableKey: 'sb_publishable_EZYUc433qnPme4pfTOztTA_gk5x-PHO'
};
