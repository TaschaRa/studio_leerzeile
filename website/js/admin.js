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
   - Texte aus der Datenbank nur mit textContent; kein innerHTML, keine Konsole. */
(function () {
  'use strict';

  var bereich = document.getElementById('admin-inhalt');
  var status = document.getElementById('admin-status');
  if (!bereich || !status) return;

  var db = window.studioDatenbank ? window.studioDatenbank.verbindung() : null;
  var WARTEZEIT_MS = 10000;
  var PREIS_MAX_CENT = 99999;   /* 999,99 € */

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
      if (!istAdmin) { keinZugriff(); return; }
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
        bereich.textContent = '';
        bereich.appendChild(produkteZeigen(gueltig));
        bereich.appendChild(kundenZeigen(kunden.data));
        status.textContent = '';
      });
    })
    .catch(function () { keinZugriff(); });
})();
