/* studio.leerzeile – Anmelden, Registrieren und Mein Konto (Supabase Auth)
   Seiten: anmelden.html, registrieren.html, konto.html (<body data-seite="anmelden|registrieren|konto">)
   Braucht vorher: js/lib/supabase.js, js/supabase_config.js, js/datenbank.js (studioDatenbank.verbindung()).

   Regeln:
   - Das Passwort steht nur im Eingabefeld und wird einmal an Supabase übergeben: nie gespeichert,
     nie angezeigt, nie in die Konsole geschrieben. Das Feld wird nach dem Absenden und beim Verlassen geleert.
   - Felder ohne name-Attribut; das Formular wird nie abgeschickt (preventDefault, CSP form-action 'none').
   - Anmelden: eine einzige Fehlermeldung für falsche E-Mail ODER falsches Passwort.
   - Registrieren: "Confirm email" ist in Supabase aus (Projektvorgabe wegen Mail-Limit) → nach Erfolg direkt angemeldet.
     Ist die Adresse vergeben, nur eine neutrale Meldung. (Bekannte Einschränkung: Ohne Bestätigungs-Mail
     ist trotzdem erkennbar, ob eine Adresse existiert.)
   - Texte aus der Datenbank (Name, E-Mail) nur mit textContent. */
(function () {
  'use strict';

  var seite = document.body.getAttribute('data-seite');
  var titel = document.getElementById('seiten-titel');
  var bereich = document.getElementById('konto-inhalt');
  var status = document.getElementById('konto-status');
  if (!bereich || !status) return;

  var db = window.studioDatenbank ? window.studioDatenbank.verbindung() : null;

  var TEXT = {
    keineVerbindung: 'Die Verbindung zum Kundenkonto ist gerade nicht möglich. Bitte versuchen Sie es später noch einmal.',
    zuViele: 'Zu viele Versuche. Bitte warten Sie einige Minuten und versuchen Sie es dann noch einmal.',
    anmeldenFalsch: 'E-Mail-Adresse oder Passwort stimmen nicht. Bitte prüfen Sie Ihre Eingaben.',
    registrierenNicht: 'Die Registrierung war nicht möglich. Bitte prüfen Sie Ihre Angaben oder melden Sie sich an.',
    allgemein: 'Das hat leider nicht geklappt. Bitte versuchen Sie es noch einmal.'
  };

  /* Admin-Merker (gesetzt von js/admin.js) löschen: beim Abmelden und bei jeder neuen Anmeldung –
     sonst würde ein später angemeldetes Kundenkonto in diesem Browser keine Statistik senden */
  function adminMerkerLoeschen() {
    try { window.localStorage.removeItem('studio-leerzeile-admin'); } catch (e) { /* Speicher gesperrt */ }
  }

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

  function sprache(wurzel) { if (window.studioSprache) window.studioSprache.anwenden(wurzel); }
  function menueAktualisieren() { if (window.studioKontoMenue) window.studioKontoMenue(); }
  function emailGueltig(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) && v.length <= 254; }

  /* Supabase-Fehler → deutscher Satz. art: anmelden | registrieren | email */
  function fehlerSatz(fehler, art) {
    var code = (fehler && fehler.code) || '';
    var http = fehler && fehler.status;
    var name = (fehler && fehler.name) || '';
    if (name === 'AuthRetryableFetchError' || http === 0 || (!code && !http)) return TEXT.keineVerbindung;
    if (http === 429 || /rate_limit/.test(code)) return TEXT.zuViele;
    if (art === 'anmelden') return TEXT.anmeldenFalsch;   /* nie verraten, ob die Adresse existiert */
    if (art === 'registrieren') {
      if (code === 'weak_password') return 'Das Passwort ist zu schwach. Bitte wählen Sie ein längeres Passwort mit mindestens 8 Zeichen.';
      if (code === 'email_address_invalid') return 'Bitte prüfen Sie Ihre E-Mail-Adresse.';
      if (code === 'signup_disabled') return 'Registrieren ist im Moment nicht möglich.';
      return TEXT.registrierenNicht;   /* auch bei bereits vergebener Adresse */
    }
    if (art === 'email') {
      if (code === 'same_email') return 'Das ist bereits Ihre E-Mail-Adresse.';
      if (code === 'email_address_invalid') return 'Bitte prüfen Sie die neue E-Mail-Adresse.';
      return 'Die E-Mail-Adresse konnte nicht geändert werden. Bitte prüfen Sie die Adresse oder versuchen Sie es später noch einmal.';
    }
    return TEXT.allgemein;
  }

  /* ---------- Formular mit Feldern, Fehlerliste und Schaltfläche ----------
     felder: [{ id, label, typ, autocomplete, hilfe, pruefen(v) → Fehlertext oder '' }] */
  function formular(felder, knopfText, beimAbsenden) {
    var fehlerBox = el('div', { class: 'fehler-box', role: 'alert', tabindex: '-1' });
    var knopf = el('button', { class: 'knopf', type: 'submit', text: knopfText });
    var form = el('form', { class: 'konto-form', novalidate: '' });

    var teile = felder.map(function (f) {
      var fehlerId = f.id + '-fehler';
      var beschreibung = (f.hilfe ? f.id + '-hilfe ' : '') + fehlerId;
      var eingabe = el('input', {
        id: f.id, type: f.typ || 'text', autocomplete: f.autocomplete || 'off',
        'aria-describedby': beschreibung, spellcheck: 'false', autocapitalize: f.typ === 'email' || f.typ === 'password' ? 'off' : 'words'
      });
      if (f.typ === 'email') eingabe.setAttribute('inputmode', 'email');
      if (f.max) eingabe.setAttribute('maxlength', String(f.max));
      if (f.inputmode) eingabe.setAttribute('inputmode', f.inputmode);
      var fehlerText = el('p', { class: 'feld-fehler', id: fehlerId, hidden: '' });
      var box = el('div', { class: 'kasse-feld' }, [
        el('label', { for: f.id, text: f.label }),
        f.hilfe ? el('p', { class: 'feld-hilfe', id: f.id + '-hilfe', text: f.hilfe }) : null,
        eingabe, fehlerText
      ]);
      form.appendChild(box);
      return { def: f, eingabe: eingabe, fehlerText: fehlerText, box: box };
    });

    form.insertBefore(fehlerBox, form.firstChild);
    form.appendChild(el('p', { class: 'kasse-aktion' }, [knopf]));

    function fehlerZeigen(satz, liste) {
      fehlerBox.textContent = '';
      if (!satz && !(liste && liste.length)) return;
      if (satz) fehlerBox.appendChild(el('p', { class: 'fehler-titel', text: satz }));
      if (liste && liste.length) {
        var ul = el('ul');
        liste.forEach(function (x) {
          var link = el('a', { href: '#' + x.def.id, text: x.def.label + ': ' + x.meldung });
          link.addEventListener('click', function (e) { e.preventDefault(); x.eingabe.focus(); });
          ul.appendChild(el('li', null, [link]));
        });
        fehlerBox.appendChild(ul);
      }
      fehlerBox.focus();
    }

    function pruefen() {
      var falsch = [];
      teile.forEach(function (x) {
        var wert = x.def.typ === 'password' ? x.eingabe.value : x.eingabe.value.trim();
        var meldung = x.def.pruefen ? x.def.pruefen(wert) : '';
        x.eingabe.setAttribute('aria-invalid', meldung ? 'true' : 'false');
        x.box.classList.toggle('ungueltig', !!meldung);
        x.fehlerText.hidden = !meldung;
        x.fehlerText.textContent = meldung ? 'Fehler: ' + meldung : '';
        if (meldung) { x.meldung = meldung; falsch.push(x); }
      });
      if (falsch.length) fehlerZeigen('Bitte prüfen Sie diese Angaben:', falsch);
      return falsch.length === 0;
    }

    function passwoerterLeeren() {
      teile.forEach(function (x) { if (x.def.typ === 'password') x.eingabe.value = ''; });
    }

    function werte() {
      var w = {};
      teile.forEach(function (x) { w[x.def.id] = x.def.typ === 'password' ? x.eingabe.value : x.eingabe.value.trim(); });
      return w;
    }

    var laeuft = false;
    form.addEventListener('submit', function (e) {
      e.preventDefault();   /* nie abschicken: nichts in die URL, kein Seitenwechsel */
      if (laeuft) return;
      fehlerZeigen('');
      if (!pruefen()) { passwoerterLeeren(); return; }
      var w = werte();
      passwoerterLeeren();   /* Passwort sofort aus dem Feld nehmen; es lebt nur noch in w bis zum Aufruf */
      laeuft = true;
      knopf.disabled = true;
      form.setAttribute('aria-busy', 'true');
      Promise.resolve(beimAbsenden(w)).catch(function (f) { return fehlerSatz(f); }).then(function (fehlerSatzText) {
        w = null;
        laeuft = false;
        knopf.disabled = false;
        form.removeAttribute('aria-busy');
        if (fehlerSatzText) fehlerZeigen(fehlerSatzText);
      });
    });

    window.addEventListener('pagehide', passwoerterLeeren);
    return { form: form, teile: teile };
  }

  /* Pflichtfeld-Prüfungen */
  function pflicht(meldung) { return function (v) { return v ? '' : meldung; }; }
  var PRUEF_EMAIL = function (v) {
    if (!v) return 'Bitte geben Sie Ihre E-Mail-Adresse ein.';
    return emailGueltig(v) ? '' : 'Bitte geben Sie eine gültige E-Mail-Adresse ein. Beispiel: name@example.com';
  };

  function hinweisMitLink(satz, linkText, ziel) {
    bereich.textContent = '';
    bereich.appendChild(el('p', { class: 'konto-text', text: satz }));
    bereich.appendChild(el('p', { class: 'ende' }, [el('a', { class: 'knopf', href: ziel, text: linkText })]));
  }

  function passwortHinweis() {
    return el('p', { class: 'demo-box konto-hinweis',
      text: 'Übungs-Shop: Bitte verwenden Sie ein Passwort, das Sie sonst nirgends nutzen.',
      'data-einfach': 'Das ist ein Übungs-Shop. Bitte nehmen Sie ein neues Passwort. Nehmen Sie kein Passwort, das Sie schon woanders benutzen.' });
  }

  /* ---------- Anmelden ---------- */
  function anmeldenSeite() {
    var f = formular([
      { id: 'anmelden-email', label: 'E-Mail-Adresse', typ: 'email', autocomplete: 'email', max: 254, pruefen: PRUEF_EMAIL },
      { id: 'anmelden-passwort', label: 'Passwort', typ: 'password', autocomplete: 'current-password',
        pruefen: pflicht('Bitte geben Sie Ihr Passwort ein.') }
    ], 'Anmelden', function (w) {
      return db.auth.signInWithPassword({ email: w['anmelden-email'], password: w['anmelden-passwort'] }).then(function (antwort) {
        if (antwort.error || !antwort.data || !antwort.data.session) return fehlerSatz(antwort.error || { status: 400 }, 'anmelden');
        adminMerkerLoeschen();
        window.location.href = 'konto.html';
        return '';
      });
    });
    bereich.textContent = '';
    bereich.appendChild(passwortHinweis());
    bereich.appendChild(f.form);
    bereich.appendChild(el('p', { class: 'konto-wechsel' }, [
      'Noch kein Kundenkonto? ', el('a', { class: 'textlink', href: 'registrieren.html', text: 'Jetzt registrieren' })
    ]));
  }

  /* ---------- Registrieren ---------- */
  function registrierenSeite() {
    var f = formular([
      { id: 'reg-vorname', label: 'Vorname', autocomplete: 'given-name', max: 100, pruefen: pflicht('Bitte geben Sie Ihren Vornamen ein.') },
      { id: 'reg-nachname', label: 'Nachname', autocomplete: 'family-name', max: 100, pruefen: pflicht('Bitte geben Sie Ihren Nachnamen ein.') },
      { id: 'reg-email', label: 'E-Mail-Adresse', typ: 'email', autocomplete: 'email', max: 254, pruefen: PRUEF_EMAIL },
      { id: 'reg-passwort', label: 'Passwort', typ: 'password', autocomplete: 'new-password', hilfe: 'Mindestens 8 Zeichen.',
        pruefen: function (v) {
          if (!v) return 'Bitte wählen Sie ein Passwort.';
          return v.length >= 8 ? '' : 'Das Passwort braucht mindestens 8 Zeichen.';
        } }
    ], 'Kundenkonto anlegen', function (w) {
      return db.auth.signUp({
        email: w['reg-email'],
        password: w['reg-passwort'],
        options: { data: { first_name: w['reg-vorname'], last_name: w['reg-nachname'] } }   /* → Trigger legt das Profil an */
      }).then(function (antwort) {
        if (antwort.error) return fehlerSatz(antwort.error, 'registrieren');
        if (antwort.data && antwort.data.session) { adminMerkerLoeschen(); window.location.href = 'konto.html'; return ''; }
        return TEXT.registrierenNicht;   /* keine Anmeldung erhalten – neutral bleiben */
      });
    });
    bereich.textContent = '';
    bereich.appendChild(passwortHinweis());
    bereich.appendChild(el('p', { class: 'konto-text', text: 'Bitte verwenden Sie nur erfundene Namen.',
      'data-einfach': 'Bitte schreiben Sie keinen echten Namen. Denken Sie sich einen Namen aus.' }));
    /* Information bei der Erhebung (Art. 13 DSGVO): Link zum Abschnitt „Kundenkonto“ der Datenschutzerklärung.
       Der Satz steht in einem eigenen span, damit app.js ihn in Einfache Sprache tauschen kann (Link bleibt). */
    bereich.appendChild(el('p', { class: 'konto-text konto-datenschutz' }, [
      el('span', { text: 'Wie wir Ihre Daten verarbeiten, lesen Sie in der ',
        'data-einfach': 'Was wir mit Ihren Daten machen, steht in der ' }),
      el('a', { class: 'textlink', href: 'datenschutz.html#konto', text: 'Datenschutzerklärung' }),
      '.'
    ]));
    bereich.appendChild(f.form);
    bereich.appendChild(el('p', { class: 'konto-wechsel' }, [
      'Sie haben schon ein Kundenkonto? ', el('a', { class: 'textlink', href: 'anmelden.html', text: 'Zur Anmeldung' })
    ]));
  }

  /* ---------- Mein Konto ---------- */
  function kontoSeite(sitzung) {
    var nutzer = sitzung.user;
    var nameFeld = el('dd', { text: '…' });
    var emailFeld = el('dd', { text: nutzer.email || '–' });
    var wartetFeld = el('p', { class: 'konto-text', hidden: '' });

    function wartetZeigen(u) {
      if (u && u.new_email) {
        wartetFeld.hidden = false;
        wartetFeld.textContent = 'Die neue Adresse ' + u.new_email + ' wartet auf Ihre Bestätigung per E-Mail. Bis dahin gilt die bisherige Adresse.';
      } else {
        wartetFeld.hidden = true;
        wartetFeld.textContent = '';
      }
    }

    var aendern = formular([
      { id: 'konto-email-neu', label: 'Neue E-Mail-Adresse', typ: 'email', autocomplete: 'email', max: 254, pruefen: PRUEF_EMAIL }
    ], 'E-Mail-Adresse ändern', function (w) {
      var optionen = /^https?:$/.test(window.location.protocol)
        ? { emailRedirectTo: window.location.origin + window.location.pathname } : undefined;
      return db.auth.updateUser({ email: w['konto-email-neu'] }, optionen).then(function (antwort) {
        if (antwort.error) return fehlerSatz(antwort.error, 'email');
        var u = antwort.data && antwort.data.user;
        aendern.teile[0].eingabe.value = '';
        if (u && u.email === w['konto-email-neu']) {
          emailFeld.textContent = u.email;
          status.textContent = 'Ihre E-Mail-Adresse wurde geändert.';
        } else {
          status.textContent = 'Bitte bestätigen Sie die Änderung über den Link in der E-Mail, die Sie gleich erhalten. Bis dahin gilt Ihre bisherige Adresse.';
        }
        wartetZeigen(u);
        return '';
      });
    });

    /* ---------- Liefer- und Rechnungsadresse (profiles: street, postal_code, city) ----------
       Nur in der Datenbank, nie im Browser-Speicher. Alle drei Felder oder keines (leer = Adresse löschen).
       autocomplete="off": der Browser soll keine echte Adresse einsetzen (Übungs-Shop). */
    var adresseStand = null;   /* letzter bestätigter Stand aus der Datenbank */
    var adresse;
    function adresseWerte() {
      return adresse.teile.map(function (x) { return x.eingabe.value.trim(); });
    }
    function adresseLeer() { return adresseWerte().every(function (v) { return !v; }); }
    function textFeldPruefen(was) {
      return function (v) {
        if (adresseLeer()) return '';
        if (!v) return 'Bitte geben Sie ' + was + ' ein.';
        if (v.length < 2) return 'Bitte geben Sie mindestens 2 Zeichen ein.';
        return v.length > 100 ? 'Bitte geben Sie höchstens 100 Zeichen ein.' : '';
      };
    }
    var adresseStatus = el('p', { class: 'wk-status', role: 'status' });

    adresse = formular([
      { id: 'konto-strasse', label: 'Straße und Hausnummer', max: 100, pruefen: textFeldPruefen('die Straße und Hausnummer') },
      { id: 'konto-plz', label: 'Postleitzahl', max: 5, inputmode: 'numeric',
        pruefen: function (v) {
          if (adresseLeer()) return '';
          if (!v) return 'Bitte geben Sie die Postleitzahl ein.';
          return /^[0-9]{5}$/.test(v) ? '' : 'Die Postleitzahl hat genau 5 Ziffern, zum Beispiel 12345.';
        } },
      { id: 'konto-ort', label: 'Ort', max: 100, pruefen: textFeldPruefen('den Ort') }
    ], 'Adresse speichern', function (w) {
      adresseStatus.textContent = '';
      var leer = !w['konto-strasse'] && !w['konto-plz'] && !w['konto-ort'];
      var neu = leer ? { street: null, postal_code: null, city: null }
        : { street: w['konto-strasse'], postal_code: w['konto-plz'], city: w['konto-ort'] };
      function gleich(a, b) { return a && b && a.street === b.street && a.postal_code === b.postal_code && a.city === b.city; }
      if (gleich(neu, adresseStand)) { adresseStatus.textContent = 'Keine Änderung – es wurde nichts gespeichert.'; return ''; }
      var nichtGespeichert = 'Die Adresse wurde nicht gespeichert. Bitte versuchen Sie es noch einmal.';

      /* 1. ändern – es muss genau eine Zeile (die eigene) zurückkommen; 2. neu lesen und vergleichen */
      return db.from('profiles').update(neu).eq('id', nutzer.id).select('id').then(function (r) {
        if (r.error || !Array.isArray(r.data) || r.data.length !== 1 || r.data[0].id !== nutzer.id) return nichtGespeichert;
        return db.from('profiles').select('street,postal_code,city').eq('id', nutzer.id).then(function (r2) {
          var z = !r2.error && Array.isArray(r2.data) && r2.data.length === 1 ? r2.data[0] : null;
          var stand = z ? { street: z.street || null, postal_code: z.postal_code || null, city: z.city || null } : null;
          if (!gleich(stand, neu)) return nichtGespeichert;
          adresseStand = stand;
          adresseStatus.textContent = leer ? 'Ihre Adresse wurde gelöscht.' : 'Ihre Adresse wurde gespeichert.';
          return '';
        });
      });
    });
    var adresseKnopf = adresse.form.querySelector('button[type="submit"]');
    adresseKnopf.disabled = true;   /* erst nach dem Laden der gespeicherten Adresse */
    adresse.form.insertBefore(el('p', { class: 'demo-box konto-hinweis',
      text: 'Übungs-Shop: Bitte tragen Sie nur eine erfundene Adresse ein.',
      'data-einfach': 'Das ist ein Übungs-Shop. Bitte schreiben Sie keine echte Adresse. Denken Sie sich eine Adresse aus.' }),
      adresse.form.children[1]);
    adresse.form.appendChild(adresseStatus);

    function adresseFuellen(d) {
      adresseStand = { street: (d && d.street) || null, postal_code: (d && d.postal_code) || null, city: (d && d.city) || null };
      adresse.teile[0].eingabe.value = adresseStand.street || '';
      adresse.teile[1].eingabe.value = adresseStand.postal_code || '';
      adresse.teile[2].eingabe.value = adresseStand.city || '';
      adresseKnopf.disabled = false;
    }

    var abmelden = el('button', { class: 'knopf hell', type: 'button', text: 'Abmelden' });
    abmelden.addEventListener('click', function () {
      abmelden.disabled = true;
      adminMerkerLoeschen();
      db.auth.signOut({ scope: 'local' }).then(function () {
        menueAktualisieren();
        nichtAngemeldet('Sie sind abgemeldet.');
        if (titel) titel.focus();
      });
    });

    bereich.textContent = '';
    bereich.appendChild(el('section', { class: 'konto-abschnitt', 'aria-labelledby': 'konto-titel-daten' }, [
      el('h2', { id: 'konto-titel-daten', text: 'Ihre Angaben' }),
      el('dl', { class: 'eckdaten konto-daten' }, [el('dt', { text: 'Name' }), nameFeld, el('dt', { text: 'E-Mail' }), emailFeld]),
      wartetFeld
    ]));
    bereich.appendChild(el('section', { class: 'konto-abschnitt', 'aria-labelledby': 'konto-titel-adresse' }, [
      el('h2', { id: 'konto-titel-adresse', text: 'Liefer- und Rechnungsadresse' }),
      adresse.form
    ]));
    bereich.appendChild(el('section', { class: 'konto-abschnitt', 'aria-labelledby': 'konto-titel-email' }, [
      el('h2', { id: 'konto-titel-email', text: 'E-Mail-Adresse ändern' }),
      aendern.form
    ]));
    bereich.appendChild(el('section', { class: 'konto-abschnitt', 'aria-labelledby': 'konto-titel-abmelden' }, [
      el('h2', { id: 'konto-titel-abmelden', text: 'Abmelden' }),
      el('p', { class: 'konto-text', text: 'Beim Abmelden löschen wir Ihre Anmeldung aus diesem Browser.',
        'data-einfach': 'Wenn Sie sich abmelden, vergisst dieser Browser Ihre Anmeldung.' }),
      el('p', { class: 'kasse-aktion' }, [abmelden])
    ]));
    sprache(bereich);

    /* aktueller Stand vom Server (prüft die Anmeldung) und Name aus dem eigenen Profil */
    db.auth.getUser().then(function (antwort) {
      if (antwort.error || !antwort.data || !antwort.data.user) {
        nichtAngemeldet('Ihre Anmeldung ist abgelaufen. Bitte melden Sie sich erneut an.');
        return;
      }
      var u = antwort.data.user;
      emailFeld.textContent = u.email || '–';
      wartetZeigen(u);
      return db.from('profiles').select('first_name,last_name,street,postal_code,city').eq('id', u.id).maybeSingle().then(function (p) {
        var d = p && !p.error && p.data;
        var name = d ? [d.first_name, d.last_name].filter(function (x) { return typeof x === 'string' && x.trim(); }).join(' ') : '';
        nameFeld.textContent = name || '–';
        if (d) adresseFuellen(d);
        else adresseStatus.textContent = 'Ihre Adresse konnte gerade nicht geladen werden. Bitte laden Sie die Seite später neu.';
      });
    }).catch(function () {
      nameFeld.textContent = '–';
      status.textContent = TEXT.keineVerbindung;
    });
  }

  function nichtAngemeldet(satz) {
    menueAktualisieren();
    hinweisMitLink(satz || 'Sie sind nicht angemeldet.', 'Anmelden', 'anmelden.html');
  }

  /* ---------- Start ---------- */
  if (!db) {
    status.textContent = TEXT.keineVerbindung;
    return;
  }

  db.auth.getSession().then(function (antwort) {
    var sitzung = antwort && antwort.data && antwort.data.session;
    menueAktualisieren();
    if (seite === 'konto') {
      if (sitzung) kontoSeite(sitzung);
      else nichtAngemeldet();
    } else if (sitzung) {
      hinweisMitLink('Sie sind bereits angemeldet.', 'Zu Mein Konto', 'konto.html');
    } else if (seite === 'anmelden') {
      anmeldenSeite();
    } else if (seite === 'registrieren') {
      registrierenSeite();
    }
    sprache(bereich);
  }).catch(function () {
    status.textContent = TEXT.keineVerbindung;
  });
})();
