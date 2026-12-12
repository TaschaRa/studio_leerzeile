/* studio.leerzeile – Admin-Seite (admin.html, <body data-seite="admin">)
   Braucht vorher: js/lib/supabase.js, js/supabase_config.js, js/datenbank.js (studioDatenbank.verbindung()).

   Regeln:
   - Die Seite steht in keinem Menü und hat noindex. Wer nicht angemeldet oder kein Admin ist, sieht nur "Kein Zugriff".
   - Reihenfolge: Anmeldung beim Server prüfen (getUser) → eigene Rolle aus profiles lesen → nur bei "admin"
     Produkte und Kundenkonten laden. Diese Prüfung ist nur Bedienung; der echte Schutz sind die
     Zeilenregeln in der Datenbank (supabase/schema.sql, is_admin()).
   - Produkte: Name, Preis (Eingabe in Euro, gespeichert in Cent als price_cents) und "Im Shop" (active) ändern.
     Jedes Produkt hat seine eigene Schaltfläche – ein Speichern ändert genau eine Zeile.
   - Nach jedem Speichern: update gibt die geänderten Zeilen zurück (es muss genau eine sein), danach wird die
     Zeile neu gelesen (select) und mit der Eingabe verglichen. Nur dann "Gespeichert", sonst Fehlermeldung.
   - Kundenkonten: Name, Ort, Rolle – nur ansehen. Die Rolle ist über die Website nicht änderbar.
   - Reiter Produkte · Kundenkonten · Statistik · Chatbot (Tastatur: Pfeiltasten, Pos1, Ende).
   - Chatbot: Modell Haiku oder Sonnet (Tabelle chatbot_einstellungen, eine Zeile, id = 1), beim ersten Öffnen
     des Reiters geladen. Speichern wie bei den Produkten: update(...).eq('id', 1).select('id') muss genau eine
     Zeile liefern, danach neu lesen und vergleichen. Das Chatfenster selbst gibt es auf admin.html nicht.
   - Chatbot-Dashboard (Tag 54): liest die Ansichten chatbot_ueberblick, _tage, _seiten_geraete, _modelle_versionen
     (nur Zahlen, keine Fragen und Antworten). Kosten heute und im Monat, Hochrechnung, Budget (BUDGET_USD),
     Kosten je Gespräch, Tokens, Fragen je Tag, Seiten, Geräte, Quoten, Kosten je Modell und Anweisungsversion.
   - Kontaktanfragen: lesen und nur den Status ändern (neu/erledigt); Speichern wie bei den Produkten (genau eine
     Zeile, neu lesen, vergleichen). „Antwort vorschlagen“ ruft die Edge Function chat (art "vorschlag") mit dem
     Zugangsschlüssel der Anmeldung auf; die Funktion prüft selbst Anmeldung und is_admin(). Der Vorschlag steht
     nur im Textfeld zum Bearbeiten – gesendet wird nichts, gespeichert wird er nicht.
   - Statistik: liest die Ansichten statistik_ueberblick, _produkte, _tage, _ausstieg (letzte 30 Tage) beim ersten
     Öffnen des Reiters. Quoten immer anzeigen, bei weniger als 10 Besuchen mit "zu wenige Daten".
     "Alle Statistikdaten löschen": Rückfrage ("Ja, endgültig löschen" / "Abbrechen"), dann löschen und
     nachzählen – "Gelöscht" nur, wenn die Tabelle events wirklich 0 Zeilen hat.
   - Admin-Merker: Nach bestätigter Rolle setzt die Seite localStorage "studio-leerzeile-admin" = "ja" –
     js/statistik.js sendet dann nichts. Ohne Admin-Rolle wird er gelöscht, ebenso beim Abmelden (js/konto.js).
   - Texte aus der Datenbank nur mit textContent; kein innerHTML, keine Konsole. */
