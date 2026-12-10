/* studio.leerzeile – Shop: Warenkorb, Produktseiten, Startseite und Kategorieseiten
   - Startseite und Produktseiten holen Name, Preis, Kurztext und technische Daten aus der Datenbank
     (js/datenbank.js, Tabelle products, nur aktive Produkte). Das HTML bleibt als Rückfall ohne JavaScript.
     Bis die Datenbank antwortet, ist "In den Warenkorb" gesperrt; antwortet sie nicht, erscheint ein Hinweis
     und der Button bleibt gesperrt. Texte aus der Datenbank nur mit textContent, nie als HTML.
   - Produktseiten liefern Farbe, SKU, Bestand und Seitenname als data-Attribute (erzeugt aus produkte.json);
     Name und Preis in Cent werden mit den Werten aus der Datenbank überschrieben.
     Der Warenkorb speichert diese Angaben mit jedem Artikel.
   - Startseite (Farben, Bestand, Anzahl je Kategorie) und Kategorieseiten lesen weiter data/shopdaten.js.
   - Der Warenkorb liegt nur in diesem Browser (localStorage) – Demo, keine Bestellung, keine Zahlung.
   Lokale Dateien werden nie per fetch() geladen; die Seiten funktionieren auch per Doppelklick (file:///). */
