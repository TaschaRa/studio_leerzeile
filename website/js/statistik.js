/* studio.leerzeile – Statistik mit Einwilligung (Banner, Fußlink „Datenschutz-Einstellungen“, Senden)
   Braucht vorher: js/lib/supabase.js, js/supabase_config.js, js/datenbank.js (studioDatenbank.ereignisse).
   Regeln (implementierungsplan.md, datenmodell.md Tabelle events, supabase/statistik.sql):
   - Gesendet wird nur, wenn ALLE Bedingungen erfüllt sind:
     1. Einwilligung "ja" (localStorage "studio-leerzeile-statistik"; nie in der Datenbank)
     2. Seite über https:// oder http://localhost (nie file:/// – dort stünde der Windows-Ordner im Pfad)
     3. kein Admin-Merker (localStorage "studio-leerzeile-admin" = "ja"; der Admin sendet nichts)
   - Vor der Entscheidung und nach "Ablehnen": nichts senden, keine Sitzungs-ID.
   - Sitzungs-ID: zufällige UUID in sessionStorage ("studio-leerzeile-sitzung"), erst nach "Annehmen".
   - Nie gesendet: Namen, E-Mail, Konto-ID, Eingaben, Parameter der Adresse (?…, #…), Herkunftsseite.
   - Jedes Feld wird hier noch einmal geprüft (wie die Prüfregeln in der Datenbank); Ungültiges wird verworfen.
   - Fehler beim Senden werden still ignoriert: Der Shop funktioniert immer weiter.
   - Der Banner hat bewusst keine Fassung in Einfacher Sprache (kein data-einfach).
   Benutzt von js/shop.js: window.studioStatistik.senden([{ event, item_id, … }, …]) */
