/* studio.leerzeile – Verbindung zur Supabase-Datenbank: Produkte lesen (nur aktive) und Anmeldung
   Braucht vorher: js/lib/supabase.js (supabase-js 2.119.0, lokal) und js/supabase_config.js.
   - Die Anmeldung bleibt gespeichert (persistSession: true): Supabase legt im localStorage den Eintrag
     "sb-<projekt>-auth-token" an (Zugangsschlüssel ca. 1 Stunde gültig, Erneuerungsschlüssel, Nutzerdaten:
     ID, E-Mail, Vor- und Nachname). Abmelden löscht ihn. Das Passwort wird nie gespeichert.
     flowType 'pkce': Links aus Supabase-Mails (z. B. E-Mail ändern) bringen nur einen einmaligen Code mit,
     keine Zugangsschlüssel in der Adresszeile; detectSessionInUrl löst den Code ein.
   - Ohne Anmeldung wird nichts gespeichert.
   - Antwortet die Datenbank nicht innerhalb von WARTEZEIT_MS, gilt die Abfrage als gescheitert.
   - Die Werte werden geprüft; die Seiten fügen Texte nur mit textContent ein, nie als HTML.
   Benutzt von js/shop.js (Startseite, Kategorie- und Produktseiten): window.studioDatenbank.aktiveProdukte(ids),
   von js/konto.js und js/admin.js: verbindung(), von js/statistik.js: ereignisse(zeilen),
   von js/inhalte.js (Mini-CMS): faqEintraege() und aktionsbanner() – nur veröffentlichte Inhalte;
   die Bedingung steht zusätzlich in der Abfrage, weil ein angemeldeter Admin auch Entwürfe lesen darf. */