(function () {
  'use strict';

  var KATALOG = window.STUDIO_CATALOG || null;   /* nur auf Startseite und Kategorieseiten geladen */

  var SPEICHER_SCHLUESSEL = 'studio-leerzeile-warenkorb';
  var MAX_MENGE = 10;   /* höchstens 10 Stück je Artikel (und nie mehr als der Demo-Bestand) */

  /* Feste Demo-Regeln (gleich wie shop_policies_demo in daten/import/produkte.json).
     Ändern sie sich dort, hier von Hand nachziehen – der Warenkorb lädt den Katalog nicht mehr. */
  var MWST_SATZ = 0.19;
  var VERSAND_CENT = 490;           /* 4,90 € */
  var VERSANDFREI_AB_CENT = 5000;   /* ab 50 € Warenwert versandkostenfrei */
  var LIEFERZEIT = '2–4 Werktage';

  /* Seiten in website/produkte/ setzen <body data-basis="../">, alle anderen nichts */
  var BASIS = document.body.getAttribute('data-basis') || '';

  /* ---------- Geld: immer in ganzen Cent rechnen ----------
     Euro-Preise (mit Komma) werden genau einmal in Cent umgewandelt.
     Erst bei der Anzeige wird wieder in Euro umgerechnet (deutsches Format, z. B. 114,80 €). */
  function cent(euroBetrag) { return Math.round(euroBetrag * 100); }
  function versandCent(warenwertCent) { return warenwertCent >= VERSANDFREI_AB_CENT ? 0 : VERSAND_CENT; }
  /* Brutto ist führend: Netto = Brutto / 1,19 auf ganze Cent gerundet, MwSt. = Brutto – Netto */
  function mwstCent(bruttoCent) { return bruttoCent - Math.round(bruttoCent / (1 + MWST_SATZ)); }

  var euroFormat = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
  /* Anzeige: Cent → Euro, z. B. 11480 → "114,80 €" */
  function euro(betragCent) { return euroFormat.format(betragCent / 100); }
  /* ganze Euro ohne Nachkommastellen, z. B. 5000 → "50 €" */
  function euroKurz(betragCent) { return betragCent % 100 === 0 ? (betragCent / 100) + ' €' : euro(betragCent); }
  function grenze(bestand) { return Math.min(MAX_MENGE, bestand); }

  /* ---------- Pfade ---------- */
  /* Seitenname aus dem Slug: klein, "-" → "_", z. B. fuellfederhalter-signature → fuellfederhalter_signature.html */
  function seitenName(slug) { return String(slug).toLowerCase().replace(/-/g, '_') + '.html'; }
  function produktSeiteLink(seite) { return BASIS + 'produkte/' + seite; }
  function kategorieLink(id) { return BASIS + 'kategorie.html?id=' + encodeURIComponent(id); }
  function warenkorbLink() { return BASIS + 'warenkorb.html'; }
  /* Bilddateien in website/bilder/: Produktnummer → [Dateiname ohne Endung, Breite, Höhe] (siehe daten/bildliste.md) */
  var BILD = {
    'ST-SCH-001': ['fuellfederhalter_signature', 892, 464],
    'ST-SCH-002': ['kugelschreiber_pure', 867, 462],
    'ST-SCH-003': ['rollerball_flow', 896, 414],
    'ST-SCH-004': ['stifte_etui_essence', 867, 415],
    'ST-NP-001': ['notizbuch_a5_gedankenraum', 897, 486],
    'ST-NP-002': ['journal_daily_moments', 865, 486],
    'ST-NP-003': ['wochenplaner_clear_week', 896, 416],
    'ST-NP-004': ['schreibtischblock_focus', 866, 416],
    'ST-OA-001': ['dokumentenmappe_classy', 805, 680],
    'ST-OA-002': ['ringordner_structure', 801, 663],
    'ST-SG-001': ['schreibset_first_words', 799, 682],
    'ST-SG-002': ['geschenkbox_new_beginnings', 793, 662]
  };
  function produktBild(produktId) { var b = BILD[produktId]; return b ? BASIS + 'bilder/' + b[0] + '.webp' : ''; }
  function parameter(name) { return new URLSearchParams(window.location.search).get(name); }

  /* 4:3-Ausschnitt je Motiv, damit nichts Wichtiges abgeschnitten wird (siehe css: .ausschnitt-…) */
  var AUSSCHNITT = {
    'ST-SCH-001': 'ausschnitt-mitte',
    'ST-SCH-002': 'ausschnitt-leicht-links',
    'ST-SCH-003': 'ausschnitt-mitte',
    'ST-SCH-004': 'ausschnitt-mitte',
    'ST-NP-001': 'ausschnitt-notizbuch',
    'ST-NP-002': 'ausschnitt-notizbuch',
    'ST-NP-003': 'ausschnitt-links',
    'ST-NP-004': 'ausschnitt-links',
    'ST-OA-001': 'ausschnitt-unten',
    'ST-OA-002': 'ausschnitt-mitte',
    'ST-SG-001': 'ausschnitt-unten',
    'ST-SG-002': 'ausschnitt-unten'
  };

  /* Alternativtexte der Kacheln: dieselben Texte wie in der Bildliste, auf den Produktseiten und im Katalog */
  var ALT = {
    'ST-SCH-001': 'Füllfederhalter „Signature“ in Elfenbein mit goldfarbener Feder',
    'ST-SCH-002': 'Kugelschreiber „Pure“ in Elfenbein mit goldfarbenem Clip und goldfarbener Spitze',
    'ST-SCH-003': 'Rollerball „Flow“ in Elfenbein mit goldfarbener Schreibspitze',
    'ST-SCH-004': 'Stifte-Etui „Essence“ in Terrakotta mit goldenem Druckknopf',
    'ST-NP-001': 'Notizbuch A5 „Gedankenraum“ mit elfenbeinfarbenem Leineneinband und terrakottafarbenem Gummiband',
    'ST-NP-002': 'Journal „Daily Moments“ in Salbeigrün mit goldfarbener Prägung',
    'ST-NP-003': 'Wochenplaner „Clear Week“ mit Wochentagen und To-do-Bereich',
    'ST-NP-004': 'Schreibtischblock „Focus“ mit Feldern für Prioritäten, Termine und Notizen',
    'ST-OA-001': 'Dokumentenmappe „Classy“ in Elfenbein mit Klappe und goldenem Druckknopf',
    'ST-OA-002': 'Ringordner „Structure“ in Salbeigrün mit Leinenstruktur und Rückenetikett',
    'ST-SG-001': 'Schreibset „First Words“: Etui in Terrakotta, goldfarbener Stift und Notizbuch in einer Geschenkbox',
    'ST-SG-002': 'Geschenkbox „New Beginnings“ mit Füllfederhalter, terrakottafarbenem Journal und Kartenset'
  };

  /* ---------- Hilfsfunktionen ---------- */
  function finde(liste, feld, wert) {
    for (var i = 0; i < liste.length; i++) if (liste[i][feld] === wert) return liste[i];
    return null;
  }

  /* Element bauen – Texte immer als Text, nie als HTML */
  function el(tag, attribute, kinder) {
    var e = document.createElement(tag);
    if (attribute) {
      Object.keys(attribute).forEach(function (k) {
        if (k === 'text') e.textContent = attribute[k];
        else if (k === 'class') e.className = attribute[k];
        else e.setAttribute(k, attribute[k]);
      });
    }
    (kinder || []).forEach(function (k) {
      if (k) e.appendChild(typeof k === 'string' ? document.createTextNode(k) : k);
    });
    return e;
  }

  function bildRahmen(produktId, alt) {
    var b = BILD[produktId] || [];
    return el('div', { class: 'kachelbild-rahmen' }, [
      el('img', {
        class: 'kachelbild ' + (AUSSCHNITT[produktId] || 'ausschnitt-mitte'),
        src: produktBild(produktId), width: String(b[1] || ''), height: String(b[2] || ''),
        alt: alt === undefined ? (ALT[produktId] || '') : alt, loading: 'lazy'
      })
    ]);
  }

  function stueck(n) { return n === 1 ? '1 Produkt' : n + ' Produkte'; }

  /* ---------- Artikel prüfen ----------
     artikel = { sku, produkt_id, name, farbe, preis_cent, bestand, seite }
     Ungültige Angaben → null (der Artikel wird nicht angenommen, kein Fehler). */
  function text(wert, maxLaenge) {
    return typeof wert === 'string' && wert.trim() !== '' && wert.length <= maxLaenge ? wert : null;
  }
  function ganzeZahl(wert) {
    var n = typeof wert === 'string' && wert.trim() !== '' ? Number(wert) : wert;
    return typeof n === 'number' && Number.isInteger(n) ? n : null;
  }
  function gueltigerArtikel(a) {
    if (!a || typeof a !== 'object') return null;
    var sku = text(a.sku, 40);
    var produktId = text(a.produkt_id, 40);
    var name = text(a.name, 160);
    var farbe = text(a.farbe, 60);
    var seite = text(a.seite, 120);
    var preisCent = ganzeZahl(a.preis_cent);
    var bestand = ganzeZahl(a.bestand);
    if (!sku || !/^[A-Z0-9-]+$/.test(sku)) return null;
    if (!produktId || !/^[A-Z0-9-]+$/.test(produktId) || sku.indexOf(produktId + '-') !== 0) return null;
    if (!name || !farbe) return null;
    if (!seite || !/^[a-z0-9_]+\.html$/.test(seite)) return null;           /* klein, Unterstrich, .html */
    if (preisCent === null || preisCent <= 0 || preisCent > 10000000) return null;
    if (bestand === null || bestand < 0 || bestand > 100000) return null;
    return { sku: sku, produkt_id: produktId, name: name, farbe: farbe, preis_cent: preisCent, bestand: bestand, seite: seite };
  }

  /* artikel aus dem Katalog bilden (nur Startseite und Kategorieseiten) */
  function artikelAusKatalog(p, v) {
    return {
      sku: v.sku, produkt_id: p.id, name: p.name, farbe: v.color,
      preis_cent: cent(v.price_gross_eur), bestand: v.stock, seite: seitenName(p.slug)
    };
  }

  /* ---------- Warenkorb (Speicher) ----------
     Nur Artikel, keine Personendaten. Pro Position: sku, produkt_id, name, farbe, preis_cent, bestand, seite, menge.
     Der Speichereintrag entsteht erst beim ersten Hinzufügen und wird gelöscht, sobald der Warenkorb leer ist. */
  function warenkorbLesen() {
    var daten;
    try {
      daten = JSON.parse(window.localStorage.getItem(SPEICHER_SCHLUESSEL) || '[]');
    } catch (e) {
      return [];   /* unlesbarer Eintrag: verwerfen, kein Fehler */
    }
    if (!Array.isArray(daten)) return [];
    var liste = [];
    daten.forEach(function (eintrag) {
      /* Einträge ohne vollständige Angaben (z. B. ältere Formate ohne bestand oder seite) werden verworfen */
      var a = gueltigerArtikel(eintrag);
      var menge = eintrag ? Math.floor(+eintrag.menge) : 0;
      if (!a || !(menge > 0) || finde(liste, 'sku', a.sku)) return;
      a.menge = Math.min(menge, grenze(a.bestand));
      if (a.menge > 0) liste.push(a);
    });
    return liste;
  }

  function warenkorbSpeichern(liste) {
    try {
      if (liste.length) window.localStorage.setItem(SPEICHER_SCHLUESSEL, JSON.stringify(liste));
      else window.localStorage.removeItem(SPEICHER_SCHLUESSEL);   /* leer: Eintrag ganz löschen */
    } catch (e) { /* z. B. Speicher gesperrt */ }
    zaehlerAktualisieren(liste);
  }

  /* Statistik (js/statistik.js): sendet nur mit Einwilligung, nie Eingaben oder Personendaten.
     Fehlt statistik.js (z. B. admin.html), passiert nichts. */
  function statistik(ereignisse) {
    if (window.studioStatistik) window.studioStatistik.senden(ereignisse);
  }

  /* legt Menge hinzu, höchstens 10 Stück je Artikel und nie mehr als der (Demo-)Lagerbestand.
     artikel = { sku, produkt_id, name, farbe, preis_cent, bestand, seite } */
  function hinzufuegen(artikel, menge) {
    var a = gueltigerArtikel(artikel);
    if (!a) return null;
    var liste = warenkorbLesen();
    var pos = finde(liste, 'sku', a.sku);
    var vorher = pos ? pos.menge : 0;
    var max = grenze(a.bestand);
    var neu = Math.min(vorher + menge, max);
    if (pos) {
      /* zuletzt übergebene Angaben übernehmen (Name, Farbe, Preis, Bestand, Seite) */
      Object.keys(a).forEach(function (k) { pos[k] = a[k]; });
      pos.menge = neu;
      if (neu < 1) liste = liste.filter(function (x) { return x !== pos; });   /* Bestand 0: Artikel raus */
      warenkorbSpeichern(liste);
    } else if (neu > 0) {
      a.menge = neu;
      liste.push(a);
      warenkorbSpeichern(liste);
    }
    if (neu > vorher) {   /* nur, wenn wirklich etwas dazukam */
      statistik([{ event: 'add_to_cart', item_id: a.produkt_id, item_variant: a.sku,
        quantity: neu - vorher, value_cents: a.preis_cent * (neu - vorher) }]);
    }
    return { gewuenscht: menge, hinzu: Math.max(0, neu - vorher), menge: neu, max: max, bestand: a.bestand, farbe: a.farbe };
  }

  function mengeSetzen(sku, menge) {
    var liste = warenkorbLesen();
    var pos = finde(liste, 'sku', sku);
    if (!pos) return 0;
    var neu = Math.max(1, Math.min(Math.floor(menge) || 1, grenze(pos.bestand)));
    pos.menge = neu;
    warenkorbSpeichern(liste);
    return neu;
  }

  /* Grund für eine Mengenbegrenzung, als verständlicher Satz */
  function grenzText(max, bestand, farbe) {
    return max < bestand
      ? 'Höchstens ' + MAX_MENGE + ' Stück je Artikel'
      : 'Nur ' + bestand + ' Stück in ' + farbe + ' auf Lager';
  }

  function entfernen(sku) {
    warenkorbSpeichern(warenkorbLesen().filter(function (pos) { return pos.sku !== sku; }));
  }

  function anzahl(liste) {
    return liste.reduce(function (s, pos) { return s + pos.menge; }, 0);
  }

  function zaehlerAktualisieren(liste) {
    var n = anzahl(liste || warenkorbLesen());
    document.querySelectorAll('a.warenkorb').forEach(function (a) { a.textContent = 'Warenkorb (' + n + ')'; });
  }

  /* ---------- Summen: EINE Berechnung für Warenkorb und Kasse ----------
     Grundlage sind die gespeicherten Artikel (preis_cent je Stück, menge) – ganze Cent, keine Kommazahlen. */
  function summenBerechnen(liste) {
    var warenwert = liste.reduce(function (s, pos) { return s + pos.preis_cent * pos.menge; }, 0);
    var versand = versandCent(warenwert);
    var gesamt = warenwert + versand;
    return { anzahl: anzahl(liste), warenwert: warenwert, versand: versand, gesamt: gesamt, mwst: mwstCent(gesamt) };
  }

  /* Summenliste (dl) für Warenkorb und Kasse, gefüllt mit summenEintragen() */
  function summenListe() {
    return el('dl', null, [
      el('dt', { text: 'Anzahl' }), el('dd', { class: 'wk-anzahl' }),
      el('dt', { text: 'Warenwert', 'data-einfach': 'Preis der Artikel' }), el('dd', { class: 'wk-warenwert' }),
      el('dt', { text: 'Versand' }), el('dd', { class: 'wk-versand' }),
      el('dt', { text: 'Gesamtsumme', 'data-einfach': 'Summe mit Versand' }), el('dd', { class: 'wk-gesamt gesamt' }),
      el('dt', { text: 'darin enthaltene MwSt. (' + Math.round(MWST_SATZ * 100) + ' %)', 'data-einfach': 'Davon Steuer (' + Math.round(MWST_SATZ * 100) + ' %)' }), el('dd', { class: 'wk-mwst' }),
      el('dt', { text: 'Lieferzeit', 'data-einfach': 'Lieferung in' }), el('dd', { text: LIEFERZEIT })
    ]);
  }

  function summenEintragen(bereich, s) {
    bereich.querySelector('.wk-anzahl').textContent = s.anzahl + ' Artikel';
    bereich.querySelector('.wk-warenwert').textContent = euro(s.warenwert);
    bereich.querySelector('.wk-versand').textContent = s.versand === 0 ? euro(0) + ' (versandkostenfrei)' : euro(s.versand);
    bereich.querySelector('.wk-gesamt').textContent = euro(s.gesamt);
    bereich.querySelector('.wk-mwst').textContent = euro(s.mwst);
  }

  function preisHinweisAbsatz() {
    return el('p', {
      class: 'preishinweis',
      text: 'Artikelpreise inkl. MwSt., zzgl. Versand. Versand ' + euro(VERSAND_CENT) + ', ab ' + euroKurz(VERSANDFREI_AB_CENT) + ' Warenwert versandkostenfrei.',
      'data-einfach': 'Alle Preise inkl. MwSt., zzgl. Versand. Das heißt: Die Steuer ist schon drin. Der Versand kommt noch dazu. Ab einem Warenwert von 50 € ist der Versand kostenlos.'
    });
  }

  /* Einfache Sprache (js/app.js): neu gebaute Texte gleich in der gewählten Fassung zeigen */
  function spracheAnwenden(wurzel) {
    if (window.studioSprache) window.studioSprache.anwenden(wurzel);
  }

  /* Rückmeldung nach "In den Warenkorb" (role="status": wird vorgelesen) */
  function rueckmeldung(ziel, ergebnis) {
    ziel.textContent = '';
    if (!ergebnis) {
      ziel.textContent = 'Dieser Artikel konnte nicht in den Warenkorb gelegt werden.';
      return;
    }
    var grund = grenzText(ergebnis.max, ergebnis.bestand, ergebnis.farbe);
    if (ergebnis.hinzu === 0) {
      ziel.appendChild(document.createTextNode(grund + ' – es sind bereits ' + ergebnis.menge + ' Stück im Warenkorb. '));
      ziel.appendChild(el('a', { href: warenkorbLink(), text: 'Zum Warenkorb' }));
      return;
    }
    var satz = ergebnis.hinzu < ergebnis.gewuenscht
      ? grund + ' – jetzt ' + ergebnis.menge + ' Stück im Warenkorb. '
      : (ergebnis.hinzu > 1 ? ergebnis.hinzu + ' × ' : '') + ergebnis.farbe + ' in den Warenkorb gelegt. ';
    ziel.appendChild(document.createTextNode(satz));
    ziel.appendChild(el('a', { href: warenkorbLink(), text: 'Zum Warenkorb' }));
  }

  /* ---------- Katalogseiten (brauchen data/shopdaten.js) ---------- */
  function kategorie(id) { return finde(KATALOG.categories, 'id', id); }
  function produkt(id) { var p = finde(KATALOG.products, 'id', id); return p && p.active ? p : null; }
  function produkteVon(katId) {
    return KATALOG.products.filter(function (p) { return p.active && p.category_id === katId; });
  }

  /* Produktkachel (Kategorieseite)
     Zuerst aus dem Katalog (Rückfall), "In den Warenkorb" gesperrt. ausDb(d) übernimmt Name, Kurztext und
     Preis aus der Datenbank und gibt den Button frei; der Warenkorb bekommt Name und Preis aus der Datenbank. */
  function produktKarte(p) {
    var erste = p.variants[0];
    var link = produktSeiteLink(seitenName(p.slug));
    var status = el('p', { class: 'kauf-status', role: 'status' });
    var knopf = el('button', { class: 'knopf', type: 'button', text: 'In den Warenkorb' });
    knopf.disabled = true;   /* bis die Datenbank antwortet */
    var nameLink = el('a', { href: link, text: p.name });
    var info = el('p', { class: 'prod-info', text: p.description_short });
    if (p.description_einfach) info.setAttribute('data-einfach', p.description_einfach);
    var preis = el('p', { class: 'preis', text: euro(cent(p.price_gross_eur)) });
    var dbDaten = null;

    knopf.addEventListener('click', function () {
      if (!dbDaten) return;
      var artikel = artikelAusKatalog(p, erste);   /* Farbe, SKU, Bestand, Seite aus dem Katalog */
      artikel.name = dbDaten.name;
      artikel.preis_cent = dbDaten.preis_cent;
      rueckmeldung(status, hinzufuegen(artikel, 1));
    });

    var karte = el('article', { class: 'prod-karte' }, [
      el('a', { class: 'bild-link', href: link }, [bildRahmen(p.id)]),
      el('h2', { class: 'prod-name' }, [nameLink]),
      info,
      el('p', { class: 'prod-farben', text: p.variants.length + ' Farben: ' + p.variants.map(function (v) { return v.color; }).join(', ') }),
      preis,
      el('p', { class: 'preishinweis', text: 'inkl. MwSt., zzgl. Versand' }),
      knopf,
      status
    ]);

    return {
      karte: karte,
      ausDb: function (d) {
        dbDaten = d;
        nameLink.textContent = d.name;
        if (d.kurztext) {
          info.removeAttribute('data-normal');
          info.textContent = d.kurztext;
          if (d.kurztext_einfach) info.setAttribute('data-einfach', d.kurztext_einfach);
          else info.removeAttribute('data-einfach');
        }
        preis.textContent = euro(d.preis_cent);
        knopf.disabled = false;
      }
    };
  }

  function nichtGefunden(titelEl, textEl, meldungText) {
    titelEl.textContent = meldungText;
    textEl.textContent = '';
    textEl.appendChild(el('a', { class: 'textlink', href: BASIS + 'index.html', text: 'Zurück zur Startseite' }));
  }

  function navigationMarkieren(katId) {
    document.querySelectorAll('.navi a').forEach(function (a) {
      if (a.getAttribute('href') === kategorieLink(katId)) a.setAttribute('aria-current', 'page');
    });
  }

  /* ---------- Datenbank (js/datenbank.js) ---------- */
  var DB_FEHLER_TEXT = 'Die aktuellen Produktdaten konnten gerade nicht geladen werden. Darum ist „In den Warenkorb“ im Moment gesperrt. Bitte laden Sie die Seite später neu.';
  var DB_FEHLER_EINFACH = 'Die Preise sind gerade nicht da. Sie können im Moment nichts in den Warenkorb legen. Bitte versuchen Sie es später noch einmal.';

  /* fragt die Datenbank; ohne datenbank.js gilt die Abfrage als gescheitert */
  function ausDatenbank(ids) {
    if (!window.studioDatenbank) return Promise.reject(new Error('datenbank.js fehlt'));
    return window.studioDatenbank.aktiveProdukte(ids);
  }

  /* leere Hinweiszeile (role="status"), wird erst bei Bedarf gefüllt – so lesen Screenreader sie vor */
  function dbHinweisFeld() {
    return el('p', { class: 'demo-box db-hinweis', role: 'status' });
  }

  function dbHinweisZeigen(feld, satz, satzEinfach) {
    feld.textContent = satz;
    if (satzEinfach) feld.setAttribute('data-einfach', satzEinfach);
    else feld.removeAttribute('data-einfach');
    feld.removeAttribute('data-normal');
    spracheAnwenden(feld.parentNode);
  }

  /* Startseite: Anzahl je Kategorie zuerst aus dem Katalog, nach der Antwort der Datenbank nur aktive Produkte
     (wie die Kategorieseite); Name, Kurztext und Preis der Bestseller aus der Datenbank */
  function startseite() {
    var katKarten = [].slice.call(document.querySelectorAll('[data-kategorie]'));
    function anzahlenZeigen(zaehlen) {
      katKarten.forEach(function (karte) {
        var span = karte.querySelector('.kat-anzahl');
        if (span) span.textContent = stueck(zaehlen(karte.getAttribute('data-kategorie')));
      });
    }
    anzahlenZeigen(function (katId) { return produkteVon(katId).length; });

    var karten = [].slice.call(document.querySelectorAll('[data-produkt]'));
    if (!karten.length) return;
    var hinweis = dbHinweisFeld();
    var raster = karten[0].parentNode;
    raster.parentNode.insertBefore(hinweis, raster);

    /* bis die Datenbank antwortet: Buttons gesperrt (kein Preis aus dem HTML im Warenkorb) */
    karten.forEach(function (karte) {
      var knopf = karte.querySelector('button.knopf');
      if (knopf) knopf.disabled = true;
    });

    /* eine Abfrage für alle Katalogprodukte: Bestseller-Karten und Anzahl je Kategorie */
    var ids = KATALOG.products.map(function (p) { return p.id; });
    karten.forEach(function (karte) {
      var id = karte.getAttribute('data-produkt');
      if (ids.indexOf(id) < 0) ids.push(id);
    });
    ausDatenbank(ids).then(function (db) {
      anzahlenZeigen(function (katId) {
        return KATALOG.products.filter(function (p) { return p.category_id === katId && db[p.id]; }).length;
      });
      karten.forEach(function (karte) {
        var id = karte.getAttribute('data-produkt');
        var d = db[id];
        var k = produkt(id);   /* Farben und Bestand aus dem Katalog */
        if (!d) { karte.hidden = true; return; }   /* in der Datenbank nicht aktiv: ausblenden */
        var name = karte.querySelector('.prod-name a');
        var info = karte.querySelector('.prod-info');
        var preis = karte.querySelector('.preis');
        var knopf = karte.querySelector('button.knopf');
        if (name) name.textContent = d.name;
        if (info && d.kurztext) info.textContent = d.kurztext;
        if (preis) preis.textContent = euro(d.preis_cent);
        if (!knopf || !k) return;
        var status = el('p', { class: 'kauf-status', role: 'status' });
        knopf.insertAdjacentElement('afterend', status);
        knopf.disabled = false;
        knopf.addEventListener('click', function () {
          var artikel = artikelAusKatalog(k, k.variants[0]);
          artikel.name = d.name;
          artikel.preis_cent = d.preis_cent;
          rueckmeldung(status, hinzufuegen(artikel, 1));
        });
      });
    }).catch(function () {
      dbHinweisZeigen(hinweis, DB_FEHLER_TEXT, DB_FEHLER_EINFACH);
    });
  }

  /* Kategorieseite: Karten aus dem Katalog (Bild, Farben, Bestand, Seitenname) als Rückfall;
     Name, Kurztext und Preis aus der Datenbank, nur aktive Produkte. Ohne Antwort: Hinweis, Buttons gesperrt. */
  function kategorieSeite() {
    var titel = document.getElementById('seiten-titel');
    var textEl = document.getElementById('seiten-text');
    var liste = document.getElementById('produktliste');
    var k = kategorie(parameter('id'));
    if (!k) { nichtGefunden(titel, textEl, 'Kategorie nicht gefunden'); return; }

    var produkte = produkteVon(k.id);
    document.title = k.name + ' – studio.leerzeile';
    titel.textContent = k.name;
    function anzahlZeigen(n) {
      /* geschützter Bindestrich (U+2011): kein Zeilenumbruch mitten in "Stifte-Etuis" */
      textEl.textContent = k.description.replace(/-/g, '‑') + ' · ' + stueck(n);
    }
    anzahlZeigen(produkte.length);

    var hinweis = dbHinweisFeld();
    liste.parentNode.insertBefore(hinweis, liste);
    var karten = produkte.map(function (p) {
      var k2 = produktKarte(p);
      liste.appendChild(k2.karte);
      return { p: p, k: k2 };
    });
    spracheAnwenden(liste);
    navigationMarkieren(k.id);
    if (!karten.length) return;

    ausDatenbank(produkte.map(function (p) { return p.id; })).then(function (db) {
      var sichtbar = 0;
      karten.forEach(function (x) {
        var d = db[x.p.id];
        if (!d) { x.k.karte.remove(); return; }   /* in der Datenbank nicht aktiv: nicht zeigen */
        x.k.ausDb(d);
        sichtbar++;
      });
      anzahlZeigen(sichtbar);
      if (!sichtbar) dbHinweisZeigen(hinweis, 'In dieser Kategorie sind derzeit keine Produkte erhältlich.',
        'In diesem Bereich gibt es im Moment keine Artikel.');
      spracheAnwenden(liste);
    }).catch(function () {
      dbHinweisZeigen(hinweis, DB_FEHLER_TEXT, DB_FEHLER_EINFACH);
    });
  }

  /* ---------- Produktseiten (website/produkte/*.html, erzeugt aus produkte.json) ----------
     Farbe, SKU, Bestand und Seitenname kommen aus den data-Attributen der Seite – kein Katalog nötig.
     Name, Preis, Kurztext und technische Daten kommen aus der Datenbank (das HTML ist der Rückfall). */

  /* Werte aus der Datenbank in die Seite übernehmen – nur als Text */
  function produktSeiteAusDatenbank(produktEl, d) {
    produktEl.setAttribute('data-name', d.name);
    produktEl.setAttribute('data-preis-cent', String(d.preis_cent));
    var h1 = produktEl.querySelector('h1');
    var krume = document.querySelector('.brotkrumen [aria-current="page"]');
    var preis = produktEl.querySelector('.preis');
    if (h1) h1.textContent = d.name;
    if (krume) krume.textContent = d.name;
    if (preis) preis.textContent = euro(d.preis_cent);
    document.title = d.name + ' – studio.leerzeile';

    /* Kurztext: normale und einfache Fassung (Schalter "Einfache Sprache", js/app.js) */
    var kurz = produktEl.querySelector('.produkt-kurztext');
    if (kurz && d.kurztext) {
      kurz.setAttribute('data-normal', d.kurztext);
      if (d.kurztext_einfach) kurz.setAttribute('data-einfach', d.kurztext_einfach);
      else kurz.removeAttribute('data-einfach');
      kurz.textContent = d.kurztext;
      spracheAnwenden(kurz.parentNode);
    }

    /* technische Daten: die erzeugten Zeilen (class="technik") durch die Angaben aus der Datenbank ersetzen */
    var bestand = produktEl.querySelector('.eckdaten .bestand-text');
    if (bestand && d.technik) {
      produktEl.querySelectorAll('.eckdaten .technik').forEach(function (x) { x.remove(); });
      var danach = bestand;
      d.technik.forEach(function (t) {
        var dt = el('dt', { class: 'technik', text: t.name });
        var dd = el('dd', { class: 'technik', text: t.wert });
        danach.insertAdjacentElement('afterend', dt);
        dt.insertAdjacentElement('afterend', dd);
        danach = dd;
      });
    }
  }

  function produktSeite() {
    var produktEl = document.querySelector('[data-produkt-id]');
    if (!produktEl) return;
    var farben = [].slice.call(produktEl.querySelectorAll('input[name="farbe"]'));
    var farbname = produktEl.querySelector('.farbname');
    var skuFeld = produktEl.querySelector('.sku');
    var bestandFeld = produktEl.querySelector('.bestand-text');
    var menge = produktEl.querySelector('#menge');
    var knopf = produktEl.querySelector('#in-den-warenkorb');
    var status = produktEl.querySelector('.kauf-status[role="status"]');
    if (!farben.length || !menge || !knopf || !status) return;

    /* erst nach der Antwort der Datenbank darf etwas in den Warenkorb (Preis aus der Datenbank) */
    var dbBereit = false;
    var hinweis = dbHinweisFeld();
    var kaufzeile = produktEl.querySelector('.kaufzeile');
    if (kaufzeile) kaufzeile.parentNode.insertBefore(hinweis, kaufzeile);
    else knopf.insertAdjacentElement('afterend', hinweis);

    function gewaehlt() { return finde(farben, 'checked', true) || farben[0]; }

    function artikelDerSeite() {
      var f = gewaehlt();
      return {
        sku: f.getAttribute('data-sku'),
        produkt_id: produktEl.getAttribute('data-produkt-id'),
        name: produktEl.getAttribute('data-name'),
        farbe: f.getAttribute('data-farbe'),
        preis_cent: produktEl.getAttribute('data-preis-cent'),
        bestand: f.getAttribute('data-bestand'),
        seite: produktEl.getAttribute('data-seite')
      };
    }

    /* ---------- Variantenbild: Bild der gewählten Farbe (data-bild), sonst das Standardbild ----------
       Erst im Hintergrund laden, dann tauschen: kein Flackern, kein kaputtes Bildsymbol.
       Breite und Höhe bleiben gleich (das Erzeugungsskript prüft gleiche Maße), damit nichts springt. */
    var bild = produktEl.querySelector('.produkt-bild img.kachelbild');
    var bildHinweis = produktEl.querySelector('.produkt-bild .bild-hinweis');
    var bildAuftrag = 0;
    var gemeldet = {};

    function bildSetzen(nr, src, alt) {
      if (nr !== bildAuftrag) return;   /* inzwischen andere Farbe gewählt */
      var standard = bild.getAttribute('data-standard-src');
      if (bild.getAttribute('src') !== src) bild.setAttribute('src', src);
      bild.setAttribute('alt', alt);
      if (bildHinweis && bildHinweis.hasAttribute('data-hinweis-standard')) {
        bildHinweis.textContent = bildHinweis.getAttribute(src === standard ? 'data-hinweis-standard' : 'data-hinweis-variante');
      }
    }

    function bildZeigen(f) {
      if (!bild || !bild.hasAttribute('data-standard-src')) return;
      var nr = ++bildAuftrag;
      var standardSrc = bild.getAttribute('data-standard-src');
      var standardAlt = bild.getAttribute('data-standard-alt') || '';
      var sku = f.getAttribute('data-sku');
      var src = f.getAttribute('data-bild');
      var alt = f.getAttribute('data-bild-alt') || standardAlt;
      if (!src) {
        if (!gemeldet[sku]) {
          gemeldet[sku] = true;
          console.info('studio.leerzeile: Für ' + sku + ' gibt es noch kein Variantenbild – die Seite zeigt das Standardbild.');
        }
        bildSetzen(nr, standardSrc, standardAlt);
        return;
      }
      if (bild.getAttribute('src') === src) { bildSetzen(nr, src, alt); return; }
      var vorab = new Image();
      vorab.onload = function () { bildSetzen(nr, src, alt); };
      vorab.onerror = function () {
        console.warn('studio.leerzeile: Variantenbild ' + src + ' (' + sku + ') konnte nicht geladen werden – die Seite zeigt das Standardbild.');
        bildSetzen(nr, standardSrc, standardAlt);
      };
      vorab.src = src;
    }

    /* Fehlt die Datei des Bildes im HTML (z. B. gelöscht): Standardbild statt kaputtem Bildsymbol */
    if (bild && bild.hasAttribute('data-standard-src')) {
      bild.addEventListener('error', function () {
        var standardSrc = bild.getAttribute('data-standard-src');
        if (bild.getAttribute('src') === standardSrc) return;
        console.warn('studio.leerzeile: Bild ' + bild.getAttribute('src') + ' konnte nicht geladen werden – die Seite zeigt das Standardbild.');
        bildAuftrag++;
        bildSetzen(bildAuftrag, standardSrc, bild.getAttribute('data-standard-alt') || '');
      });
    }

    function varianteZeigen() {
      var f = gewaehlt();
      bildZeigen(f);
      var bestand = Number(f.getAttribute('data-bestand'));
      farbname.textContent = f.getAttribute('data-farbe');
      skuFeld.textContent = f.getAttribute('data-sku');
      bestandFeld.textContent = bestand > 0 ? bestand + ' Stück auf Lager (Demo-Bestand)' : 'Derzeit nicht auf Lager';
      menge.max = String(Math.max(1, grenze(bestand)));
      if (+menge.value > grenze(bestand)) menge.value = String(Math.max(1, grenze(bestand)));
      knopf.disabled = bestand < 1 || !dbBereit;
      status.textContent = '';
    }

    farben.forEach(function (f) { f.addEventListener('change', varianteZeigen); });
    knopf.addEventListener('click', function () {
      var m = Math.max(1, Math.floor(+menge.value) || 1);   /* Begrenzung auf 10 bzw. Bestand übernimmt hinzufuegen() */
      rueckmeldung(status, hinzufuegen(artikelDerSeite(), m));
      menge.value = '1';
    });

    /* ?sku=… (Link aus dem Warenkorb) wählt die passende Farbe vor */
    var wunsch = parameter('sku');
    farben.forEach(function (f) { if (wunsch && f.getAttribute('data-sku') === wunsch) f.checked = true; });
    varianteZeigen();

    var id = produktEl.getAttribute('data-produkt-id');
    ausDatenbank([id]).then(function (db) {
      var d = db[id];
      if (!d) {   /* in der Datenbank nicht aktiv: nicht kaufbar */
        dbHinweisZeigen(hinweis, 'Dieses Produkt ist derzeit nicht erhältlich.', 'Diesen Artikel gibt es im Moment nicht.');
        return;
      }
      produktSeiteAusDatenbank(produktEl, d);
      dbBereit = true;
      varianteZeigen();
    }).catch(function () {
      dbHinweisZeigen(hinweis, DB_FEHLER_TEXT, DB_FEHLER_EINFACH);
    });
  }

  /* ---------- Warenkorbseite (ohne Katalog: alle Angaben stehen im Speicher) ---------- */
  var warenkorbNeuZeichnen = null;   /* wird gesetzt, wenn die Warenkorbseite aktiv ist (für pageshow) */

  function warenkorbSeite() {
    var ziel = document.getElementById('warenkorb-inhalt');
    var status = document.getElementById('warenkorb-status');
    var titel = document.getElementById('seiten-titel');

    function meldung(satz) { status.textContent = satz; }

    /* Schaltfläche zur Kasse: „Zur Kasse“, solange die Anmeldung nicht geklärt ist und für Angemeldete;
       „Als Gast zur Kasse“ nur, wenn sicher niemand angemeldet ist. */
    var angemeldet = null;   /* null = noch unklar */
    function kasseLinkBeschriften(link) {
      if (angemeldet === false) zweiFassungen(link, 'Als Gast zur Kasse', 'Ohne Konto zur Kasse');
      else zweiFassungen(link, 'Zur Kasse', 'Zur Kasse gehen');
    }
    /* getSession() liest die gespeicherte Anmeldung im Browser (keine Abfrage der Profile) */
    var db = window.studioDatenbank && window.studioDatenbank.verbindung && window.studioDatenbank.verbindung();
    if (!db) angemeldet = false;
    else {
      Promise.resolve(db.auth.getSession()).then(function (antwort) {
        angemeldet = !!(antwort && antwort.data && antwort.data.session && antwort.data.session.user);
      }, function () { angemeldet = false; }).then(function () {
        ziel.querySelectorAll('a.kasse-link').forEach(kasseLinkBeschriften);
      });
    }

    function summenAktualisieren(bereich) {
      summenEintragen(bereich, summenBerechnen(warenkorbLesen()));
    }

    function leerZeigen() {
      ziel.appendChild(el('p', { class: 'wk-leer', text: 'Ihr Warenkorb ist leer.', 'data-einfach': 'In Ihrem Warenkorb ist nichts.' }));
      ziel.appendChild(el('p', { class: 'ende' }, [el('a', { class: 'knopf hell', href: 'index.html#kat-titel', text: 'Zu den Produkten' })]));
    }

    function zeichnen() {
      ziel.textContent = '';
      var liste = warenkorbLesen();
      if (!liste.length) { leerZeigen(); spracheAnwenden(ziel); return; }

      var kasseLink = el('a', { class: 'knopf kasse-link', href: 'kasse.html' });
      kasseLinkBeschriften(kasseLink);
      var summenBereich = el('div', { class: 'wk-summen' }, [
        summenListe(),
        preisHinweisAbsatz(),
        el('p', { class: 'demo-box', text: 'Demo-Shop: Auch über die Kasse wird nichts bestellt und nichts bezahlt.',
          'data-einfach': 'Das ist ein Übungs-Shop. Auch an der Kasse kaufen Sie nichts wirklich. Sie bezahlen nichts.' }),
        el('div', { class: 'wk-aktionen' }, [
          kasseLink,
          el('a', { class: 'knopf hell', href: 'index.html#kat-titel', text: 'Weiter einkaufen' })
        ])
      ]);

      var ul = el('ul', { class: 'wk-liste' });
      liste.forEach(function (pos, i) {
        var max = grenze(pos.bestand);
        var feldId = 'menge-' + i;
        var wer = pos.name + ' in ' + pos.farbe;
        var link = produktSeiteLink(pos.seite) + '?sku=' + encodeURIComponent(pos.sku);
        var zeilensumme = el('p', { class: 'wk-zeilensumme preis', text: euro(pos.preis_cent * pos.menge) });
        var mengenfeld = el('input', { id: feldId, type: 'number', min: '1', max: String(max), value: String(pos.menge), inputmode: 'numeric' });
        var minus = el('button', { class: 'mengen-knopf', type: 'button', text: '−', 'aria-label': 'Menge von ' + wer + ' verringern' });
        var plus = el('button', { class: 'mengen-knopf', type: 'button', text: '+', 'aria-label': 'Menge von ' + wer + ' erhöhen' });
        var entfernenKnopf = el('button', { class: 'textknopf', type: 'button', text: 'Entfernen', 'aria-label': wer + ' entfernen' });
        var li = el('li', { class: 'wk-posten' }, [
          el('a', { class: 'wk-bild bild-link', href: link, tabindex: '-1', 'aria-hidden': 'true' }, [bildRahmen(pos.produkt_id, '')]),
          el('div', { class: 'wk-text' }, [
            el('h2', { class: 'wk-name' }, [el('a', { href: link, text: pos.name })]),
            el('p', { class: 'wk-meta', text: 'Farbe: ' + pos.farbe + ' · Art.-Nr. ' + pos.sku }),
            el('p', { class: 'wk-einzel', text: euro(pos.preis_cent) + ' je Stück' })
          ]),
          el('div', { class: 'wk-menge mengenfeld' }, [
            el('label', { for: feldId, text: 'Menge' }),
            el('div', { class: 'mengen-steuerung' }, [minus, mengenfeld, plus])
          ]),
          zeilensumme,
          el('div', { class: 'wk-entfernen' }, [entfernenKnopf])
        ]);

        function knoepfeAnpassen(menge) {
          minus.disabled = menge <= 1;
          plus.disabled = menge >= max;
        }

        /* Statistik: weniger Stück (− oder Eingabe) bzw. Entfernen = remove_from_cart mit der entfernten Stückzahl */
        var imKorb = pos.menge;
        function wenigerMelden(neu) {
          var weg = imKorb - neu;
          if (weg > 0) {
            statistik([{ event: 'remove_from_cart', item_id: pos.produkt_id, item_variant: pos.sku,
              quantity: weg, value_cents: pos.preis_cent * weg }]);
          }
          imKorb = neu;
        }

        function mengeAendern(gewuenscht) {
          var neu = mengeSetzen(pos.sku, gewuenscht);
          wenigerMelden(neu);
          mengenfeld.value = String(neu);
          zeilensumme.textContent = euro(pos.preis_cent * neu);
          knoepfeAnpassen(neu);
          summenAktualisieren(summenBereich);
          meldung(gewuenscht > max
            ? grenzText(max, pos.bestand, pos.farbe) + ' – Menge von ' + wer + ': ' + neu + ' Stück.'
            : 'Menge von ' + wer + ': ' + neu + ' Stück.');
        }

        mengenfeld.addEventListener('change', function () { mengeAendern(Math.floor(+mengenfeld.value) || 1); });
        minus.addEventListener('click', function () { mengeAendern((+mengenfeld.value || 1) - 1); });
        plus.addEventListener('click', function () { mengeAendern((+mengenfeld.value || 1) + 1); });
        knoepfeAnpassen(pos.menge);

        entfernenKnopf.addEventListener('click', function () {
          entfernen(pos.sku);
          wenigerMelden(0);
          meldung(wer + ' wurde entfernt.');
          if (!warenkorbLesen().length) { zeichnen(); titel.focus(); return; }
          var naechster = li.nextElementSibling || li.previousElementSibling;
          li.remove();
          summenAktualisieren(summenBereich);
          var fokus = naechster && naechster.querySelector('.textknopf');
          (fokus || titel).focus();
        });

        ul.appendChild(li);
      });

      ziel.appendChild(ul);
      ziel.appendChild(summenBereich);
      summenAktualisieren(summenBereich);
      spracheAnwenden(ziel);
    }

    warenkorbNeuZeichnen = function () { meldung(''); zeichnen(); };
    zeichnen();

    /* Statistik: Warenkorb angesehen – einmal je geladener Seite, nur wenn er nicht leer ist */
    var start = warenkorbLesen();
    if (start.length) statistik([{ event: 'view_cart', value_cents: summenBerechnen(start).warenwert }]);
  }

  /* ---------- Kasse (kasse.html): Demo-Bestellung in drei Schritten ----------
     1 „Angaben“ → 2 „Prüfen“ → 3 „Fertig“, alles auf dieser Seite: Nur die Ansicht wechselt, nichts kommt in die Adresse.
     Datenbasis: dieselben gespeicherten Artikel wie im Warenkorb (warenkorbLesen) und dieselbe Berechnung
     (summenBerechnen). shopdaten.js wird nicht gebraucht.
     Datenschutz:
     - KEIN <form>, kein Absenden, Enter löst nichts aus. Felder ohne name-Attribut – einzige Ausnahme: die zwei
       Radio-Knöpfe der Zahlungsart brauchen ein gemeinsames name, damit nur einer gewählt sein kann
       (ohne Formular geht damit nichts irgendwohin).
     - Eingaben stehen nur in den Feldern und zwischen den Schritten in einer Variablen im Arbeitsspeicher –
       nie in localStorage, sessionStorage, Cookies oder der Adresse. pagehide leert alles, pageshow beginnt bei Schritt 1.
     - Angemeldete: Name und Adresse aus dem eigenen Profil (profiles) werden NUR GELESEN, die E-Mail kommt aus der
       Anmeldung. Die Kasse schreibt nichts in die Datenbank.
     - Netzwerk sonst nur für das Statistik-Ereignis purchase (mit Einwilligung, js/statistik.js), nie mit Eingaben. */
  var kasseNeuZeichnen = null;   /* für pageshow (Zurück-Taste): Kasse frisch aufbauen */
  var KASSE_WARTEZEIT_MS = 6000;

  function laengeOk(min, max) {
    return function (v) { return v.length >= min && v.length <= max; };
  }

  /* Feldarten (Regeln wie in „Mein Konto“: Straße und Ort 2–100 Zeichen, PLZ genau 5 Ziffern) */
  var KASSE_FELDARTEN = {
    vorname: { label: 'Vorname', max: 100, pruef: laengeOk(2, 100),
      fehler: 'Bitte geben Sie einen Vornamen ein (2 bis 100 Zeichen).',
      fehlerEinfach: 'Bitte schreiben Sie den Vornamen. Er braucht mindestens 2 Zeichen.' },
    nachname: { label: 'Nachname', max: 100, pruef: laengeOk(2, 100),
      fehler: 'Bitte geben Sie einen Nachnamen ein (2 bis 100 Zeichen).',
      fehlerEinfach: 'Bitte schreiben Sie den Nachnamen. Er braucht mindestens 2 Zeichen.' },
    email: { label: 'E-Mail-Adresse', labelEinfach: 'E-Mail', typ: 'email', inputmode: 'email', max: 254,
      pruef: function (v) { return v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v); },
      fehler: 'Bitte geben Sie eine gültige E-Mail-Adresse ein, zum Beispiel name@example.com.',
      fehlerEinfach: 'Bitte schreiben Sie eine E-Mail-Adresse. So sieht sie aus: name@example.com' },
    strasse: { label: 'Straße und Hausnummer', labelEinfach: 'Straße und Haus-Nummer', max: 100, pruef: laengeOk(2, 100),
      fehler: 'Bitte geben Sie Straße und Hausnummer ein (2 bis 100 Zeichen).',
      fehlerEinfach: 'Bitte schreiben Sie die Straße und die Haus-Nummer.' },
    plz: { label: 'Postleitzahl', labelEinfach: 'Postleitzahl (PLZ)', inputmode: 'numeric', max: 5,
      pruef: function (v) { return /^[0-9]{5}$/.test(v); },
      fehler: 'Bitte geben Sie eine Postleitzahl mit genau 5 Ziffern ein.',
      fehlerEinfach: 'Die Postleitzahl hat genau 5 Ziffern. Zum Beispiel: 12345' },
    ort: { label: 'Ort', max: 100, pruef: laengeOk(2, 100),
      fehler: 'Bitte geben Sie einen Ort ein (2 bis 100 Zeichen).',
      fehlerEinfach: 'Bitte schreiben Sie den Ort. Zum Beispiel: Musterstadt' }
  };

  var KASSE_GRUPPEN = {
    kontakt: { felder: ['vorname', 'nachname', 'email'], name: 'Kontaktdaten', einfach: 'Ihr Name und Ihre E-Mail' },
    rechnung: { felder: ['strasse', 'plz', 'ort'], name: 'Rechnungsadresse', einfach: 'Adresse für die Rechnung' },
    liefer: { felder: ['vorname', 'nachname', 'strasse', 'plz', 'ort'], name: 'Lieferadresse', einfach: 'Adresse für die Lieferung' }
  };

  /* klar erfundene Beispieldaten – nur auf Knopfdruck und nur in leere Felder */
  var KASSE_BEISPIEL = {
    kontakt: { vorname: 'Max', nachname: 'Mustermann', email: 'max.mustermann@example.com' },
    rechnung: { strasse: 'Musterstraße 1', plz: '12345', ort: 'Musterstadt' },
    liefer: { vorname: 'Erika', nachname: 'Mustermann', strasse: 'Beispielweg 2', plz: '54321', ort: 'Beispielstadt' }
  };

  var ZAHLUNGSARTEN = [
    { wert: 'rechnung', text: 'Rechnung', einfach: 'Rechnung (erst die Ware, dann bezahlen)' },
    { wert: 'vorkasse', text: 'Vorkasse', einfach: 'Vorkasse (erst bezahlen, dann die Ware)' }
  ];

  var KASSE_SCHRITTE = [
    { name: 'Angaben', einfach: 'Ihre Daten' },
    { name: 'Prüfen', einfach: 'Prüfen' },
    { name: 'Fertig', einfach: 'Fertig' }
  ];

  /* zufällige UUID (v4) für die Demo-Bestellnummer; null, wenn der Browser keinen sicheren Zufall hat */
  function zufallsUuid() {
    var c = window.crypto;
    if (c && typeof c.randomUUID === 'function') {
      try { return c.randomUUID(); } catch (e) { /* weiter mit getRandomValues */ }
    }
    if (c && typeof c.getRandomValues === 'function') {
      var b = c.getRandomValues(new Uint8Array(16));
      b[6] = (b[6] & 0x0f) | 0x40;
      b[8] = (b[8] & 0x3f) | 0x80;
      var h = Array.prototype.map.call(b, function (x) { return (x + 0x100).toString(16).slice(1); }).join('');
      return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
    }
    return null;
  }

  /* Text mit normaler und einfacher Fassung setzen (für Texte, die sich ändern; js/app.js tauscht später mit) */
  function zweiFassungen(e, normal, einfach) {
    e.setAttribute('data-normal', normal);
    e.setAttribute('data-einfach', einfach);
    e.textContent = document.documentElement.getAttribute('data-sprache') === 'einfach' ? einfach : normal;
  }
  function textLeeren(e) {
    e.textContent = '';
    e.removeAttribute('data-normal');
    e.removeAttribute('data-einfach');
  }

  function kasseSeite() {
    var ziel = document.getElementById('kasse-inhalt');
    var status = document.getElementById('kasse-status');
    var titel = document.getElementById('seiten-titel');
    if (!ziel || !status) return;

    var SEITENTITEL = document.title;
    var lauf = 0;            /* zählt Neuaufbauten: späte Antworten der Datenbank für einen alten Stand verwerfen */
    var felder = [];         /* { gruppe, art, def, eingabe, fehlerText, box } */
    var zahlRadios = [];
    var zahlGruppe = null;
    var zahlFehler = null;
    var gleicheAdresse = null;
    var fehlerBox = null;
    var kontoHinweis = null;
    var angaben = null;      /* Eingaben zwischen „Angaben“ und „Prüfen“ – nur im Arbeitsspeicher */
    var abgeschickt = false; /* Sperre: eine Bestellung wird nur einmal abgeschickt und gezählt */
    var ansichten = {};
    var schrittListe = null;

    /* alle Eingaben verwerfen – nach der Demo-Bestellung und bevor die Seite verlassen wird */
    function felderLeeren() {
      ziel.querySelectorAll('input').forEach(function (f) {
        if (f.type === 'radio') f.checked = false;
        else if (f.type === 'checkbox') f.checked = true;
        else f.value = '';
      });
      angaben = null;
    }

    function leerZeigen() {
      ziel.appendChild(el('p', { class: 'wk-leer', text: 'Ihr Warenkorb ist leer.', 'data-einfach': 'In Ihrem Warenkorb ist nichts.' }));
      ziel.appendChild(el('p', { class: 'ende' }, [el('a', { class: 'knopf hell', href: 'index.html#kat-titel', text: 'Zu den Produkten' })]));
    }

    /* ----- Fortschritt: 1 Angaben · 2 Prüfen · 3 Fertig ----- */
    function schrittAnzeige() {
      var ol = el('ol', { class: 'kasse-schritte', 'aria-label': 'Schritte der Kasse' });
      KASSE_SCHRITTE.forEach(function (s, i) {
        ol.appendChild(el('li', null, [
          el('span', { class: 'kasse-schritt-nr', 'aria-hidden': 'true', text: String(i + 1) }),
          el('span', { class: 'kasse-schritt-name', text: s.name, 'data-einfach': s.einfach }),
          el('span', { class: 'sr-nur kasse-schritt-zusatz' })
        ]));
      });
      return ol;
    }

    function schrittSetzen(nr) {
      schrittListe.querySelectorAll('li').forEach(function (li, i) {
        var erledigt = i + 1 < nr;
        li.classList.toggle('erledigt', erledigt);
        if (i + 1 === nr) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
        li.querySelector('.kasse-schritt-nr').textContent = erledigt ? '✓' : String(i + 1);
        li.querySelector('.kasse-schritt-zusatz').textContent = erledigt ? ' (erledigt)' : '';
      });
      document.title = 'Kasse – Schritt ' + nr + ' von 3: ' + KASSE_SCHRITTE[nr - 1].name + ' – studio.leerzeile';
    }

    /* Ansicht wechseln; der Fokus geht auf die Überschrift des neuen Schritts */
    function ansichtZeigen(name, ueberschrift) {
      Object.keys(ansichten).forEach(function (k) { ansichten[k].hidden = k !== name; });
      schrittSetzen(name === 'angaben' ? 1 : name === 'pruefen' ? 2 : 3);
      window.scrollTo(0, 0);
      if (ueberschrift) ueberschrift.focus({ preventScroll: true });
    }

    /* ----- Bausteine für Übersicht, Prüfen und Fertig ----- */
    function artikelListe(liste) {
      var ul = el('ul', { class: 'kasse-artikel' });
      liste.forEach(function (pos) {
        ul.appendChild(el('li', null, [
          el('span', { class: 'kasse-artikel-name' }, [pos.name + ' · ' + pos.farbe]),
          el('span', { class: 'kasse-artikel-menge' }, [pos.menge + ' × ' + euro(pos.preis_cent)]),
          el('span', { class: 'kasse-artikel-summe preis' }, [euro(pos.preis_cent * pos.menge)])
        ]));
      });
      return ul;
    }

    function summenBlock(liste) {
      var summen = el('div', { class: 'wk-summen kasse-summen' }, [summenListe(), preisHinweisAbsatz()]);
      summenEintragen(summen, summenBerechnen(liste));
      return summen;
    }

    function uebersicht(liste) {
      return el('section', { class: 'kasse-uebersicht', 'aria-labelledby': 'kasse-titel-bestellung' }, [
        el('h2', { id: 'kasse-titel-bestellung', text: 'Ihre Bestellung' }),
        artikelListe(liste),
        summenBlock(liste),
        el('p', null, [el('a', { class: 'textlink', href: 'warenkorb.html', text: 'Warenkorb ändern' })])
      ]);
    }

    function artikelTeil(liste) {
      return el('section', { class: 'kasse-teil' }, [
        el('h3', { text: 'Artikel', 'data-einfach': 'Ihre Artikel' }),
        artikelListe(liste),
        summenBlock(liste)
      ]);
    }

    /* Zeilen einer Adresse: Texte aus den Eingaben nur als Text, nie als HTML */
    function zeilen(texte) {
      var p = el('p', { class: 'kasse-adresse' });
      texte.forEach(function (t, i) {
        if (i) p.appendChild(el('br'));
        p.appendChild(document.createTextNode(t));
      });
      return p;
    }

    function block(titelNormal, titelEinfach, inhalt) {
      return el('div', { class: 'kasse-block' }, [el('h3', { text: titelNormal, 'data-einfach': titelEinfach })].concat(inhalt));
    }

    /* mitEmail: im Schritt „Prüfen“ ja, auf der Bestätigung nein */
    function angabenTeil(a, mitEmail) {
      var name = a.kontakt.vorname + ' ' + a.kontakt.nachname;
      var bloecke = [];
      if (mitEmail) {
        bloecke.push(block('Kontaktdaten', 'Ihr Name und Ihre E-Mail', [zeilen([name, a.kontakt.email])]));
      }
      bloecke.push(block('Rechnungsadresse', 'Adresse für die Rechnung',
        [zeilen([name, a.rechnung.strasse, a.rechnung.plz + ' ' + a.rechnung.ort, 'Deutschland'])]));
      bloecke.push(block('Lieferadresse', 'Adresse für die Lieferung', a.liefer
        ? [zeilen([a.liefer.vorname + ' ' + a.liefer.nachname, a.liefer.strasse, a.liefer.plz + ' ' + a.liefer.ort, 'Deutschland'])]
        : [el('p', { class: 'kasse-adresse', text: 'wie Rechnungsadresse', 'data-einfach': 'gleich wie die Adresse für die Rechnung' })]));
      bloecke.push(block('Zahlungsart', 'Art der Bezahlung', [
        el('p', { class: 'kasse-adresse', text: a.zahlung.text, 'data-einfach': a.zahlung.einfach }),
        el('p', { class: 'kasse-zusatz', text: 'Demo: Es wird nichts bezahlt.', 'data-einfach': 'Das ist nur eine Übung. Sie bezahlen nichts.' })
      ]));
      return el('div', { class: 'kasse-bloecke' }, bloecke);
    }

    /* ----- Schritt 1: Angaben ----- */
    function feldBauen(gruppe, art) {
      var def = KASSE_FELDARTEN[art];
      var id = 'kasse-' + (gruppe === 'liefer' ? 'liefer-' : '') + art;
      var fehlerId = id + '-fehler';
      var eingabe = el('input', {
        id: id, type: def.typ || 'text', maxlength: String(def.max),
        autocomplete: 'off', spellcheck: 'false', 'aria-required': 'true', 'aria-describedby': fehlerId
      });
      if (def.inputmode) eingabe.setAttribute('inputmode', def.inputmode);
      if (art === 'email') eingabe.setAttribute('autocapitalize', 'off');
      /* Enter löst nichts aus (es gibt kein Formular; zur Sicherheit trotzdem abfangen) */
      eingabe.addEventListener('keydown', function (e) { if (e.key === 'Enter') e.preventDefault(); });
      var label = el('label', { for: id, text: def.label });
      if (def.labelEinfach) label.setAttribute('data-einfach', def.labelEinfach);
      /* Fehlertext unter dem Feld: role="alert", verknüpft über aria-describedby */
      var fehlerText = el('p', { class: 'feld-fehler', id: fehlerId, role: 'alert' });
      var f = { gruppe: gruppe, art: art, def: def, eingabe: eingabe, fehlerText: fehlerText,
        box: el('div', { class: 'kasse-feld' }, [label, eingabe, fehlerText]) };
      /* korrigiert? Fehlertext beim Verlassen des Feldes entfernen (neue Fehler erst bei „Weiter“) */
      eingabe.addEventListener('change', function () {
        if (eingabe.getAttribute('aria-invalid') === 'true') feldPruefen(f);
      });
      felder.push(f);
      return f.box;
    }

    function feldZuruecksetzen(f) {
      f.eingabe.removeAttribute('aria-invalid');
      f.box.classList.remove('ungueltig');
      textLeeren(f.fehlerText);
    }

    function feldPruefen(f) {
      var ok = f.def.pruef(f.eingabe.value.trim());
      f.eingabe.setAttribute('aria-invalid', ok ? 'false' : 'true');
      f.box.classList.toggle('ungueltig', !ok);
      if (ok) textLeeren(f.fehlerText);
      else zweiFassungen(f.fehlerText, 'Fehler: ' + f.def.fehler, 'Fehler: ' + f.def.fehlerEinfach);
      return ok;
    }

    function zahlungGewaehlt() {
      for (var i = 0; i < zahlRadios.length; i++) {
        if (zahlRadios[i].checked) return ZAHLUNGSARTEN[i];
      }
      return null;
    }

    function zahlungPruefen() {
      var ok = !!zahlungGewaehlt();
      zahlRadios.forEach(function (r) { r.setAttribute('aria-invalid', ok ? 'false' : 'true'); });
      zahlGruppe.classList.toggle('ungueltig', !ok);
      if (ok) textLeeren(zahlFehler);
      else zweiFassungen(zahlFehler, 'Fehler: Bitte wählen Sie eine Zahlungsart.', 'Fehler: Bitte wählen Sie: Rechnung oder Vorkasse.');
      return ok;
    }

    function gruppeBauen(gruppe, zusatz) {
      var g = KASSE_GRUPPEN[gruppe];
      var kinder = [el('legend', { text: g.name, 'data-einfach': g.einfach })];
      g.felder.forEach(function (art, i) {
        /* Vorname + Nachname und PLZ + Ort nebeneinander, wenn Platz ist */
        if (art === 'vorname' || art === 'plz') {
          kinder.push(el('div', { class: 'kasse-zeile' }, [feldBauen(gruppe, art), feldBauen(gruppe, g.felder[i + 1])]));
        } else if (art !== 'nachname' && art !== 'ort') {
          kinder.push(feldBauen(gruppe, art));
        }
      });
      if (gruppe !== 'kontakt') {
        kinder.push(el('p', { class: 'kasse-land', text: 'Land: Deutschland (Demo-Shop: Adressen nur in Deutschland)',
          'data-einfach': 'Land: Deutschland. Andere Länder gibt es in diesem Übungs-Shop nicht.' }));
      }
      return el('fieldset', { class: 'kasse-gruppe' }, kinder.concat(zusatz || []));
    }

    function beispielEinfuegen(meldung) {
      var n = 0;
      felder.forEach(function (f) {
        if (f.gruppe === 'liefer' && gleicheAdresse.checked) return;
        if (f.eingabe.value.trim() !== '') return;   /* nur leere Felder */
        f.eingabe.value = KASSE_BEISPIEL[f.gruppe][f.art];
        n++;
        if (f.eingabe.getAttribute('aria-invalid') === 'true') feldPruefen(f);
      });
      var zahlung = zahlungGewaehlt() ? '' : ' Bitte wählen Sie noch eine Zahlungsart.';
      var zahlungEinfach = zahlungGewaehlt() ? '' : ' Bitte wählen Sie noch die Art der Bezahlung.';
      if (!n) zweiFassungen(meldung, 'Alle Felder sind schon ausgefüllt. Es wurde nichts geändert.' + zahlung,
        'Alle Felder sind schon voll. Wir haben nichts geändert.' + zahlungEinfach);
      else zweiFassungen(meldung, (n === 1 ? '1 leeres Feld' : n + ' leere Felder') + ' mit Beispieldaten gefüllt.' + zahlung,
        'Wir haben ' + (n === 1 ? '1 leeres Feld' : n + ' leere Felder') + ' mit Beispielen gefüllt.' + zahlungEinfach);
    }

    function fehlerUebersicht(fehlerhaft) {
      textLeeren(fehlerBox);
      if (!fehlerhaft.length) return;
      var n = fehlerhaft.length;
      var titelText = el('p', { class: 'fehler-titel' });
      zweiFassungen(titelText,
        'Bitte prüfen Sie ' + (n === 1 ? '1 Angabe' : n + ' Angaben') + '. Die Hinweise stehen bei den Feldern.',
        (n === 1 ? 'Bei 1 Feld fehlt etwas.' : 'Bei ' + n + ' Feldern fehlt etwas.') + ' Die Hinweise stehen bei den Feldern.');
      var ul = el('ul');
      fehlerhaft.forEach(function (x) {
        var link = el('a', { href: '#' + x.ziel.id });
        zweiFassungen(link, x.text, x.einfach);
        link.addEventListener('click', function (e) { e.preventDefault(); x.ziel.focus(); });
        ul.appendChild(el('li', null, [link]));
      });
      fehlerBox.appendChild(titelText);
      fehlerBox.appendChild(ul);
    }

    function angabenPruefen() {
      var fehlerhaft = [];
      /* in der Reihenfolge auf der Seite (die Lieferadresse wird früher gebaut, steht aber weiter unten) */
      felder.slice().sort(function (a, b) {
        return a.eingabe.compareDocumentPosition(b.eingabe) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
      }).forEach(function (f) {
        if (f.gruppe === 'liefer' && gleicheAdresse.checked) { feldZuruecksetzen(f); return; }   /* ausgeblendet: nicht prüfen */
        var g = KASSE_GRUPPEN[f.gruppe];
        if (!feldPruefen(f)) {
          fehlerhaft.push({ ziel: f.eingabe, text: g.name + ': ' + f.def.label,
            einfach: g.einfach + ': ' + (f.def.labelEinfach || f.def.label) });
        }
      });
      if (!zahlungPruefen()) fehlerhaft.push({ ziel: zahlRadios[0], text: 'Zahlungsart', einfach: 'Art der Bezahlung' });
      fehlerUebersicht(fehlerhaft);
      if (fehlerhaft.length) fehlerhaft[0].ziel.focus();   /* Fokus auf das erste fehlerhafte Feld */
      return fehlerhaft.length === 0;
    }

    function angabenLesen() {
      var w = { kontakt: {}, rechnung: {}, liefer: {} };
      felder.forEach(function (f) { w[f.gruppe][f.art] = f.eingabe.value.trim(); });
      if (gleicheAdresse.checked) w.liefer = null;
      w.zahlung = zahlungGewaehlt();
      return w;
    }

    function angabenFormular() {
      var ueberschrift = el('h2', { id: 'kasse-titel-angaben', tabindex: '-1', text: 'Ihre Angaben', 'data-einfach': 'Ihre Daten' });
      fehlerBox = el('div', { class: 'fehler-box' });
      kontoHinweis = el('div', { class: 'kasse-konto-hinweis', role: 'status' });

      /* Demo-Hinweis + „Beispieldaten einfügen“ (füllt nur leere Felder) */
      var beispielMeldung = el('p', { class: 'kasse-beispiel-status', role: 'status' });
      var beispielKnopf = el('button', { class: 'knopf hell', type: 'button', text: 'Beispieldaten einfügen' });
      beispielKnopf.addEventListener('click', function () { beispielEinfuegen(beispielMeldung); });
      var demoBox = el('div', { class: 'demo-box kasse-hinweis' }, [
        el('p', { text: 'Demo: Bitte nur erfundene Angaben verwenden. Ihre Angaben werden nicht gespeichert und nicht gesendet.',
          'data-einfach': 'Das ist nur eine Übung. Bitte geben Sie keine echten Daten ein. Wir speichern Ihre Angaben nicht. Wir schicken Ihre Angaben nicht weg.' }),
        el('p', { text: 'Sie möchten nichts tippen? „Beispieldaten einfügen“ füllt nur leere Felder mit erfundenen Angaben.',
          'data-einfach': 'Sie wollen nichts schreiben? Dann tippen Sie auf „Beispieldaten einfügen“. Dann stehen erfundene Daten in den leeren Feldern.' }),
        el('p', { class: 'kasse-beispiel' }, [beispielKnopf]),
        beispielMeldung
      ]);

      /* Häkchen: Lieferadresse = Rechnungsadresse (gesetzt); abgewählt erscheint die Lieferadresse */
      gleicheAdresse = el('input', { type: 'checkbox', id: 'kasse-gleiche-adresse', 'aria-controls': 'kasse-lieferadresse' });
      gleicheAdresse.checked = true;
      var lieferGruppe = gruppeBauen('liefer');
      lieferGruppe.id = 'kasse-lieferadresse';
      lieferGruppe.hidden = true;
      gleicheAdresse.addEventListener('change', function () {
        lieferGruppe.hidden = gleicheAdresse.checked;
        if (gleicheAdresse.checked) felder.forEach(function (f) { if (f.gruppe === 'liefer') feldZuruecksetzen(f); });
      });
      gleicheAdresse.addEventListener('keydown', function (e) { if (e.key === 'Enter') e.preventDefault(); });
      var haekchen = el('label', { class: 'kasse-wahl', for: 'kasse-gleiche-adresse' }, [
        gleicheAdresse,
        el('span', { text: 'Lieferadresse entspricht der Rechnungsadresse', 'data-einfach': 'Die Lieferung geht an die Adresse für die Rechnung' })
      ]);

      /* Zahlungsart: nur zur Anzeige, keine Vorauswahl, Pflichtangabe */
      zahlFehler = el('p', { class: 'feld-fehler', id: 'kasse-zahlung-fehler', role: 'alert' });
      var zahlHinweis = el('p', { class: 'feld-hilfe', id: 'kasse-zahlung-hinweis', text: 'Demo: Es wird nichts bezahlt. Sie geben keine Zahlungsdaten ein.',
        'data-einfach': 'Das ist nur eine Übung. Sie bezahlen nichts. Sie geben keine Bank-Daten ein.' });
      var wahlen = ZAHLUNGSARTEN.map(function (z) {
        var id = 'kasse-zahlung-' + z.wert;
        /* name nur, damit die zwei Knöpfe zusammengehören (kein Formular – es wird nichts übertragen) */
        var r = el('input', { type: 'radio', id: id, name: 'kasse-zahlungsart', value: z.wert,
          'aria-describedby': 'kasse-zahlung-hinweis kasse-zahlung-fehler' });
        r.addEventListener('change', function () { if (zahlGruppe.classList.contains('ungueltig')) zahlungPruefen(); });
        r.addEventListener('keydown', function (e) { if (e.key === 'Enter') e.preventDefault(); });
        zahlRadios.push(r);
        return el('label', { class: 'kasse-wahl', for: id }, [r, el('span', { text: z.text, 'data-einfach': z.einfach })]);
      });
      zahlGruppe = el('fieldset', { class: 'kasse-gruppe' },
        [el('legend', { text: 'Zahlungsart', 'data-einfach': 'Art der Bezahlung' }), zahlHinweis].concat(wahlen, [zahlFehler]));

      var weiter = el('button', { class: 'knopf', type: 'button', text: 'Weiter zur Prüfung', 'data-einfach': 'Weiter zum Prüfen' });
      weiter.addEventListener('click', function () {
        if (!warenkorbLesen().length) { zeichnen(); titel.focus(); return; }   /* z. B. in einem anderen Tab geleert */
        if (!angabenPruefen()) return;
        textLeeren(beispielMeldung);   /* alte Rückmeldung nicht stehen lassen */
        angaben = angabenLesen();
        pruefenZeigen();
      });

      return el('section', { class: 'kasse-angaben', 'aria-labelledby': 'kasse-titel-angaben' }, [
        ueberschrift,
        kontoHinweis,
        demoBox,
        el('p', { class: 'kasse-einleitung', text: 'Alle Felder sind Pflichtfelder. Sie können die Demo-Kasse auch ohne Kundenkonto ausprobieren.',
          'data-einfach': 'Bitte füllen Sie alle Felder aus. Sie brauchen kein Konto.' }),
        fehlerBox,
        gruppeBauen('kontakt'),
        gruppeBauen('rechnung', [haekchen]),
        lieferGruppe,
        zahlGruppe,
        el('p', { class: 'kasse-aktion' }, [weiter])
      ]);
    }

    /* ----- Vorausfüllen für Angemeldete: nur lesen, nur leere Felder ----- */
    function eintragen(gruppe, art, wert) {
      if (typeof wert !== 'string' || !wert.trim()) return false;
      var f = finde(felder.filter(function (x) { return x.gruppe === gruppe; }), 'art', art);
      if (!f || f.eingabe.value.trim() !== '' || wert.trim().length > f.def.max) return false;
      f.eingabe.value = wert.trim();   /* .value – nie als HTML */
      return true;
    }

    function kontoHinweisZeigen(fall) {
      kontoHinweis.textContent = '';
      var p = el('p');
      kontoHinweis.appendChild(p);
      if (fall === 'voll') {
        zweiFassungen(p, 'Sie sind angemeldet. Wir haben Ihre gespeicherten Angaben eingetragen.',
          'Sie sind angemeldet. Wir haben Ihre Daten aus Ihrem Konto eingetragen.');
      } else if (fall === 'ohneAdresse') {
        zweiFassungen(p, 'Sie sind angemeldet. Wir haben Ihren Namen und Ihre E-Mail-Adresse eingetragen. In „Mein Konto“ ist noch keine Adresse gespeichert. Bitte tragen Sie die Adresse hier ein.',
          'Sie sind angemeldet. Wir haben Ihren Namen und Ihre E-Mail eingetragen. In Ihrem Konto steht noch keine Adresse. Bitte schreiben Sie die Adresse hier in die Felder.');
        kontoHinweis.appendChild(el('p', null, [el('a', { class: 'textlink', href: 'konto.html', text: 'Adresse in „Mein Konto“ speichern' })]));
      } else {
        zweiFassungen(p, 'Sie sind angemeldet. Ihre gespeicherten Angaben konnten gerade nicht geladen werden. Bitte tragen Sie sie selbst ein.',
          'Sie sind angemeldet. Wir konnten Ihre Daten gerade nicht laden. Bitte schreiben Sie Ihre Daten selbst in die Felder.');
      }
    }

    function vorausfuellen(meinLauf) {
      var db = window.studioDatenbank && window.studioDatenbank.verbindung && window.studioDatenbank.verbindung();
      if (!db) return;   /* z. B. ohne Datenbank-Skripte: Felder bleiben leer */
      Promise.resolve(db.auth.getSession()).then(function (antwort) {
        var sitzung = antwort && antwort.data && antwort.data.session;
        var nutzer = sitzung && sitzung.user;
        if (meinLauf !== lauf || !nutzer || !nutzer.id) return;   /* Gast: nichts tun */
        eintragen('kontakt', 'email', nutzer.email);              /* E-Mail aus der Anmeldung */
        var steuerung = new AbortController();
        var uhr = setTimeout(function () { steuerung.abort(); }, KASSE_WARTEZEIT_MS);
        /* nur lesen: eigene Profilzeile (Zeilenregel: nur die eigene ist sichtbar) */
        var abfrage = db.from('profiles').select('first_name,last_name,street,postal_code,city')
          .eq('id', nutzer.id).abortSignal(steuerung.signal).maybeSingle();
        return Promise.resolve(abfrage).then(function (r) {
          clearTimeout(uhr);
          if (meinLauf !== lauf) return;
          var d = r && !r.error && r.data;
          if (!d) { kontoHinweisZeigen('fehler'); return; }
          eintragen('kontakt', 'vorname', d.first_name);
          eintragen('kontakt', 'nachname', d.last_name);
          var adresse = [d.street, d.postal_code, d.city].every(function (x) { return typeof x === 'string' && x.trim(); });
          if (adresse) {
            eintragen('rechnung', 'strasse', d.street);
            eintragen('rechnung', 'plz', d.postal_code);
            eintragen('rechnung', 'ort', d.city);
          }
          kontoHinweisZeigen(adresse ? 'voll' : 'ohneAdresse');
        }, function () {
          clearTimeout(uhr);
          if (meinLauf === lauf) kontoHinweisZeigen('fehler');
        });
      }).catch(function () { /* still: die Kasse funktioniert auch ohne Vorausfüllen */ });
    }

    /* ----- Schritt 2: Prüfen ----- */
    function pruefenZeigen() {
      var liste = warenkorbLesen();
      if (!liste.length) { zeichnen(); titel.focus(); return; }
      var v = ansichten.pruefen;
      v.textContent = '';
      var ueberschrift = el('h2', { tabindex: '-1', text: 'Bitte prüfen Sie Ihre Bestellung', 'data-einfach': 'Bitte prüfen Sie alles' });
      var zurueck = el('button', { class: 'knopf hell', type: 'button', text: 'Zurück' });
      var abschicken = el('button', { class: 'knopf', type: 'button', text: 'Demo-Bestellung abschicken', 'data-einfach': 'Übungs-Bestellung abschicken' });
      zurueck.addEventListener('click', function () {
        ansichtZeigen('angaben', ansichten.angaben.querySelector('#kasse-titel-angaben'));
      });
      abschicken.addEventListener('click', function () { bestellungAbschicken(abschicken); });
      [
        ueberschrift,
        el('p', { class: 'kasse-einleitung', text: 'Noch ist nichts abgeschickt. Mit „Zurück“ können Sie Ihre Angaben ändern.',
          'data-einfach': 'Sie haben noch nichts abgeschickt. Sie wollen etwas ändern? Dann tippen Sie auf „Zurück“.' }),
        artikelTeil(liste),
        angabenTeil(angaben, true),
        el('p', { class: 'demo-box', text: 'Demo-Shop: Es wird nichts bestellt, nichts verschickt und nichts bezahlt.',
          'data-einfach': 'Das ist ein Übungs-Shop. Sie kaufen nichts wirklich. Wir schicken nichts. Sie bezahlen nichts.' }),
        el('div', { class: 'kasse-knoepfe' }, [zurueck, abschicken])
      ].forEach(function (k) { v.appendChild(k); });
      spracheAnwenden(v);
      ansichtZeigen('pruefen', ueberschrift);
    }

    /* ----- Abschicken: nur einmal; purchase erst hier ----- */
    function bestellungAbschicken(knopf) {
      if (abgeschickt || !angaben) return;
      var liste = warenkorbLesen();
      if (!liste.length) { zeichnen(); titel.focus(); return; }
      abgeschickt = true;
      knopf.disabled = true;

      var uuid = zufallsUuid();
      /* Statistik: eine Zeile je Artikel mit gemeinsamer Bestellnummer – nur Artikel, nie Eingaben */
      if (uuid) {
        statistik(liste.map(function (pos) {
          return { event: 'purchase', item_id: pos.produkt_id, item_variant: pos.sku,
            quantity: pos.menge, value_cents: pos.preis_cent * pos.menge, transaction_id: 'demo-' + uuid };
        }));
      }
      /* Bestätigung aus einer Kopie im Arbeitsspeicher; die Felder werden sofort geleert */
      var beleg = {
        nummer: 'DEMO-' + (uuid ? uuid.slice(0, 8) : Date.now().toString(16).slice(-8)).toUpperCase(),
        liste: liste,
        angaben: angaben
      };
      felderLeeren();
      warenkorbSpeichern([]);   /* Warenkorb leeren, Zähler → 0 */
      fertigZeigen(beleg);
    }

    /* ----- Schritt 3: Fertig ----- */
    function fertigZeigen(b) {
      var v = ansichten.fertig;
      v.textContent = '';
      var ueberschrift = el('h2', { tabindex: '-1', text: 'Vielen Dank! Ihre Demo-Bestellung ist abgeschickt.',
        'data-einfach': 'Danke! Ihre Übungs-Bestellung ist abgeschickt.' });
      [
        ueberschrift,
        el('p', { class: 'demo-box kasse-fertig-hinweis', text: 'Es wird nichts verschickt und nichts bezahlt. Sie erhalten keine E-Mail.',
          'data-einfach': 'Wir schicken Ihnen nichts. Sie bezahlen nichts. Sie bekommen keine E-Mail.' }),
        el('dl', { class: 'kasse-nummer' }, [
          el('dt', { text: 'Demo-Bestellnummer', 'data-einfach': 'Nummer der Übungs-Bestellung' }),
          el('dd', { text: b.nummer })
        ]),
        artikelTeil(b.liste),
        angabenTeil(b.angaben, false),
        el('p', { class: 'kasse-einleitung kasse-nicht-gespeichert', text: 'Ihre Angaben haben wir nicht gespeichert. Diese Übersicht verschwindet, sobald Sie die Seite verlassen.',
          'data-einfach': 'Wir haben Ihre Daten nicht gespeichert. Wenn Sie die Seite verlassen, ist diese Übersicht weg.' }),
        el('p', { class: 'kasse-knoepfe' }, [el('a', { class: 'knopf', href: 'index.html#kat-titel', text: 'Weiter einkaufen' })])
      ].forEach(function (k) { v.appendChild(k); });
      spracheAnwenden(v);
      ansichtZeigen('fertig', ueberschrift);
    }

    function zeichnen() {
      lauf++;
      abgeschickt = false;
      angaben = null;
      felder = [];
      zahlRadios = [];
      ziel.textContent = '';
      status.textContent = '';
      document.title = SEITENTITEL;
      var liste = warenkorbLesen();
      if (!liste.length) { leerZeigen(); spracheAnwenden(ziel); return; }
      schrittListe = schrittAnzeige();
      ansichten = {
        angaben: el('div', { class: 'kasse-ansicht' }, [el('div', { class: 'kasse-raster' }, [uebersicht(liste), angabenFormular()])]),
        pruefen: el('div', { class: 'kasse-ansicht kasse-schmal', hidden: '' }),
        fertig: el('div', { class: 'kasse-ansicht kasse-schmal', hidden: '' })
      };
      ziel.appendChild(schrittListe);
      ziel.appendChild(ansichten.angaben);
      ziel.appendChild(ansichten.pruefen);
      ziel.appendChild(ansichten.fertig);
      schrittSetzen(1);
      spracheAnwenden(ziel);
      vorausfuellen(lauf);
    }

    /* Verlassen: Eingaben, Prüfansicht und Bestätigung verwerfen (nichts im Zwischenspeicher des Browsers) */
    window.addEventListener('pagehide', function () {
      lauf++;
      felderLeeren();
      ziel.textContent = '';
    });
    kasseNeuZeichnen = zeichnen;
    zeichnen();
  }

  /* ---------- Start ---------- */
  /* zum Nachvollziehen im Browser (Konsole): studioWarenkorb.hinzufuegen(artikel, menge) */
  window.studioWarenkorb = { hinzufuegen: hinzufuegen, lesen: warenkorbLesen };

  zaehlerAktualisieren();
  window.addEventListener('storage', function () { zaehlerAktualisieren(); });

  /* Zurück-Taste: Seiten aus dem Browser-Zwischenspeicher zeigen sonst einen veralteten Stand.
     pageshow kommt bei jedem Anzeigen der Seite – Zähler und Warenkorb neu aus dem Speicher lesen. */
  window.addEventListener('pageshow', function (ereignis) {
    zaehlerAktualisieren();
    if (ereignis.persisted && warenkorbNeuZeichnen) warenkorbNeuZeichnen();
    if (ereignis.persisted && kasseNeuZeichnen) kasseNeuZeichnen();   /* Formular frisch, Eingaben verworfen */
  });

  var seite = document.body.getAttribute('data-seite');
  if (seite === 'warenkorb') warenkorbSeite();
  else if (seite === 'kasse') kasseSeite();
  else if (seite === 'produktseite') produktSeite();
  else if (KATALOG && seite === 'start') startseite();
  else if (KATALOG && seite === 'kategorie') kategorieSeite();
})();