(function () {
  'use strict';

  var bereich = document.getElementById('admin-inhalt');
  var status = document.getElementById('admin-status');
  if (!bereich || !status) return;

  var db = window.studioDatenbank ? window.studioDatenbank.verbindung() : null;
  var WARTEZEIT_MS = 10000;
  var PREIS_MAX_CENT = 99999;   /* 999,99 € */
  var BUDGET_USD = 5;           /* Monatsbudget für den Chatbot in US-Dollar (nur Anzeige) */
  var VORSCHLAG_WARTEZEIT_MS = 30000;

  var TEXT = {
    keinZugriff: 'Kein Zugriff',
    keineVerbindung: 'Die Verbindung zur Datenbank ist gerade nicht möglich. Bitte versuchen Sie es später noch einmal.',
    nichtGespeichert: 'Die Änderung wurde nicht gespeichert. Bitte laden Sie die Seite neu und versuchen Sie es noch einmal.'
  };

  /* ---------- Hilfen ---------- */
  function el(tag, attribute, kinder) {
    var e = document.createElement(tag);
    Object.keys(attribute || {}).forEach(function (k) {
      if (k === 'text') e.textContent = attribute[k];
      else if (k === 'class') e.className = attribute[k];
      else e.setAttribute(k, attribute[k]);
    });
    (kinder || []).forEach(function (k) { if (k) e.appendChild(typeof k === 'string' ? document.createTextNode(k) : k); });
    return e;
  }

  /* Abfrage mit Wartezeit (supabase-js: abortSignal) */
  function mitWartezeit(abfrage) {
    var ctrl = new AbortController();
    var uhr = setTimeout(function () { ctrl.abort(); }, WARTEZEIT_MS);
    return Promise.resolve(abfrage.abortSignal(ctrl.signal)).then(function (r) { clearTimeout(uhr); return r; },
      function (f) { clearTimeout(uhr); throw f; });
  }

  function text(v) { return typeof v === 'string' && v.trim() ? v.trim() : ''; }

  /* 5990 → "59,90" (ohne Kommazahl-Rechnung) */
  function euroText(cent) {
    var rest = cent % 100;
    return Math.floor(cent / 100) + ',' + (rest < 10 ? '0' : '') + rest;
  }

  /* Eingabe in Euro → { cent } oder { fehler } */
  function preisLesen(eingabe) {
    var t = eingabe.replace(/\s+/g, '').replace(/€$/, '');
    if (!t) return { fehler: 'Bitte geben Sie einen Preis ein.' };
    if (/^-/.test(t)) return { fehler: 'Der Preis darf nicht negativ sein.' };
    if (!/^\d{1,3}([.,]\d{1,2})?$/.test(t)) {
      if (/^\d{4,}([.,]\d*)?$/.test(t)) return { fehler: 'Der Preis darf höchstens 999,99 € betragen.' };
      return { fehler: 'Bitte geben Sie den Preis in Euro ein, zum Beispiel 59,90 – nur Ziffern und höchstens zwei Stellen nach dem Komma.' };
    }
    var teile = t.split(/[.,]/);
    var cent = parseInt(teile[0], 10) * 100 + (teile[1] ? parseInt((teile[1] + '0').slice(0, 2), 10) : 0);
    if (cent < 1) return { fehler: 'Der Preis muss mindestens 0,01 € betragen.' };
    if (cent > PREIS_MAX_CENT) return { fehler: 'Der Preis darf höchstens 999,99 € betragen.' };
    return { cent: cent };
  }

  function nameFehler(name) {
    if (!name) return 'Bitte geben Sie einen Namen ein.';
    if (name.length < 2) return 'Der Name braucht mindestens 2 Zeichen.';
    if (name.length > 100) return 'Der Name darf höchstens 100 Zeichen haben.';
    return '';
  }

  function keinZugriff() {
    status.textContent = '';
    bereich.textContent = '';
    bereich.appendChild(el('p', { class: 'admin-kein-zugriff', text: TEXT.keinZugriff }));
  }

  /* ---------- Produkte ---------- */
  function produktKarte(p) {
    var stand = { name: p.name, cent: p.price_cents, aktiv: p.active === true };
    var idTeil = String(p.id).replace(/[^A-Za-z0-9_-]/g, '-');

    var titel = el('h3', { id: 'produkt-' + idTeil, text: stand.name });
    var meta = el('p', { class: 'admin-meta' });
    function metaZeigen() {
      meta.textContent = 'Artikel ' + p.id + ' · ' + (stand.aktiv ? 'im Shop' : 'nicht im Shop');
    }
    metaZeigen();

    var fehlerBox = el('div', { class: 'fehler-box', role: 'alert', tabindex: '-1' });
    var meldung = el('p', { class: 'wk-status', role: 'status' });

    function feld(id, label, hilfe, attribute) {
      var eingabe = el('input', Object.assign({ id: id, type: 'text', autocomplete: 'off', spellcheck: 'false',
        'aria-describedby': (hilfe ? id + '-hilfe ' : '') + id + '-fehler' }, attribute || {}));
      var fehlerText = el('p', { class: 'feld-fehler', id: id + '-fehler', hidden: '' });
      var box = el('div', { class: 'kasse-feld' }, [
        el('label', { for: id, text: label }),
        hilfe ? el('p', { class: 'feld-hilfe', id: id + '-hilfe', text: hilfe }) : null,
        eingabe, fehlerText
      ]);
      return { eingabe: eingabe, fehlerText: fehlerText, box: box, label: label };
    }

    var name = feld('name-' + idTeil, 'Name', '', { maxlength: '100' });
    var preis = feld('preis-' + idTeil, 'Preis in Euro, z. B. 59,90', '', { inputmode: 'decimal' });
    var aktiv = el('input', { id: 'aktiv-' + idTeil, type: 'checkbox' });
    var knopf = el('button', { class: 'knopf', type: 'submit', text: 'Speichern' });

    function felderFuellen() {
      name.eingabe.value = stand.name;
      preis.eingabe.value = euroText(stand.cent);
      aktiv.checked = stand.aktiv;
    }
    felderFuellen();

    function feldFehler(f, satz) {
      f.eingabe.setAttribute('aria-invalid', satz ? 'true' : 'false');
      f.box.classList.toggle('ungueltig', !!satz);
      f.fehlerText.hidden = !satz;
      f.fehlerText.textContent = satz ? 'Fehler: ' + satz : '';
    }

    function fehlerListe(liste) {
      fehlerBox.textContent = '';
      if (!liste.length) return;
      fehlerBox.appendChild(el('p', { class: 'fehler-titel', text: 'Bitte prüfen Sie diese Angaben:' }));
      var ul = el('ul');
      liste.forEach(function (x) {
        var link = el('a', { href: '#' + x.f.eingabe.id, text: x.f.label + ': ' + x.satz });
        link.addEventListener('click', function (e) { e.preventDefault(); x.f.eingabe.focus(); });
        ul.appendChild(el('li', null, [link]));
      });
      fehlerBox.appendChild(ul);
      fehlerBox.focus();
    }

    var form = el('form', { class: 'admin-form', novalidate: '', 'aria-labelledby': titel.id }, [
      fehlerBox,
      el('div', { class: 'admin-felder' }, [name.box, preis.box]),
      el('p', { class: 'admin-schalter' }, [el('label', { for: aktiv.id }, [aktiv, 'Im Shop (für Kundinnen und Kunden sichtbar)'])]),
      el('p', { class: 'kasse-aktion' }, [knopf]),
      meldung
    ]);

    var laeuft = false;
    form.addEventListener('submit', function (e) {
      e.preventDefault();   /* nie abschicken: nichts in die URL */
      if (laeuft) return;
      meldung.textContent = '';
      var neuName = name.eingabe.value.trim();
      var nf = nameFehler(neuName);
      var pr = preisLesen(preis.eingabe.value);
      feldFehler(name, nf);
      feldFehler(preis, pr.fehler || '');
      var falsch = [];
      if (nf) falsch.push({ f: name, satz: nf });
      if (pr.fehler) falsch.push({ f: preis, satz: pr.fehler });
      fehlerListe(falsch);
      if (falsch.length) return;

      var neu = { name: neuName, price_cents: pr.cent, active: aktiv.checked };
      if (neu.name === stand.name && neu.price_cents === stand.cent && neu.active === stand.aktiv) {
        preis.eingabe.value = euroText(stand.cent);
        meldung.textContent = 'Keine Änderung – es wurde nichts gespeichert.';
        return;
      }

      laeuft = true;
      knopf.disabled = true;
      form.setAttribute('aria-busy', 'true');
      meldung.textContent = 'Wird gespeichert …';

      /* 1. ändern und die geänderten Zeilen zurückgeben lassen – es muss genau eine sein */
      mitWartezeit(db.from('products').update(neu).eq('id', p.id).select('id'))
        .then(function (r) {
          if (r.error || !Array.isArray(r.data) || r.data.length !== 1 || r.data[0].id !== p.id) return false;
          /* 2. Zeile neu lesen und mit der Eingabe vergleichen */
          return mitWartezeit(db.from('products').select('id,name,price_cents,active').eq('id', p.id)).then(function (r2) {
            var zeilen = !r2.error && Array.isArray(r2.data) ? r2.data : [];
            if (zeilen.length !== 1) return false;
            var z = zeilen[0];
            return z.name === neu.name && z.price_cents === neu.price_cents && z.active === neu.active ? z : false;
          });
        })
        .catch(function () { return false; })
        .then(function (z) {
          laeuft = false;
          knopf.disabled = false;
          form.removeAttribute('aria-busy');
          if (z) {
            stand = { name: z.name, cent: z.price_cents, aktiv: z.active === true };
            titel.textContent = stand.name;
            metaZeigen();
            felderFuellen();
            meldung.textContent = 'Gespeichert: ' + stand.name + ', ' + euroText(stand.cent) + ' €, ' +
              (stand.aktiv ? 'im Shop.' : 'nicht im Shop.');
          } else {
            meldung.textContent = '';
            felderFuellen();   /* Felder zeigen wieder den letzten bestätigten Stand */
            fehlerBox.textContent = '';
            fehlerBox.appendChild(el('p', { class: 'fehler-titel', text: TEXT.nichtGespeichert }));
            fehlerBox.focus();
          }
        });
    });

    return el('li', { class: 'admin-karte' }, [titel, meta, form]);
  }

  function produkteZeigen(liste) {
    var ul = el('ul', { class: 'admin-liste' });
    liste.forEach(function (p) { ul.appendChild(produktKarte(p)); });
    return el('section', { class: 'konto-abschnitt', 'aria-labelledby': 'admin-titel-produkte' }, [
      el('h2', { id: 'admin-titel-produkte', text: 'Produkte (' + liste.length + ')' }),
      el('p', { class: 'konto-text', text: 'Alle Produkte, auch die nicht im Shop sichtbaren. Preise sind Bruttopreise in Euro. Jede Änderung speichern Sie einzeln mit „Speichern“.' }),
      ul
    ]);
  }

  /* ---------- Kundenkonten (nur ansehen) ---------- */
  function kundenZeigen(liste) {
    var ul = el('ul', { class: 'admin-liste' });
    liste.forEach(function (k) {
      var name = [text(k.first_name), text(k.last_name)].filter(Boolean).join(' ');
      var rolle = k.role === 'admin' ? 'Admin' : k.role === 'kunde' ? 'Kunde' : '–';
      ul.appendChild(el('li', { class: 'admin-karte admin-kunde' }, [
        el('dl', { class: 'eckdaten konto-daten' }, [
          el('dt', { text: 'Name' }), el('dd', { text: name || '–' }),
          el('dt', { text: 'Ort' }), el('dd', { text: text(k.city) || '–' }),
          el('dt', { text: 'Rolle' }), el('dd', { text: rolle })
        ])
      ]));
    });
    return el('section', { class: 'konto-abschnitt', 'aria-labelledby': 'admin-titel-kunden' }, [
      el('h2', { id: 'admin-titel-kunden', text: 'Kundenkonten (' + liste.length + ')' }),
      el('p', { class: 'konto-text', text: 'Nur zum Ansehen. Die Rolle lässt sich über die Website nicht ändern.' }),
      liste.length ? ul : el('p', { class: 'konto-text', text: 'Noch keine Kundenkonten.' })
    ]);
  }

  /* ---------- Statistik (Ansichten aus supabase/statistik.sql, nur der Admin sieht Zahlen) ---------- */
  var zahlFormat = new Intl.NumberFormat('de-DE');
  var prozentFormat = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  function zahl(v) {
    var n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    return typeof n === 'number' && isFinite(n) ? n : null;
  }
  function anzahlText(v) { var n = zahl(v); return n === null ? '–' : zahlFormat.format(n); }
  function prozentText(v) { var n = zahl(v); return n === null ? '–' : prozentFormat.format(n) + ' %'; }
  /* Anteil in Prozent mit einer Nachkommastelle (nur Anzeige) */
  function anteil(teil, ganz) {
    var t = zahl(teil), g = zahl(ganz);
    return t === null || !g ? null : Math.round(1000 * t / g) / 10;
  }
  /* "2026-12-04" → "04.12.2026" (ohne Zeitzonen-Umrechnung) */
  function datumText(v) {
    var m = typeof v === 'string' && v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? m[3] + '.' + m[2] + '.' + m[1] : '–';
  }

  /* Quote immer zeigen; bei zu wenigen Daten den Hinweis daneben */
  function quoteElement(wert, zuWenig) {
    return el('span', null, [
      prozentText(wert),
      zuWenig ? el('span', { class: 'statistik-wenig', text: ' (zu wenige Daten)' }) : null
    ]);
  }

  function abschnitt(id, titel, satz, inhalt) {
    return el('section', { class: 'konto-abschnitt', 'aria-labelledby': id }, [
      el('h3', { id: id, class: 'statistik-titel', text: titel }),
      satz ? el('p', { class: 'konto-text', text: satz }) : null
    ].concat(inhalt));
  }

  function tabelle(beschriftung, kopf, zeilen) {
    var thead = el('thead', null, [el('tr', null, kopf.map(function (k) { return el('th', { scope: 'col', text: k }); }))]);
    var tbody = el('tbody', null, zeilen.map(function (z) {
      return el('tr', null, z.map(function (zelle, i) {
        return i === 0 ? el('th', { scope: 'row', text: zelle }) : el('td', { text: zelle });
      }));
    }));
    /* breite Tabellen scrollen in ihrem eigenen Rahmen, nie die ganze Seite */
    return el('div', { class: 'statistik-tabelle', role: 'region', 'aria-label': beschriftung, tabindex: '0' }, [
      el('table', null, [el('caption', { class: 'sr-nur', text: beschriftung }), thead, tbody])
    ]);
  }

  function statistikInhalt(d) {
    var u = d.ueberblick;
    var zuWenig = u.zu_wenige_daten === true || (zahl(u.besuche) || 0) < 10;

    var kennzahlen = el('dl', { class: 'statistik-kennzahlen' }, [
      el('div', null, [el('dt', { text: 'Besuche' }), el('dd', { text: anzahlText(u.besuche) })]),
      /* nicht im Trichter: In den Warenkorb geht es auch ohne Produktseite (Startseite, Kategorieseite) */
      el('div', null, [el('dt', { text: 'Besuche mit Produktansicht' }), el('dd', null, [
        anzahlText(u.besuche_mit_produktansicht),
        el('span', { class: 'statistik-anteil', text: prozentText(anteil(u.besuche_mit_produktansicht, u.besuche)) + ' aller Besuche' }),
        zuWenig ? el('span', { class: 'statistik-wenig', text: ' (zu wenige Daten)' }) : null
      ])]),
      el('div', null, [el('dt', { text: 'Warenkorb-Quote' }), el('dd', null, [quoteElement(u.warenkorb_quote_prozent, zuWenig)])]),
      el('div', null, [el('dt', { text: 'Bestellquote' }), el('dd', null, [quoteElement(u.bestell_quote_prozent, zuWenig)])]),
      el('div', null, [el('dt', { text: 'Abbruch im Warenkorb' }), el('dd', null, [quoteElement(u.abbruch_warenkorb_prozent, zuWenig)])])
    ]);
    var erklaerung = el('ul', { class: 'statistik-erklaerung' }, [
      el('li', { text: 'Besuch: eine Sitzung in einem Browser-Tab (nur mit Einwilligung gezählt).' }),
      el('li', { text: 'Besuche mit Produktansicht: Besuche, in denen mindestens eine Produktseite geöffnet wurde. Diese Zahl steht nicht im Trichter, weil man auch auf der Startseite und den Kategorieseiten in den Warenkorb legen kann.' }),
      el('li', { text: 'Warenkorb-Quote: Besuche mit „In den Warenkorb“ geteilt durch alle Besuche.' }),
      el('li', { text: 'Bestellquote: Besuche mit Demo-Bestellung geteilt durch alle Besuche.' }),
      el('li', { text: 'Abbruch im Warenkorb: Anteil der Besuche, die den Warenkorb angesehen, aber nicht bestellt haben.' }),
      el('li', { text: 'Demo-Bestellungen insgesamt: ' + anzahlText(u.bestellungen) + '.' })
    ]);

    /* Trichter (vier Stufen): Besuche je Stufe, Anteil jeweils an ALLEN Besuchen */
    var stufen = [
      ['Besuche', u.besuche],
      ['In den Warenkorb gelegt', u.besuche_mit_warenkorb],
      ['Warenkorb angesehen', u.besuche_mit_warenkorbansicht],
      ['Demo-Bestellung', u.besuche_mit_bestellung]
    ];
    var groesste = zahl(u.besuche) || 0;
    var trichter = el('ol', { class: 'statistik-trichter' }, stufen.map(function (s, i) {
      var anteilBesuche = i === 0 ? null : anteil(s[1], u.besuche);
      var balken = el('span', { class: 'statistik-balken', 'aria-hidden': 'true' });
      balken.style.width = groesste ? Math.min(100, Math.round(100 * (zahl(s[1]) || 0) / groesste)) + '%' : '0';
      return el('li', null, [
        el('span', { class: 'statistik-stufe', text: s[0] }),
        el('span', { class: 'statistik-wert' }, [
          anzahlText(s[1]) + (zahl(s[1]) === 1 ? ' Besuch' : ' Besuche') +
            (i === 0 ? '' : ' · ' + prozentText(anteilBesuche) + ' aller Besuche'),
          i > 0 && zuWenig ? el('span', { class: 'statistik-wenig', text: ' (zu wenige Daten)' }) : null
        ]),
        el('span', { class: 'statistik-balken-spur', 'aria-hidden': 'true' }, [balken])
      ]);
    }));

    /* je Produkt: Karten untereinander */
    var produkte = d.produkte.length ? el('ul', { class: 'admin-liste' }, d.produkte.map(function (p) {
      var ansichten = zahl(p.ansichten) || 0;
      return el('li', { class: 'admin-karte' }, [
        el('h4', { class: 'statistik-produkt', text: text(p.produkt_name) || text(p.produkt_id) || '–' }),
        el('p', { class: 'admin-meta', text: 'Artikel ' + (text(p.produkt_id) || '–') }),
        el('dl', { class: 'eckdaten konto-daten' }, [
          el('dt', { text: 'Ansichten' }), el('dd', { text: anzahlText(p.ansichten) }),
          el('dt', { text: 'In den Warenkorb' }), el('dd', { text: anzahlText(p.in_warenkorb_stueck) + ' Stück' }),
          el('dt', { text: 'Wieder entfernt' }), el('dd', { text: anzahlText(p.entfernt_stueck) + ' Stück' }),
          el('dt', { text: 'Bestellt' }), el('dd', { text: anzahlText(p.bestellt_stueck) + ' Stück' }),
          el('dt', { text: 'Warenkorb-Quote' }), el('dd', null, [quoteElement(p.warenkorb_quote_prozent, ansichten < 10)])
        ])
      ]);
    })) : el('p', { class: 'konto-text', text: 'Noch keine Produktdaten.' });

    var tage = d.tage.length
      ? tabelle('Zahlen je Tag', ['Tag', 'Besuche', 'Seitenaufrufe', 'Mit Warenkorb', 'Bestellungen'], d.tage.map(function (t) {
        return [datumText(t.tag), anzahlText(t.besuche), anzahlText(t.seitenaufrufe), anzahlText(t.besuche_mit_warenkorb), anzahlText(t.bestellungen)];
      }))
      : el('p', { class: 'konto-text', text: 'Noch keine Tage mit Daten.' });

    var ausstieg = d.ausstieg.length
      ? tabelle('Ausstiegsseiten', ['Seite', 'Besuche'], d.ausstieg.map(function (a) {
        return [text(a.seite) || '–', anzahlText(a.besuche)];
      }))
      : el('p', { class: 'konto-text', text: 'Noch keine Ausstiegsseiten.' });

    return [
      abschnitt('statistik-titel-kennzahlen', 'Kennzahlen', 'Letzte 30 Tage. Quoten bei weniger als 10 Besuchen nur als grober Hinweis.', [kennzahlen, erklaerung]),
      abschnitt('statistik-titel-trichter', 'Trichter', 'Besuche je Stufe, mit Anteil an allen Besuchen.', [trichter]),
      abschnitt('statistik-titel-produkte', 'Je Produkt', 'Ansichten, Stückzahlen und Warenkorb-Quote (Besuche mit „In den Warenkorb“ geteilt durch Besuche mit Ansicht).', [produkte]),
      abschnitt('statistik-titel-tage', 'Je Tag', 'Neueste zuerst; Tage nach deutscher Zeit.', [tage]),
      abschnitt('statistik-titel-ausstieg', 'Ausstiegsseiten', 'Letzte aufgerufene Seite jedes Besuchs.', [ausstieg])
    ];
  }

  /* lädt alle vier Ansichten; Promise mit den Daten oder null */
  function statistikLaden() {
    return Promise.all([
      mitWartezeit(db.from('statistik_ueberblick').select('*')),
      mitWartezeit(db.from('statistik_produkte').select('*')),
      mitWartezeit(db.from('statistik_tage').select('*')),
      mitWartezeit(db.from('statistik_ausstieg').select('*'))
    ]).then(function (r) {
      if (r.some(function (x) { return !x || x.error || !Array.isArray(x.data); })) return null;
      if (r[0].data.length !== 1) return null;
      return { ueberblick: r[0].data[0], produkte: r[1].data, tage: r[2].data, ausstieg: r[3].data };
    }).catch(function () { return null; });
  }

  /* Anzahl der Zeilen in events (Admin sieht alle; head: nur zählen, keine Zeilen übertragen) */
  function ereignisseZaehlen() {
    return mitWartezeit(db.from('events').select('id', { count: 'exact', head: true })).then(function (r) {
      return !r.error && Number.isInteger(r.count) ? r.count : null;
    }).catch(function () { return null; });
  }

  function statistikBereich() {
    var inhalt = el('div', { class: 'statistik-inhalt' });
    var ladeStatus = el('p', { class: 'wk-status', role: 'status' });

    /* Löschen in zwei Schritten: Schaltfläche → Rückfrage → löschen → nachzählen */
    var loeschStatus = el('p', { class: 'wk-status', role: 'status' });
    var fehlerBox = el('div', { class: 'fehler-box', role: 'alert', tabindex: '-1' });
    var loeschen = el('button', { class: 'knopf hell', type: 'button', text: 'Alle Statistikdaten löschen' });
    var frage = el('p', { class: 'statistik-frage', id: 'statistik-loeschen-frage', tabindex: '-1',
      text: 'Wirklich alle Statistikdaten löschen? Alle gezählten Ereignisse der letzten 30 Tage werden endgültig entfernt. Das lässt sich nicht rückgängig machen.' });
    var ja = el('button', { class: 'knopf', type: 'button', text: 'Ja, endgültig löschen' });
    var abbrechen = el('button', { class: 'knopf hell', type: 'button', text: 'Abbrechen' });
    var rueckfrage = el('div', { class: 'statistik-rueckfrage', role: 'group', 'aria-labelledby': 'statistik-loeschen-frage', hidden: '' }, [
      frage, el('p', { class: 'statistik-knoepfe' }, [ja, abbrechen])
    ]);

    function rueckfrageZeigen(an) {
      rueckfrage.hidden = !an;
      loeschen.hidden = an;
    }

    loeschen.addEventListener('click', function () {
      loeschStatus.textContent = '';
      fehlerBox.textContent = '';
      rueckfrageZeigen(true);
      frage.focus();
    });
    abbrechen.addEventListener('click', function () {
      rueckfrageZeigen(false);
      loeschStatus.textContent = 'Abgebrochen – es wurde nichts gelöscht.';
      loeschen.focus();
    });
    ja.addEventListener('click', function () {
      ja.disabled = true;
      abbrechen.disabled = true;
      loeschStatus.textContent = 'Wird gelöscht …';
      /* Supabase verlangt beim Löschen eine Bedingung: id >= 0 trifft alle Zeilen */
      mitWartezeit(db.from('events').delete().gte('id', 0))
        .then(function (r) { return r && r.error ? null : ereignisseZaehlen(); }, function () { return null; })
        .then(function (rest) {
          ja.disabled = false;
          abbrechen.disabled = false;
          rueckfrageZeigen(false);
          if (rest === 0) {   /* "Gelöscht" nur, wenn das Nachzählen 0 ergibt */
            loeschStatus.textContent = 'Gelöscht: Die Statistik enthält keine Einträge mehr.';
            laden();
            loeschen.focus();
            return;
          }
          loeschStatus.textContent = '';
          fehlerBox.textContent = '';
          fehlerBox.appendChild(el('p', { class: 'fehler-titel', text: rest === null
            ? 'Die Statistikdaten wurden nicht gelöscht. Die Datenbank hat nicht geantwortet oder das Löschen abgelehnt. Bitte versuchen Sie es noch einmal.'
            : 'Die Statistikdaten wurden nicht vollständig gelöscht: Es sind noch ' + zahlFormat.format(rest) +
              ' Einträge vorhanden (vielleicht kamen gerade neue dazu). Bitte versuchen Sie es noch einmal.' }));
          fehlerBox.focus();
          laden();
        });
    });

    function laden() {
      ladeStatus.textContent = 'Statistik wird geladen …';
      statistikLaden().then(function (d) {
        inhalt.textContent = '';
        if (!d) { ladeStatus.textContent = 'Die Statistik konnte nicht geladen werden. Bitte versuchen Sie es später noch einmal.'; return; }
        statistikInhalt(d).forEach(function (x) { inhalt.appendChild(x); });
        ladeStatus.textContent = '';
      });
    }

    var neuLaden = el('button', { class: 'knopf hell', type: 'button', text: 'Neu laden' });
    neuLaden.addEventListener('click', laden);

    var bereichEl = el('section', { class: 'konto-abschnitt', 'aria-labelledby': 'admin-titel-statistik' }, [
      el('h2', { id: 'admin-titel-statistik', text: 'Statistik' }),
      el('p', { class: 'konto-text', text: 'Anonyme Zählung mit Einwilligung, höchstens 30 Tage gespeichert. Ihre eigenen Besuche als Admin werden nicht gezählt.' }),
      el('p', { class: 'statistik-knoepfe' }, [neuLaden]),
      ladeStatus,
      inhalt,
      abschnitt('statistik-titel-loeschen', 'Statistikdaten löschen',
        'Zum Beispiel Testdaten aus der Vorschau. Ältere Einträge als 30 Tage löscht die Datenbank ohnehin jede Nacht.',
        [fehlerBox, el('p', { class: 'statistik-knoepfe' }, [loeschen]), rueckfrage, loeschStatus])
    ]);
    return { element: bereichEl, laden: laden };
  }

  /* ---------- Chatbot: Modell wählen (Tabelle chatbot_einstellungen, eine Zeile mit id = 1) ---------- */
  var MODELLE = { haiku: 'Claude Haiku 5.5', sonnet: 'Claude Sonnet 5.5' };

  /* "2026-12-09T14:05:00+00:00" → "09.12.2026, 15:05 Uhr" (Ortszeit des Browsers) */
  function zeitText(v) {
    var d = typeof v === 'string' ? new Date(v) : null;
    if (!d || isNaN(d.getTime())) return '';
    return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ', ' +
      d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr';
  }

  function chatbotBereich() {
    var stand = null;   /* zuletzt bestätigter Wert aus der Datenbank */
    var standZeile = null;
    var ladeStatus = el('p', { class: 'wk-status', role: 'status' });
    var meldung = el('p', { class: 'wk-status', role: 'status' });
    var fehlerBox = el('div', { class: 'fehler-box', role: 'alert', tabindex: '-1' });
    var zuletzt = el('p', { class: 'konto-text admin-meta' });
    var knopf = el('button', { class: 'knopf', type: 'submit', text: 'Speichern' });
    var wahl = {};

    var gruppe = el('fieldset', { class: 'kasse-gruppe' }, [el('legend', { text: 'Modell für die Antworten' })]);
    Object.keys(MODELLE).forEach(function (wert) {
      var r = el('input', { type: 'radio', name: 'chatbot-modell', id: 'chatbot-modell-' + wert, value: wert });
      wahl[wert] = r;
      gruppe.appendChild(el('label', { class: 'kasse-wahl', for: r.id }, [r,
        MODELLE[wert] + (wert === 'haiku' ? ' (Standard, günstig)' : ' (ausführlicher, etwa 20-mal teurer)')]));
    });

    function zeigen(z) {
      standZeile = z;
      stand = z.modell;
      wahl.haiku.checked = stand === 'haiku';
      wahl.sonnet.checked = stand === 'sonnet';
      var t = zeitText(z.geaendert_am);
      zuletzt.textContent = 'Aktuell: ' + MODELLE[stand] + (t ? ' · zuletzt geändert am ' + t : '');
    }

    function gueltig(r) {
      var z = !r.error && Array.isArray(r.data) && r.data.length === 1 ? r.data[0] : null;
      return z && (z.modell === 'haiku' || z.modell === 'sonnet') ? z : null;
    }

    var form = el('form', { class: 'admin-form', novalidate: '', 'aria-labelledby': 'admin-titel-chatbot' }, [
      fehlerBox, gruppe, zuletzt, el('p', { class: 'kasse-aktion' }, [knopf]), meldung
    ]);
    form.hidden = true;

    var geladen = false;
    function laden() {
      ladeStatus.textContent = 'Einstellung wird geladen …';
      mitWartezeit(db.from('chatbot_einstellungen').select('modell,geaendert_am').eq('id', 1))
        .then(gueltig, function () { return null; })
        .then(function (z) {
          if (!z) { ladeStatus.textContent = TEXT.keineVerbindung; return; }
          geladen = true;
          zeigen(z);
          form.hidden = false;
          ladeStatus.textContent = '';
        });
    }

    var laeuft = false;
    form.addEventListener('submit', function (e) {
      e.preventDefault();   /* nie abschicken: nichts in die URL */
      if (laeuft || !geladen) return;
      meldung.textContent = '';
      fehlerBox.textContent = '';
      var neu = wahl.sonnet.checked ? 'sonnet' : wahl.haiku.checked ? 'haiku' : '';
      if (!neu) {
        fehlerBox.appendChild(el('p', { class: 'fehler-titel', text: 'Fehler: Bitte wählen Sie ein Modell.' }));
        wahl.haiku.focus();
        return;
      }
      if (neu === stand) { meldung.textContent = 'Keine Änderung – es wurde nichts gespeichert.'; return; }

      laeuft = true;
      knopf.disabled = true;
      form.setAttribute('aria-busy', 'true');
      meldung.textContent = 'Wird gespeichert …';

      /* 1. ändern – es muss genau eine Zeile zurückkommen; 2. neu lesen und vergleichen */
      mitWartezeit(db.from('chatbot_einstellungen').update({ modell: neu }).eq('id', 1).select('id'))
        .then(function (r) {
          if (r.error || !Array.isArray(r.data) || r.data.length !== 1 || r.data[0].id !== 1) return null;
          return mitWartezeit(db.from('chatbot_einstellungen').select('modell,geaendert_am').eq('id', 1)).then(function (r2) {
            var z = gueltig(r2);
            return z && z.modell === neu ? z : null;
          });
        })
        .catch(function () { return null; })
        .then(function (z) {
          laeuft = false;
          knopf.disabled = false;
          form.removeAttribute('aria-busy');
          if (z) {
            zeigen(z);
            meldung.textContent = 'Gespeichert: Der Chatbot antwortet jetzt mit ' + MODELLE[z.modell] + '.';
          } else {
            meldung.textContent = '';
            zeigen(standZeile);   /* wieder der letzte bestätigte Stand */
            fehlerBox.appendChild(el('p', { class: 'fehler-titel', text: TEXT.nichtGespeichert }));
            fehlerBox.focus();
          }
        });
    });

    var bereichEl = el('section', { class: 'konto-abschnitt', 'aria-labelledby': 'admin-titel-chatbot' }, [
      el('h2', { id: 'admin-titel-chatbot', text: 'Chatbot' }),
      el('p', { class: 'konto-text', text: 'Sonnet ist je Frage etwa 20-mal teurer als Haiku. Beide nutzen das gemeinsame Kurs-Guthaben. Standard: Haiku.' }),
      el('p', { class: 'konto-text', text: 'Die Änderung gilt ab der nächsten Frage im Chatfenster. Scheitert Sonnet, antwortet Haiku. Unten sehen Sie nur Zahlen; Fragen und Antworten stehen nur im Supabase-Dashboard (Tabelle chat_protokoll).' }),
      ladeStatus,
      form
    ]);
    var dashboard = chatbotDashboard();
    var anfragen = kontaktanfragenBereich();
    bereichEl.appendChild(dashboard.element);
    bereichEl.appendChild(anfragen.element);
    return { element: bereichEl, laden: function () { laden(); dashboard.laden(); anfragen.laden(); } };
  }

  /* ---------- Chatbot-Dashboard (Ansichten aus supabase/chatbot.sql, nur Zahlen) ---------- */
  var dollarFormat = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  function dollarText(v) { var n = zahl(v); return n === null ? '–' : dollarFormat.format(n) + ' $'; }

  function kennzahl(titel, wert, zusatz) {
    return el('div', null, [el('dt', { text: titel }), el('dd', null, [wert,
      zusatz ? el('span', { class: 'statistik-anteil', text: zusatz }) : null])]);
  }

  function dashboardInhalt(d) {
    var u = d.ueberblick;
    var monat = zahl(u.kosten_monat) || 0;
    var tag = zahl(u.tag_im_monat) || 1;
    var tage = zahl(u.tage_im_monat) || 30;
    var hochrechnung = Math.round(monat / tag * tage * 10000) / 10000;
    var fragen = zahl(u.fragen_monat) || 0;
    var zuWenig = fragen < 10;

    var budgetAnteil = anteil(monat, BUDGET_USD);
    /* Balken nur Zierde (Salbei wie im Statistik-Trichter); die Zahlen stehen im Text davor */
    var budgetBalken = el('span', { class: 'statistik-balken' });
    budgetBalken.style.width = Math.min(100, Math.round(100 * monat / BUDGET_USD)) + '%';
    var budgetMeter = el('span', { class: 'statistik-balken-spur chatbot-budget', 'aria-hidden': 'true' }, [budgetBalken]);
    var budget = el('div', { class: 'chatbot-budget-zeile' }, [
      el('p', { class: 'konto-text', text: 'Budget: ' + dollarText(BUDGET_USD) + ' im Monat · verbraucht ' + dollarText(monat) +
        ' (' + prozentText(budgetAnteil) + ') · Hochrechnung bis Monatsende ' + dollarText(hochrechnung) +
        ' (' + prozentText(anteil(hochrechnung, BUDGET_USD)) + ')' }),
      budgetMeter,
      hochrechnung > BUDGET_USD ? el('p', { class: 'chatbot-warnung', text: 'Achtung: Die Hochrechnung liegt über dem Budget. Prüfen Sie das Modell (Haiku ist günstiger) und die Kosten je Gespräch.' }) : null
    ]);

    var kosten = el('dl', { class: 'statistik-kennzahlen' }, [
      kennzahl('Kosten heute', dollarText(u.kosten_heute)),
      kennzahl('Kosten im Monat', dollarText(u.kosten_monat), ' bis Tag ' + anzahlText(tag) + ' von ' + anzahlText(tage)),
      kennzahl('Hochrechnung Monatsende', dollarText(hochrechnung), ' (Kosten bisher ÷ Tage bisher × Tage im Monat)'),
      kennzahl('Gespräche im Monat', anzahlText(u.gespraeche)),
      kennzahl('Kosten je Gespräch', dollarText(u.kosten_je_gespraech), ' im Durchschnitt'),
      kennzahl('Teuerstes Gespräch', dollarText(u.kosten_teuerstes_gespraech)),
      kennzahl('Antwortvorschläge', anzahlText(u.vorschlaege_monat), ' · ' + dollarText(u.kosten_vorschlaege))
    ]);

    var fragenDl = el('dl', { class: 'statistik-kennzahlen' }, [
      kennzahl('Fragen heute', anzahlText(u.fragen_heute)),
      kennzahl('Fragen im Monat', anzahlText(u.fragen_monat), ' · ' + anzahlText(u.antworten_monat) + ' beantwortet'),
      el('div', null, [el('dt', { text: 'Fehlerquote' }), el('dd', null, [quoteElement(anteil(u.fehler_monat, fragen), zuWenig),
        el('span', { class: 'statistik-anteil', text: anzahlText(u.fehler_monat) + ' ohne Antwort wegen eines Fehlers' })])]),
      el('div', null, [el('dt', { text: 'Ablehnungsquote' }), el('dd', null, [quoteElement(anteil(u.abgewiesen_monat, fragen), zuWenig),
        el('span', { class: 'statistik-anteil', text: anzahlText(u.abgewiesen_monat) + ' nicht an Claude gesendet (persönliche Daten, Grenzen, zu lang)' })])]),
      kennzahl('Kontaktformular angeboten', anzahlText(u.kontaktformular_angeboten))
    ]);

    var tokens = el('dl', { class: 'statistik-kennzahlen' }, [
      kennzahl('Eingabe', anzahlText(u.tokens_ein), ' Tokens ohne Cache'),
      kennzahl('Ausgabe', anzahlText(u.tokens_aus), ' Tokens'),
      kennzahl('Cache geschrieben', anzahlText(u.tokens_cache_schreiben), ' Tokens'),
      kennzahl('Cache gelesen', anzahlText(u.tokens_cache_lesen), ' Tokens (deutlich günstiger)')
    ]);

    var tageListe = d.tage.slice().sort(function (a, b) { return String(b.tag).localeCompare(String(a.tag)); });
    var tageTab = tageListe.length
      ? tabelle('Chatbot je Tag', ['Tag', 'Fragen', 'Beantwortet', 'Ohne Antwort', 'Kosten'], tageListe.map(function (t) {
        return [datumText(t.tag), anzahlText(t.fragen), anzahlText(t.antworten), anzahlText(t.ohne_antwort), dollarText(t.kosten)];
      }))
      : el('p', { class: 'konto-text', text: 'Noch keine Fragen in den letzten 30 Tagen.' });

    function merkmal(name) {
      return d.seitenGeraete.filter(function (x) { return x.merkmal === name; })
        .sort(function (a, b) { return (zahl(b.fragen) || 0) - (zahl(a.fragen) || 0); });
    }
    var seiten = merkmal('seite');
    var geraete = merkmal('geraet');
    var seitenTab = seiten.length ? tabelle('Fragen je Seite', ['Seite', 'Fragen'], seiten.map(function (x) { return [text(x.wert) || '–', anzahlText(x.fragen)]; }))
      : el('p', { class: 'konto-text', text: 'Noch keine Seiten.' });
    var geraeteTab = geraete.length ? tabelle('Fragen je Gerät', ['Gerät', 'Fragen'], geraete.map(function (x) {
      return [x.wert === 'handy' ? 'Handy' : x.wert === 'desktop' ? 'Desktop' : (text(x.wert) || '–'), anzahlText(x.fragen)];
    })) : el('p', { class: 'konto-text', text: 'Noch keine Geräte.' });

    var modelle = d.modelle.slice().sort(function (a, b) { return (zahl(b.kosten) || 0) - (zahl(a.kosten) || 0); });
    var modelleTab = modelle.length
      ? tabelle('Kosten je Modell und Anweisungsversion', ['Modell', 'Version', 'Art', 'Anfragen', 'Kosten', 'Cache gelesen'], modelle.map(function (m) {
        return [text(m.modell) || '–', text(m.anweisung_version) || '–', m.art === 'vorschlag' ? 'Vorschlag' : 'Chat',
          anzahlText(m.anfragen), dollarText(m.kosten), anzahlText(m.tokens_cache_lesen)];
      }))
      : el('p', { class: 'konto-text', text: 'Noch keine Anfragen in diesem Monat.' });

    return [
      abschnitt('chatbot-titel-kosten', 'Kosten', 'Aktueller Kalendermonat, deutsche Zeit. Preise wie in der Edge Function (Anthropic-Preisliste).', [budget, kosten]),
      abschnitt('chatbot-titel-fragen', 'Fragen und Quoten', 'Fehler- und Ablehnungsquote: Anteil an allen Fragen im Monat.', [fragenDl]),
      abschnitt('chatbot-titel-tokens', 'Tokens im Monat', 'Eingabe ohne Cache, Ausgabe und die Tokens aus dem Prompt-Cache.', [tokens]),
      abschnitt('chatbot-titel-tage', 'Fragen je Tag', 'Letzte 30 Tage, neueste zuerst.', [tageTab]),
      abschnitt('chatbot-titel-seiten', 'Seiten und Geräte', 'Wo das Chatfenster benutzt wurde (letzte 30 Tage).', [seitenTab, geraeteTab]),
      abschnitt('chatbot-titel-modelle', 'Kosten je Modell und Anweisungsversion', 'Aktueller Monat.', [modelleTab])
    ];
  }

  function dashboardLaden() {
    return Promise.all([
      mitWartezeit(db.from('chatbot_ueberblick').select('*')),
      mitWartezeit(db.from('chatbot_tage').select('*')),
      mitWartezeit(db.from('chatbot_seiten_geraete').select('*')),
      mitWartezeit(db.from('chatbot_modelle_versionen').select('*'))
    ]).then(function (r) {
      if (r.some(function (x) { return !x || x.error || !Array.isArray(x.data); })) return null;
      if (r[0].data.length !== 1) return null;
      return { ueberblick: r[0].data[0], tage: r[1].data, seitenGeraete: r[2].data, modelle: r[3].data };
    }).catch(function () { return null; });
  }

  function chatbotDashboard() {
    var inhalt = el('div', { class: 'statistik-inhalt' });
    var ladeStatus = el('p', { class: 'wk-status', role: 'status' });
    var neuLaden = el('button', { class: 'knopf hell', type: 'button', text: 'Zahlen neu laden' });
    function laden() {
      ladeStatus.textContent = 'Zahlen werden geladen …';
      dashboardLaden().then(function (d) {
        inhalt.textContent = '';
        if (!d) { ladeStatus.textContent = 'Die Zahlen konnten nicht geladen werden. Bitte versuchen Sie es später noch einmal.'; return; }
        dashboardInhalt(d).forEach(function (x) { inhalt.appendChild(x); });
        ladeStatus.textContent = '';
      });
    }
    neuLaden.addEventListener('click', laden);
    return {
      element: el('section', { class: 'konto-abschnitt', 'aria-labelledby': 'admin-titel-chatbot-zahlen' }, [
        el('h2', { id: 'admin-titel-chatbot-zahlen', text: 'Kosten und Nutzung' }),
        el('p', { class: 'statistik-knoepfe' }, [neuLaden]),
        ladeStatus,
        inhalt
      ]),
      laden: laden
    };
  }

  /* ---------- Kontaktanfragen (Tabelle kontaktanfragen: lesen, nur Status ändern) ---------- */
  function funktionsAdresse() {
    var z = window.STUDIO_SUPABASE || {};
    return /^https:\/\/[a-z0-9]{10,40}\.supabase\.co$/.test(z.url || '') ? z.url + '/functions/v1/chat' : null;
  }

  var VORSCHLAG_FEHLER = {
    anmeldung: 'Ihre Anmeldung ist abgelaufen. Bitte melden Sie sich neu an.',
    kein_zugriff: 'Kein Zugriff: Nur Admins dürfen Vorschläge erzeugen.',
    stundengrenze: 'Die Stundengrenze des Chatbots ist erreicht. Bitte versuchen Sie es später noch einmal.',
    nicht_gefunden: 'Diese Anfrage gibt es nicht mehr.'
  };

  /* beiAenderung(neuerStatus): nur nach bestätigtem Speichern – hält den Zähler „davon X neu“ aktuell */
  function anfrageKarte(a, beiAenderung) {
    var nr = a.id;
    var stand = a.status;
    var statusText = el('p', { class: 'admin-meta' });
    var meldung = el('p', { class: 'wk-status', role: 'status' });
    var fehlerBox = el('div', { class: 'fehler-box', role: 'alert', tabindex: '-1' });
    var umschalten = el('button', { class: 'knopf hell', type: 'button' });
    var vorschlagen = el('button', { class: 'knopf hell', type: 'button', text: 'Antwort vorschlagen' });
    var entwurfId = 'anfrage-' + nr + '-entwurf';
    var entwurf = el('textarea', { id: entwurfId, class: 'admin-entwurf', rows: '8', autocomplete: 'off', spellcheck: 'true',
      'aria-describedby': entwurfId + '-hinweis' });
    var entwurfBereich = el('div', { class: 'admin-entwurf-bereich', hidden: '' }, [
      el('label', { class: 'chat-label', for: entwurfId, text: 'Entwurf zum Bearbeiten' }),
      el('p', { id: entwurfId + '-hinweis', class: 'konto-text admin-meta', text: 'Von Claude vorgeschlagen, nur aus dem Anliegen (ohne Name und E-Mail). Bitte prüfen und anpassen. Gesendet und gespeichert wird nichts.' }),
      entwurf
    ]);

    function zeigen() {
      statusText.textContent = 'Status: ' + (stand === 'erledigt' ? 'erledigt' : 'neu');
      umschalten.textContent = stand === 'erledigt' ? 'Wieder auf „neu“ setzen' : 'Als erledigt markieren';
    }
    zeigen();

    var laeuft = false;
    umschalten.addEventListener('click', function () {
      if (laeuft) return;
      var neu = stand === 'erledigt' ? 'neu' : 'erledigt';
      laeuft = true;
      umschalten.disabled = true;
      fehlerBox.textContent = '';
      meldung.textContent = 'Wird gespeichert …';
      /* 1. ändern – genau eine Zeile; 2. neu lesen und vergleichen */
      mitWartezeit(db.from('kontaktanfragen').update({ status: neu }).eq('id', nr).select('id'))
        .then(function (r) {
          if (r.error || !Array.isArray(r.data) || r.data.length !== 1 || r.data[0].id !== nr) return null;
          return mitWartezeit(db.from('kontaktanfragen').select('status').eq('id', nr)).then(function (r2) {
            return !r2.error && Array.isArray(r2.data) && r2.data.length === 1 && r2.data[0].status === neu ? neu : null;
          });
        })
        .catch(function () { return null; })
        .then(function (ok) {
          laeuft = false;
          umschalten.disabled = false;
          if (ok) {
            stand = ok;
            zeigen();
            if (beiAenderung) beiAenderung(ok);
            meldung.textContent = 'Gespeichert: Status ist jetzt „' + ok + '“.' + (ok === 'erledigt' ? ' Erledigte Anfragen löscht die Datenbank nach 30 Tagen.' : '');
          } else {
            meldung.textContent = '';
            fehlerBox.appendChild(el('p', { class: 'fehler-titel', text: TEXT.nichtGespeichert }));
            fehlerBox.focus();
          }
        });
    });

    var fragt = false;
    vorschlagen.addEventListener('click', function () {
      if (fragt) return;
      var ziel = funktionsAdresse();
      fehlerBox.textContent = '';
      if (!ziel || !window.fetch) { meldung.textContent = 'Der Vorschlag funktioniert nur auf der Website.'; return; }
      fragt = true;
      vorschlagen.disabled = true;
      meldung.textContent = 'Vorschlag wird erstellt …';
      var ctrl = new AbortController();
      var uhr = setTimeout(function () { ctrl.abort(); }, VORSCHLAG_WARTEZEIT_MS);
      db.auth.getSession()
        .then(function (s) {
          var zugang = s && s.data && s.data.session && s.data.session.access_token;
          if (!zugang) return { fehler: 'anmeldung' };
          return fetch(ziel, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + zugang },
            credentials: 'omit',
            cache: 'no-store',
            referrerPolicy: 'no-referrer',
            signal: ctrl.signal,
            body: JSON.stringify({ art: 'vorschlag', anfrage_id: nr })
          }).then(function (r) { return r.json().catch(function () { return {}; }); });
        })
        .catch(function () { return {}; })
        .then(function (d) {
          clearTimeout(uhr);
          fragt = false;
          vorschlagen.disabled = false;
          var v = d && typeof d.vorschlag === 'string' ? d.vorschlag.trim() : '';
          if (v) {
            entwurf.value = v;
            entwurfBereich.hidden = false;
            meldung.textContent = 'Vorschlag erstellt. Er steht im Feld „Entwurf zum Bearbeiten“.';
            entwurf.focus();
            return;
          }
          meldung.textContent = '';
          fehlerBox.appendChild(el('p', { class: 'fehler-titel', text: 'Fehler: ' +
            (VORSCHLAG_FEHLER[d && d.fehler] || 'Der Vorschlag konnte nicht erstellt werden. Bitte versuchen Sie es noch einmal.') }));
          fehlerBox.focus();
        });
    });

    return el('li', { class: 'admin-karte' }, [
      el('h4', { class: 'statistik-produkt', text: 'Anfrage vom ' + (zeitText(a.erstellt_am) || '–') }),
      statusText,
      el('dl', { class: 'eckdaten konto-daten' }, [
        el('dt', { text: 'Name' }), el('dd', { text: text(a.name) || '–' }),
        el('dt', { text: 'E-Mail' }), el('dd', { text: text(a.email) || '–' }),
        el('dt', { text: 'Seite' }), el('dd', { text: text(a.seite) || '–' })
      ]),
      el('p', { class: 'admin-anliegen', text: text(a.anliegen) || '–' }),
      fehlerBox,
      el('p', { class: 'statistik-knoepfe' }, [umschalten, vorschlagen]),
      meldung,
      entwurfBereich
    ]);
  }

  function kontaktanfragenBereich() {
    var inhalt = el('div');
    var ladeStatus = el('p', { class: 'wk-status', role: 'status' });
    var neuLaden = el('button', { class: 'knopf hell', type: 'button', text: 'Anfragen neu laden' });
    function laden() {
      ladeStatus.textContent = 'Anfragen werden geladen …';
      mitWartezeit(db.from('kontaktanfragen').select('id,erstellt_am,seite,name,email,anliegen,status')
        .order('status', { ascending: false }).order('erstellt_am', { ascending: false }).limit(100))
        .then(function (r) { return !r.error && Array.isArray(r.data) ? r.data : null; }, function () { return null; })
        .then(function (liste) {
          inhalt.textContent = '';
          if (!liste) { ladeStatus.textContent = 'Die Anfragen konnten nicht geladen werden. Bitte versuchen Sie es später noch einmal.'; return; }
          var gueltig = liste.filter(function (a) { return a && Number.isInteger(a.id) && (a.status === 'neu' || a.status === 'erledigt'); });
          function zaehlerZeigen() {
            var offen = gueltig.filter(function (a) { return a.status === 'neu'; }).length;
            ladeStatus.textContent = gueltig.length ? anzahlText(gueltig.length) + (gueltig.length === 1 ? ' Anfrage' : ' Anfragen') + ', davon ' + anzahlText(offen) + ' neu.' : '';
          }
          zaehlerZeigen();
          inhalt.appendChild(gueltig.length ? el('ul', { class: 'admin-liste' }, gueltig.map(function (a) {
            return anfrageKarte(a, function (neuerStatus) { a.status = neuerStatus; zaehlerZeigen(); });
          }))
            : el('p', { class: 'konto-text', text: 'Keine Kontaktanfragen.' }));
        });
    }
    neuLaden.addEventListener('click', laden);
    return {
      element: el('section', { class: 'konto-abschnitt', 'aria-labelledby': 'admin-titel-kontakt' }, [
        el('h2', { id: 'admin-titel-kontakt', text: 'Kontaktanfragen' }),
        el('p', { class: 'konto-text', text: 'Aus dem Kontaktformular im Chatfenster. Neue zuerst. Erledigte Anfragen löscht die Datenbank 30 Tage nach dem Erledigen.' }),
        el('p', { class: 'statistik-knoepfe' }, [neuLaden]),
        ladeStatus,
        inhalt
      ]),
      laden: laden
    };
  }

  /* ---------- Reiter: Produkte · Kundenkonten · Statistik · Chatbot ---------- */
  function reiterAufbauen(tafeln) {
    var liste = el('div', { class: 'admin-reiter', role: 'tablist', 'aria-label': 'Bereiche der Verwaltung' });
    var knoepfe = tafeln.map(function (t, i) {
      var k = el('button', { class: 'admin-reiter-knopf', type: 'button', role: 'tab', id: 'reiter-' + t.id,
        'aria-controls': 'tafel-' + t.id, 'aria-selected': i === 0 ? 'true' : 'false', tabindex: i === 0 ? '0' : '-1', text: t.titel });
      t.tafel = el('div', { class: 'admin-tafel', role: 'tabpanel', id: 'tafel-' + t.id, 'aria-labelledby': k.id, tabindex: '0' }, [t.inhalt]);
      if (i !== 0) t.tafel.hidden = true;
      liste.appendChild(k);
      return k;
    });

    function waehlen(i, fokus) {
      tafeln.forEach(function (t, j) {
        var an = i === j;
        knoepfe[j].setAttribute('aria-selected', an ? 'true' : 'false');
        knoepfe[j].tabIndex = an ? 0 : -1;
        t.tafel.hidden = !an;
      });
      if (fokus) knoepfe[i].focus();
      if (tafeln[i].beimOeffnen) { tafeln[i].beimOeffnen(); tafeln[i].beimOeffnen = null; }   /* nur beim ersten Öffnen */
    }

    knoepfe.forEach(function (k, i) {
      k.addEventListener('click', function () { waehlen(i, false); });
      k.addEventListener('keydown', function (e) {
        var n = knoepfe.length, ziel = null;
        if (e.key === 'ArrowRight') ziel = (i + 1) % n;
        else if (e.key === 'ArrowLeft') ziel = (i - 1 + n) % n;
        else if (e.key === 'Home') ziel = 0;
        else if (e.key === 'End') ziel = n - 1;
        if (ziel === null) return;
        e.preventDefault();
        waehlen(ziel, true);
      });
    });

    var wurzel = el('div', { class: 'admin-reiter-bereich' }, [liste]);
    tafeln.forEach(function (t) { wurzel.appendChild(t.tafel); });
    return wurzel;
  }

  /* Admin-Merker für js/statistik.js: Dieser Browser sendet keine Statistik (gelöscht beim Abmelden) */
  function adminMerker(an) {
    try {
      if (an) window.localStorage.setItem('studio-leerzeile-admin', 'ja');
      else window.localStorage.removeItem('studio-leerzeile-admin');
    } catch (e) { /* Speicher gesperrt */ }
  }

  /* ---------- Start: erst Rolle prüfen, dann laden ---------- */
  if (!db) { keinZugriff(); return; }
  status.textContent = 'Zugriff wird geprüft …';

  db.auth.getUser()
    .then(function (antwort) {
      var nutzer = antwort && !antwort.error && antwort.data && antwort.data.user;
      if (!nutzer) return null;
      return mitWartezeit(db.from('profiles').select('role').eq('id', nutzer.id)).then(function (r) {
        return !r.error && Array.isArray(r.data) && r.data.length === 1 && r.data[0].role === 'admin';
      });
    })
    .then(function (istAdmin) {
      if (!istAdmin) { adminMerker(false); keinZugriff(); return; }
      adminMerker(true);   /* Rolle bestätigt: dieser Browser sendet ab jetzt keine Statistik */
      status.textContent = 'Daten werden geladen …';
      return Promise.all([
        mitWartezeit(db.from('products').select('id,category_id,name,price_cents,active').order('category_id').order('id')),
        mitWartezeit(db.from('profiles').select('first_name,last_name,city,role').order('last_name').order('first_name'))
      ]).then(function (r) {
        var produkte = r[0], kunden = r[1];
        if (produkte.error || kunden.error || !Array.isArray(produkte.data) || !Array.isArray(kunden.data)) {
          status.textContent = TEXT.keineVerbindung;
          return;
        }
        var gueltig = produkte.data.filter(function (p) {
          return p && typeof p.id === 'string' && typeof p.name === 'string' &&
            Number.isInteger(p.price_cents) && p.price_cents >= 0 && typeof p.active === 'boolean';
        });
        var statistik = statistikBereich();
        var chatbot = chatbotBereich();
        bereich.textContent = '';
        bereich.appendChild(reiterAufbauen([
          { id: 'produkte', titel: 'Produkte', inhalt: produkteZeigen(gueltig) },
          { id: 'kunden', titel: 'Kundenkonten', inhalt: kundenZeigen(kunden.data) },
          { id: 'statistik', titel: 'Statistik', inhalt: statistik.element, beimOeffnen: statistik.laden },
          { id: 'chatbot', titel: 'Chatbot', inhalt: chatbot.element, beimOeffnen: chatbot.laden }
        ]));
        status.textContent = '';
      });
    })
    .catch(function () { keinZugriff(); });
})();