(function () {
  'use strict';

  var WARTEZEIT_MS = 6000;
  var FELDER = 'id,name,price_cents,description_short,description_simple,details';
  var zugang = window.STUDIO_SUPABASE || {};
  var verbindung = null;

  /* nur die eigene Projektadresse und nur ein Publishable Key (nie ein Secret Key) */
  function eingerichtet() {
    return !!(window.supabase && typeof window.supabase.createClient === 'function' &&
      /^https:\/\/[a-z0-9]{10,40}\.supabase\.co$/.test(zugang.url || '') &&
      /^sb_publishable_[A-Za-z0-9_-]{10,}$/.test(zugang.publishableKey || ''));
  }

  function client() {
    if (!verbindung) {
      verbindung = window.supabase.createClient(zugang.url, zugang.publishableKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' }
      });
    }
    return verbindung;
  }

  function text(wert, maxLaenge) {
    return typeof wert === 'string' && wert.trim() !== '' && wert.length <= maxLaenge ? wert : null;
  }

  /* technische Daten: details.technische_angaben = [{ name, value }, …]; ungültige Angaben → null */
  function technik(details) {
    var liste = details && details.technische_angaben;
    if (!Array.isArray(liste) || liste.length > 30) return null;
    var ergebnis = [];
    for (var i = 0; i < liste.length; i++) {
      var name = liste[i] && text(liste[i].name, 80);
      var wert = liste[i] && text(liste[i].value, 300);
      if (!name || !wert) return null;
      ergebnis.push({ name: name, wert: wert });
    }
    return ergebnis;
  }

  /* eine Zeile aus products prüfen; unbrauchbare Zeilen werden verworfen */
  function produkt(zeile) {
    if (!zeile || typeof zeile !== 'object') return null;
    var id = text(zeile.id, 40);
    var name = text(zeile.name, 160);
    var preis = zeile.price_cents;
    if (!id || !/^[A-Z0-9-]+$/.test(id) || !name) return null;
    if (!Number.isInteger(preis) || preis <= 0 || preis > 10000000) return null;
    return {
      id: id,
      name: name,
      preis_cent: preis,
      kurztext: text(zeile.description_short, 600),
      kurztext_einfach: text(zeile.description_simple, 600),
      technik: technik(zeile.details)
    };
  }

  /* Liefert ein Promise mit { 'ST-SCH-001': produkt, … } – nur aktive Produkte.
     Fehlt ein Produkt im Ergebnis, ist es nicht (mehr) aktiv. Scheitert die Abfrage: Promise abgelehnt. */
  function aktiveProdukte(ids) {
    if (!eingerichtet()) return Promise.reject(new Error('Datenbankzugang nicht eingerichtet'));
    var steuerung = new AbortController();
    var uhr = setTimeout(function () { steuerung.abort(); }, WARTEZEIT_MS);
    var abfrage = client().from('products').select(FELDER).eq('active', true).in('id', ids);

    return Promise.resolve(abfrage.abortSignal(steuerung.signal)).then(function (antwort) {
      clearTimeout(uhr);
      if (!antwort || antwort.error || !Array.isArray(antwort.data)) throw new Error('Datenbank antwortet nicht');
      var nachId = {};
      antwort.data.forEach(function (zeile) {
        var p = produkt(zeile);
        if (p && ids.indexOf(p.id) >= 0) nachId[p.id] = p;
      });
      return nachId;
    }, function (fehler) {
      clearTimeout(uhr);
      throw fehler;
    });
  }

  /* ---------- Mini-CMS (Tabellen faq_eintraege und aktionsbanner, supabase/cms.sql) ---------- */
  function lesen(abfrage) {
    var steuerung = new AbortController();
    var uhr = setTimeout(function () { steuerung.abort(); }, WARTEZEIT_MS);
    return Promise.resolve(abfrage.abortSignal(steuerung.signal)).then(function (antwort) {
      clearTimeout(uhr);
      if (!antwort || antwort.error || !Array.isArray(antwort.data)) throw new Error('Datenbank antwortet nicht');
      return antwort.data;
    }, function (fehler) {
      clearTimeout(uhr);
      throw fehler;
    });
  }

  /* Liefert ein Promise mit [{ frage, antwort, frage_einfach, antwort_einfach }, …] in der Reihenfolge
     von position; ungültige Zeilen werden verworfen. Scheitert die Abfrage: Promise abgelehnt. */
  function faqEintraege() {
    if (!eingerichtet()) return Promise.reject(new Error('Datenbankzugang nicht eingerichtet'));
    return lesen(client().from('faq_eintraege').select('id,position,frage,antwort,frage_einfach,antwort_einfach')
      .eq('status', 'veroeffentlicht').order('position').order('id').limit(100)).then(function (zeilen) {
      return zeilen.map(function (z) {
        var frage = z && text(z.frage, 200), antwort = z && text(z.antwort, 1000);
        if (!frage || !antwort) return null;
        return { frage: frage, antwort: antwort,
          frage_einfach: text(z.frage_einfach, 200), antwort_einfach: text(z.antwort_einfach, 1000) };
      }).filter(Boolean);
    });
  }

  /* erlaubte Link-Ziele des Banners (wie die Prüfregel in supabase/cms.sql) */
  var LINK_MUSTER = /^(produkte\/[a-z0-9_]+\.html|[a-z0-9_-]+\.html|kategorie\.html\?id=(SCH|NP|OA|SG))$/;

  /* Liefert ein Promise mit dem gerade laufenden Banner { text, text_einfach, link_ziel, link_text } oder null
     (keiner). Bei mehreren gilt der mit dem spätesten Start. Scheitert die Abfrage: Promise abgelehnt. */
  function aktionsbanner() {
    if (!eingerichtet()) return Promise.reject(new Error('Datenbankzugang nicht eingerichtet'));
    var jetzt = new Date().toISOString();
    return lesen(client().from('aktionsbanner').select('text,text_einfach,link_ziel,link_text')
      .eq('status', 'veroeffentlicht').lte('start_am', jetzt).gt('ende_am', jetzt)
      .order('start_am', { ascending: false }).limit(1)).then(function (zeilen) {
      var z = zeilen[0];
      var inhalt = z && text(z.text, 160);
      if (!inhalt) return null;
      var ziel = typeof z.link_ziel === 'string' && LINK_MUSTER.test(z.link_ziel) && z.link_ziel !== 'admin.html' ? z.link_ziel : null;
      var linkText = ziel ? text(z.link_text, 40) : null;
      return { text: inhalt, text_einfach: text(z.text_einfach, 160), link_ziel: linkText ? ziel : null, link_text: linkText };
    });
  }

  /* Verbindung für js/konto.js (Anmelden, Registrieren, Mein Konto); null, wenn nicht eingerichtet */
  function verbindungHolen() { return eingerichtet() ? client() : null; }

  /* Statistik (js/statistik.js prüft vorher Einwilligung und jedes Feld): Zeilen in events anlegen.
     Ohne Rückgabe (kein .select() – Besucher dürfen events nicht lesen), kein erneuter Versuch;
     Fehler werden still ignoriert. Liefert ein Promise mit true (angekommen) oder false. */
  function ereignisse(zeilen) {
    if (!eingerichtet() || !Array.isArray(zeilen) || !zeilen.length) return Promise.resolve(false);
    var steuerung = new AbortController();
    var uhr = setTimeout(function () { steuerung.abort(); }, WARTEZEIT_MS);
    return Promise.resolve(client().from('events').insert(zeilen).abortSignal(steuerung.signal)).then(function (antwort) {
      clearTimeout(uhr);
      return !!antwort && !antwort.error;
    }, function () {
      clearTimeout(uhr);
      return false;
    });
  }

  window.studioDatenbank = { aktiveProdukte: aktiveProdukte, verbindung: verbindungHolen, ereignisse: ereignisse,
    faqEintraege: faqEintraege, aktionsbanner: aktionsbanner };
})();