(function () {
  'use strict';

  var EINWILLIGUNG = 'studio-leerzeile-statistik';
  var SITZUNG = 'studio-leerzeile-sitzung';
  var ADMIN = 'studio-leerzeile-admin';
  var EREIGNISSE = ['page_view', 'view_item', 'add_to_cart', 'remove_from_cart', 'view_cart', 'purchase'];
  var SEITE = /^\/website\/([a-z0-9_-]+\/)*([a-z0-9_-]+\.html)?$/;
  var PRODUKT = /^ST-[A-Z]{2,3}-[0-9]{3}$/;
  var SKU = /^ST-[A-Z]{2,3}-[0-9]{3}-[A-Z]{2}$/;
  var BESTELLUNG = /^demo-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  var BASIS = document.body.getAttribute('data-basis') || '';

  /* ---------- Speicher (gesperrter Speicher = keine Einwilligung) ---------- */
  function lesen(speicher, schluessel) {
    try { return window[speicher].getItem(schluessel); } catch (e) { return null; }
  }
  function schreiben(speicher, schluessel, wert) {
    try {
      if (wert === null) window[speicher].removeItem(schluessel);
      else window[speicher].setItem(schluessel, wert);
    } catch (e) { /* z. B. Speicher gesperrt */ }
  }

  function einwilligung() { return lesen('localStorage', EINWILLIGUNG); }   /* "ja", "nein" oder null */

  function zufallsId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    return null;   /* ohne sicheren Zufall keine Sitzung, also nichts senden */
  }

  /* Sitzungs-ID nur mit Einwilligung; wird bei Bedarf angelegt */
  function sitzung() {
    var id = lesen('sessionStorage', SITZUNG);
    if (id && UUID.test(id)) return id;
    id = zufallsId();
    if (!id || !UUID.test(id)) return null;
    schreiben('sessionStorage', SITZUNG, id);
    return lesen('sessionStorage', SITZUNG) === id ? id : null;
  }

  function adresseErlaubt() {
    var l = window.location;
    if (l.protocol === 'https:') return true;
    return l.protocol === 'http:' && (l.hostname === 'localhost' || l.hostname === '127.0.0.1');
  }

  function darfSenden() {
    return einwilligung() === 'ja' && adresseErlaubt() && lesen('localStorage', ADMIN) !== 'ja' &&
      !!(window.studioDatenbank && window.studioDatenbank.ereignisse);
  }

  /* nur der Pfad ab /website/ (auf GitHub Pages fällt "/studio_leerzeile" davor weg), ohne ? und # */
  function seitenPfad() {
    var pfad = window.location.pathname;
    var ab = pfad.indexOf('/website/');
    if (ab < 0) return null;
    pfad = pfad.slice(ab);
    return pfad.length <= 200 && SEITE.test(pfad) ? pfad : null;
  }

  function ganzeZahl(wert, min, max) {
    return Number.isInteger(wert) && wert >= min && wert <= max ? wert : null;
  }

  /* ein Ereignis prüfen und auf die erlaubten Felder beschränken; ungültig → null */
  function zeile(e, sitzungsId) {
    if (!e || EREIGNISSE.indexOf(e.event) < 0) return null;
    var z = {
      event: e.event, session_id: sitzungsId,
      page: null, item_id: null, item_variant: null, quantity: null, value_cents: null, transaction_id: null
    };
    var mitSeite = ['page_view', 'view_item', 'view_cart'].indexOf(e.event) >= 0;
    var mitArtikel = ['add_to_cart', 'remove_from_cart', 'purchase'].indexOf(e.event) >= 0;

    if (mitSeite) { z.page = seitenPfad(); if (!z.page) return null; }
    if (e.event === 'view_item' || mitArtikel) {
      if (typeof e.item_id !== 'string' || !PRODUKT.test(e.item_id)) return null;
      z.item_id = e.item_id;
    }
    if (mitArtikel) {
      if (typeof e.item_variant !== 'string' || !SKU.test(e.item_variant) || e.item_variant.indexOf(e.item_id + '-') !== 0) return null;
      z.item_variant = e.item_variant;
      z.quantity = ganzeZahl(e.quantity, 1, 10);
      if (z.quantity === null) return null;
    }
    if (mitArtikel || e.event === 'view_cart') {
      z.value_cents = ganzeZahl(e.value_cents, 0, 1000000);
      if (z.value_cents === null) return null;
    }
    if (e.event === 'purchase') {
      if (typeof e.transaction_id !== 'string' || !BESTELLUNG.test(e.transaction_id)) return null;
      z.transaction_id = e.transaction_id;
    }
    return z;
  }

  /* sendet eine Liste von Ereignissen in einer Anfrage; verwirft alles, wenn eines ungültig ist */
  function senden(liste) {
    if (!darfSenden() || !Array.isArray(liste) || !liste.length || liste.length > 50) return;
    var id = sitzung();
    if (!id) return;
    var zeilen = [];
    for (var i = 0; i < liste.length; i++) {
      var z = zeile(liste[i], id);
      if (!z) return;
      zeilen.push(z);
    }
    window.studioDatenbank.ereignisse(zeilen);
  }

  /* neue Bestellnummer für purchase: "demo-" + zufällige UUID */
  function bestellnummer() {
    var id = zufallsId();
    return id && UUID.test(id) ? 'demo-' + id : null;
  }

  /* Seitenaufruf (und auf Produktseiten die Produktansicht) – einmal je geladener Seite */
  var aufrufGesendet = false;
  function seitenaufrufSenden() {
    if (aufrufGesendet || !darfSenden()) return;
    aufrufGesendet = true;
    var liste = [{ event: 'page_view' }];
    var produktEl = document.body.getAttribute('data-seite') === 'produktseite' && document.querySelector('[data-produkt-id]');
    if (produktEl) liste.push({ event: 'view_item', item_id: produktEl.getAttribute('data-produkt-id') });
    senden(liste);
  }

  /* ---------- Banner ---------- */
  function el(tag, attribute, kinder) {
    var e = document.createElement(tag);
    Object.keys(attribute || {}).forEach(function (k) {
      if (k === 'text') e.textContent = attribute[k];
      else e.setAttribute(k, attribute[k]);
    });
    (kinder || []).forEach(function (k) { e.appendChild(typeof k === 'string' ? document.createTextNode(k) : k); });
    return e;
  }

  var banner = null;
  var ausloeser = null;   /* Fußlink, der den Banner geöffnet hat (Fokus geht dorthin zurück) */
  var ansage = el('p', { class: 'sr-nur', role: 'status' });

  function wahlText(wert) {
    if (wert === 'ja') return 'Ihre aktuelle Wahl: Statistik angenommen.';
    if (wert === 'nein') return 'Ihre aktuelle Wahl: Statistik abgelehnt.';
    return '';
  }

  function entscheiden(wert) {
    var vorher = einwilligung();
    schreiben('localStorage', EINWILLIGUNG, wert);
    if (wert === 'nein') schreiben('sessionStorage', SITZUNG, null);   /* Sitzungs-ID sofort löschen */
    bannerSchliessen();
    ansage.textContent = einwilligung() === wert
      ? (wert === 'ja' ? 'Danke. Statistik angenommen.' : 'Statistik abgelehnt. Es wird nichts gezählt.')
      : 'Ihre Wahl konnte im Browser nicht gespeichert werden.';
    if (wert === 'ja' && vorher !== 'ja') seitenaufrufSenden();   /* dieser Besuch zählt ab jetzt */
  }

  function bannerSchliessen() {
    if (!banner) return;
    var hatteFokus = banner.contains(document.activeElement);
    banner.remove();
    banner = null;
    if (hatteFokus && ausloeser) ausloeser.focus();
    ausloeser = null;
  }

  function bannerZeigen(fokus) {
    if (banner) { if (fokus) banner.querySelector('h2').focus(); return; }
    var wahl = wahlText(einwilligung());
    banner = el('section', { class: 'statistik-banner', 'aria-labelledby': 'statistik-banner-titel' }, [
      el('div', { class: 'statistik-banner-innen' }, [
        el('h2', { id: 'statistik-banner-titel', tabindex: '-1', text: 'Statistik im Demo-Shop' }),
        el('p', null, [
          'Dürfen wir anonym zählen, welche Seiten und Produkte im Demo-Shop angesehen und in den Warenkorb gelegt werden? ' +
          'So sehen wir, was gefällt. Ohne Namen, ohne E-Mail-Adresse. Gespeichert wird höchstens 30 Tage, nur wir sehen es. Mehr in der ',
          el('a', { class: 'textlink', href: BASIS + 'datenschutz.html#statistik', text: 'Datenschutzerklärung' }),
          '.'
        ]),
        wahl ? el('p', { class: 'statistik-banner-wahl', text: wahl }) : null,
        el('div', { class: 'statistik-banner-knoepfe' }, [
          knopf('Ablehnen', 'nein'),
          knopf('Annehmen', 'ja')
        ])
      ].filter(Boolean))
    ]);
    /* breiter Bildschirm: unten (bleibt beim Scrollen im Blick); schmal (Handy): oben im Seitenfluss,
       damit er nicht dauerhaft mehr als die Hälfte des Bildschirms verdeckt */
    var kopf = document.querySelector('header.kopf');
    if (kopf && window.matchMedia && window.matchMedia('(max-width: 600px)').matches) {
      banner.classList.add('oben');
      kopf.parentNode.insertBefore(banner, kopf);
    } else {
      document.body.appendChild(banner);
    }
    if (fokus) banner.querySelector('h2').focus();
  }

  function knopf(text, wert) {
    var k = el('button', { class: 'knopf hell', type: 'button', text: text });
    k.addEventListener('click', function () { entscheiden(wert); });
    return k;
  }

  /* ---------- Start ---------- */
  document.body.appendChild(ansage);

  /* Fußlink „Datenschutz-Einstellungen“ (ohne JavaScript ausgeblendet) */
  document.querySelectorAll('.datenschutz-einstellungen').forEach(function (k) {
    var li = k.closest('li');
    if (li) li.hidden = false;
    k.hidden = false;
    k.addEventListener('click', function () { ausloeser = k; bannerZeigen(true); });
  });

  var wahl = einwilligung();
  if (wahl !== 'ja' && wahl !== 'nein') bannerZeigen(false);   /* noch keine Entscheidung */
  if (wahl !== 'ja') schreiben('sessionStorage', SITZUNG, null);
  seitenaufrufSenden();

  window.studioStatistik = { senden: senden, bestellnummer: bestellnummer };
})();
