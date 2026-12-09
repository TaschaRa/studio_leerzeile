/* studio.leerzeile – Chatfenster des Produkt- und Geschenkberaters (KI-Assistent)
   Braucht vorher: js/supabase_config.js (Adresse der Edge Function). Gestaltung: css/chatbot.css.
   Auf allen Kundenseiten und Produktseiten, NICHT auf admin.html; letztes Skript im Fuß (nach shop.js).

   Regeln (CLAUDE.md, Abschnitt „Chatbot“):
   - Senden nur per fetch an <Supabase-Adresse>/functions/v1/chat, nur Content-Type: application/json,
     ohne Anmeldedaten, 25 s Wartezeit. Nur über https:// oder http://localhost / 127.0.0.1 (file:/// sendet nicht).
   - Verlauf nur im Arbeitsspeicher (höchstens die letzten 10 Nachrichten gehen mit), gespraech_id =
     zufällige UUID beim ersten Öffnen. NICHTS in localStorage, sessionStorage oder Cookies.
     Neuladen beginnt ein neues Gespräch.
   - Persönliche Daten (E-Mail, Telefonnummer, IBAN – gleiche Muster wie die Funktion): Die Frage wird
     nicht gesendet und bleibt im Feld; freundlicher Hinweis.
   - Antworten nur als Text (textContent), nie innerHTML. Einzige Ausnahme: Kommt einer der 12 festen
     Produktpfade aus PFADE wörtlich vor, wird genau diese Stelle ein Link. Den href baut dieses Skript
     aus der Liste und data-basis – die Antwort liefert ihn nie.
   - Das Fenster duzt (Vorgabe des Aufgabenblatts) und hat keine Einfache Sprache (wie der Statistik-Banner):
     Hinweis und Begrüßung sind wörtlich vorgegeben, die Antworten kommen vom Modell.
   - Am Desktop rückt der Knopf über den Statistik-Banner, solange er unten steht. */
(function () {
  'use strict';

  if (document.body.getAttribute('data-seite') === 'admin') return;   /* kein Chat auf der Admin-Seite */

  var zugang = window.STUDIO_SUPABASE || {};
  var BASIS = document.body.getAttribute('data-basis') || '';
  var WARTEZEIT_MS = 25000;
  var MAX_FRAGE = 500;
  var ZAEHLER_ANSAGE_AB = 450;
  var MAX_NACHRICHTEN = 10;
  var MAX_FRAGEN = 50;

  /* die 12 Produktseiten – nur diese Pfade werden in Antworten zu Links */
  var PFADE = [
    'produkte/fuellfederhalter_signature.html', 'produkte/kugelschreiber_pure.html',
    'produkte/rollerball_flow.html', 'produkte/stifte_etui_essence.html',
    'produkte/notizbuch_a5_gedankenraum.html', 'produkte/journal_daily_moments.html',
    'produkte/wochenplaner_clear_week.html', 'produkte/schreibtischblock_focus.html',
    'produkte/dokumentenmappe_classy.html', 'produkte/ringordner_structure.html',
    'produkte/schreibset_first_words.html', 'produkte/geschenkbox_new_beginnings.html'
  ];

  /* gleiche Muster wie supabase/functions/chat/index.ts */
  var MUSTER = [
    /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/,          /* E-Mail */
    /\b[A-Za-z]{2}[0-9]{2}(?: ?[A-Za-z0-9]){11,30}\b/,          /* IBAN */
    /\+?[0-9](?:[ \/-]?[0-9]){6,}/                               /* Telefon: ab 7 Ziffern */
  ];

  var TEXT = {
    knopfAuf: 'Produktberater öffnen',
    knopfZu: 'Produktberater schließen',
    titel: 'studio.leerzeile',
    untertitel: 'Dein persönlicher Produktberater · KI-Assistent',
    hinweisVor: 'Du chattest mit einer KI. Antworten können Fehler enthalten. Bitte gib keine persönlichen Daten ein. Gesprächstexte werden maskiert und 30 Tage gespeichert. Mehr in der ',
    hinweisLink: 'Datenschutzerklärung',
    begruessung: 'Schön, dass du da bist! Ich helfe dir, das passende Schreibgerät, ein schönes Notizbuch oder ein besonderes Geschenk zu finden. Wobei darf ich dich unterstützen?',
    themen: ['Geschenk finden', 'Schreibgerät auswählen', 'Fragen zu Versand & Shop'],
    label: 'Deine Frage',
    senden: 'Senden',
    fuss: 'Demo-Shop · Keine echten Bestellungen',
    schreibt: 'Der Produktberater schreibt …',
    personendaten: 'Bitte schick keine E-Mail-Adressen, Telefonnummern oder Kontodaten. Formuliere deine Frage bitte ohne persönliche Daten.',
    stundengrenze: 'Gerade kommen sehr viele Fragen an. Bitte versuch es in einer Stunde noch einmal. Viele Antworten findest du auch unter „Fragen und Antworten“.',
    fehler: 'Das hat gerade nicht geklappt. Bitte versuch es gleich noch einmal oder schreib an kontakt@studio-leerzeile.example.',
    zuLang: 'Deine Frage ist zu lang. Bitte fasse sie in höchstens 500 Zeichen.',
    nurWebsite: 'Der Chat funktioniert nur auf der Website.',
    genug: 'Dieses Gespräch ist lang geworden. Lade die Seite neu, um ein neues Gespräch zu beginnen.'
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

  function svg(tag, attribute, kinder) {
    var e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attribute || {}).forEach(function (k) { e.setAttribute(k, attribute[k]); });
    (kinder || []).forEach(function (k) { e.appendChild(k); });
    return e;
  }

  function hatPersonendaten(text) {
    return MUSTER.some(function (m) { return m.test(text); });
  }

  function adresseErlaubt() {
    var l = window.location;
    if (l.protocol === 'https:') return true;
    return l.protocol === 'http:' && (l.hostname === 'localhost' || l.hostname === '127.0.0.1');
  }

  function zielAdresse() {
    return /^https:\/\/[a-z0-9]{10,40}\.supabase\.co$/.test(zugang.url || '') ? zugang.url + '/functions/v1/chat' : null;
  }

  /* zufällige UUID (v4) – nur im Arbeitsspeicher */
  function zufallsId() {
    var c = window.crypto;
    if (c && typeof c.randomUUID === 'function') return c.randomUUID();
    if (!c || typeof c.getRandomValues !== 'function') return null;
    var b = c.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    var h = Array.prototype.map.call(b, function (x) { return (x + 0x100).toString(16).slice(1); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  /* Pfad ab /website/ wie bei der Statistik; sonst null */
  function seitenPfad() {
    var pfad = window.location.pathname;
    var ab = pfad.indexOf('/website/');
    if (ab < 0) return null;
    pfad = pfad.slice(ab);
    return pfad.length <= 200 && /^\/website\/([a-z0-9_-]+\/)*([a-z0-9_-]+\.html)?$/.test(pfad) ? pfad : null;
  }

  function geraet() {
    return window.matchMedia && window.matchMedia('(max-width: 900px)').matches ? 'handy' : 'desktop';
  }

  /* Antwort als Text; nur die festen Produktpfade werden zu Links (href aus Liste + data-basis) */
  function antwortInhalt(text) {
    var teile = [];
    var rest = text;
    while (rest) {
      var bester = -1, pfad = null;
      PFADE.forEach(function (p) {
        var i = rest.indexOf(p);
        if (i >= 0 && (bester < 0 || i < bester)) { bester = i; pfad = p; }
      });
      if (bester < 0) { teile.push(document.createTextNode(rest)); break; }
      if (bester > 0) teile.push(document.createTextNode(rest.slice(0, bester)));
      teile.push(el('a', { class: 'textlink', href: BASIS + pfad, text: pfad }));
      rest = rest.slice(bester + pfad.length);
    }
    return teile;
  }

  /* ---------- Aufbau ---------- */
  var feder = svg('svg', { class: 'chat-feder', viewBox: '0 0 32 32', width: '28', height: '28', 'aria-hidden': 'true', focusable: 'false' }, [
    /* Füllfederhalter-Feder: Spitze unten links, Schaft oben rechts */
    svg('path', { d: 'M21.5 3.5 L28.5 10.5 L17 22 L8 24 L10 15 Z', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linejoin': 'round' }),
    svg('path', { d: 'M8 24 L4 28', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' }),
    svg('path', { d: 'M9.2 22.8 L15.2 16.8', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round' }),
    svg('circle', { cx: '16.4', cy: '15.6', r: '1.9', fill: 'currentColor' })
  ]);

  var knopf = el('button', { class: 'chat-knopf', type: 'button', 'aria-label': TEXT.knopfAuf,
    'aria-expanded': 'false', 'aria-controls': 'chat-fenster' }, [feder]);

  var schliessen = el('button', { class: 'chat-schliessen', type: 'button', 'aria-label': TEXT.knopfZu }, [
    svg('svg', { viewBox: '0 0 20 20', width: '20', height: '20', 'aria-hidden': 'true', focusable: 'false' }, [
      svg('path', { d: 'M4 4 L16 16 M16 4 L4 16', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' })
    ])
  ]);

  var verlaufListe = el('ol', { class: 'chat-verlauf', 'aria-live': 'polite', 'aria-relevant': 'additions', 'aria-label': 'Gesprächsverlauf' });
  var themen = el('div', { class: 'chat-themen', role: 'group', 'aria-label': 'Schnellthemen' });
  var eingabe = el('textarea', { id: 'chat-eingabe', class: 'chat-eingabe', rows: '2', maxlength: String(MAX_FRAGE),
    autocomplete: 'off', spellcheck: 'true', 'aria-describedby': 'chat-zaehler chat-meldung' });
  var zaehler = el('p', { id: 'chat-zaehler', class: 'chat-zaehler', text: '0/' + MAX_FRAGE });
  var sendenKnopf = el('button', { class: 'knopf chat-senden', type: 'button', text: TEXT.senden });
  var meldung = el('p', { id: 'chat-meldung', class: 'chat-meldung', role: 'status' });

  var fenster = el('section', { id: 'chat-fenster', class: 'chat-fenster', role: 'dialog', 'aria-modal': 'false',
    'aria-labelledby': 'chat-titel', 'aria-describedby': 'chat-untertitel', hidden: '' }, [
    el('div', { class: 'chat-kopf' }, [
      el('div', { class: 'chat-kopf-text' }, [
        el('h2', { id: 'chat-titel', class: 'chat-titel', text: TEXT.titel }),
        el('p', { id: 'chat-untertitel', class: 'chat-untertitel', text: TEXT.untertitel })
      ]),
      schliessen
    ]),
    el('div', { class: 'chat-inhalt' }, [
      el('p', { class: 'chat-hinweis' }, [
        TEXT.hinweisVor,
        el('a', { class: 'textlink', href: BASIS + 'datenschutz.html#chatbot', text: TEXT.hinweisLink }),
        '.'
      ]),
      verlaufListe,
      themen
    ]),
    el('div', { class: 'chat-eingabe-bereich' }, [
      el('label', { class: 'chat-label', for: 'chat-eingabe', text: TEXT.label }),
      eingabe,
      el('div', { class: 'chat-eingabe-zeile' }, [zaehler, sendenKnopf]),
      meldung
    ]),
    el('p', { class: 'chat-fuss', text: TEXT.fuss })
  ]);

  /* ---------- Zustand (nur im Arbeitsspeicher) ---------- */
  var verlauf = [];          /* [{ role, content }] – nur erfolgreiche Paare Frage/Antwort */
  var gespraechId = null;
  var frageNr = 0;
  var wartet = false;

  function nachrichtZeigen(rolle, inhalt, klasse) {
    var li = el('li', { class: 'chat-nachricht ' + (rolle === 'user' ? 'chat-kunde' : 'chat-berater') + (klasse ? ' ' + klasse : '') });
    li.appendChild(el('span', { class: 'sr-nur', text: rolle === 'user' ? 'Du: ' : 'Produktberater: ' }));
    (typeof inhalt === 'string' ? [document.createTextNode(inhalt)] : inhalt).forEach(function (k) { li.appendChild(k); });
    verlaufListe.appendChild(li);
    li.scrollIntoView({ block: 'nearest' });
    return li;
  }

  function zaehlerZeigen() {
    var n = eingabe.value.length;
    zaehler.textContent = n + '/' + MAX_FRAGE;
    if (n >= ZAEHLER_ANSAGE_AB) zaehler.setAttribute('aria-live', 'polite');
    else zaehler.removeAttribute('aria-live');
    zaehler.classList.toggle('fast-voll', n >= ZAEHLER_ANSAGE_AB);
  }

  function sperren(an) {
    wartet = an;
    sendenKnopf.disabled = an;
    themen.querySelectorAll('button').forEach(function (b) { b.disabled = an; });
    fenster.setAttribute('aria-busy', an ? 'true' : 'false');
  }

  /* ---------- Senden ---------- */
  function senden(text) {
    if (wartet) return;
    text = (text || '').trim();
    meldung.textContent = '';
    if (!text) { eingabe.focus(); return; }
    if (text.length > MAX_FRAGE) { meldung.textContent = TEXT.zuLang; return; }
    if (hatPersonendaten(text)) { meldung.textContent = TEXT.personendaten; eingabe.focus(); return; }
    var ziel = zielAdresse();
    if (!adresseErlaubt() || !ziel || !window.fetch) { meldung.textContent = TEXT.nurWebsite; return; }
    if (frageNr >= MAX_FRAGEN) { meldung.textContent = TEXT.genug; return; }
    if (!gespraechId) gespraechId = zufallsId();
    if (!gespraechId) { meldung.textContent = TEXT.fehler; return; }

    frageNr += 1;
    var nachrichten = verlauf.concat([{ role: 'user', content: text }]).slice(-(MAX_NACHRICHTEN - 1));   /* beginnt mit user */
    var kundenLi = nachrichtZeigen('user', text);
    eingabe.value = '';
    zaehlerZeigen();
    themen.hidden = true;
    sperren(true);
    var tippt = el('li', { class: 'chat-nachricht chat-berater chat-tippt' }, [
      el('span', { class: 'sr-nur', text: TEXT.schreibt }),
      el('span', { class: 'chat-punkte', 'aria-hidden': 'true' }, [el('span', { text: '.' }), el('span', { text: '.' }), el('span', { text: '.' })])
    ]);
    verlaufListe.appendChild(tippt);
    tippt.scrollIntoView({ block: 'nearest' });

    var steuerung = new AbortController();
    var uhr = setTimeout(function () { steuerung.abort(); }, WARTEZEIT_MS);
    fetch(ziel, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: steuerung.signal,
      body: JSON.stringify({ gespraech_id: gespraechId, frage_nr: frageNr, nachrichten: nachrichten, seite: seitenPfad(), geraet: geraet() })
    })
      .then(function (r) { return r.json().catch(function () { return {}; }); })
      .catch(function () { return {}; })
      .then(function (d) {
        clearTimeout(uhr);
        tippt.remove();
        sperren(false);
        var antwort = d && typeof d.antwort === 'string' ? d.antwort.trim().slice(0, 1500) : '';
        if (antwort) {
          verlauf.push({ role: 'user', content: text }, { role: 'assistant', content: antwort });
          nachrichtZeigen('assistant', antwortInhalt(antwort));
          eingabe.focus();
          return;
        }
        var code = d && d.fehler;
        if (code === 'personendaten' || code === 'zu_lang') {
          /* nicht gesendet: Frage zurück ins Feld */
          kundenLi.remove();
          frageNr -= 1;
          eingabe.value = text;
          zaehlerZeigen();
          meldung.textContent = code === 'personendaten' ? TEXT.personendaten : TEXT.zuLang;
          if (!verlauf.length) themen.hidden = false;
        } else {
          nachrichtZeigen('assistant', code === 'stundengrenze' ? TEXT.stundengrenze : TEXT.fehler, 'chat-fehler');
        }
        eingabe.focus();
      });
  }

  TEXT.themen.forEach(function (t) {
    var b = el('button', { class: 'knopf hell chat-thema', type: 'button', text: t });
    b.addEventListener('click', function () { senden(t); });
    themen.appendChild(b);
  });

  sendenKnopf.addEventListener('click', function () { senden(eingabe.value); });
  eingabe.addEventListener('input', function () { zaehlerZeigen(); if (meldung.textContent) meldung.textContent = ''; });
  eingabe.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); senden(eingabe.value); }
  });

  /* ---------- Öffnen und Schließen ---------- */
  function oeffnen() {
    fenster.hidden = false;
    knopf.setAttribute('aria-expanded', 'true');
    knopf.setAttribute('aria-label', TEXT.knopfZu);
    knopf.classList.add('offen');
    if (!gespraechId) gespraechId = zufallsId();
    eingabe.focus();
  }

  function zumachen() {
    fenster.hidden = true;
    knopf.setAttribute('aria-expanded', 'false');
    knopf.setAttribute('aria-label', TEXT.knopfAuf);
    knopf.classList.remove('offen');
    knopf.focus();
  }

  knopf.addEventListener('click', function () { if (fenster.hidden) oeffnen(); else zumachen(); });
  schliessen.addEventListener('click', zumachen);
  fenster.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { e.preventDefault(); zumachen(); }
  });

  /* Begrüßung (vor der ersten Frage) */
  nachrichtZeigen('assistant', TEXT.begruessung, 'chat-begruessung');

  /* ---------- Statistik-Banner: Knopf und Fenster rücken über ihn, solange er unten steht ---------- */
  var beobachter = window.ResizeObserver ? new ResizeObserver(abstandSetzen) : null;
  var beobachtet = null;

  function abstandSetzen() {
    var banner = document.querySelector('.statistik-banner');
    var unten = banner && !banner.classList.contains('oben') && window.getComputedStyle(banner).position === 'sticky';
    var hoehe = unten ? Math.ceil(banner.getBoundingClientRect().height) : 0;
    document.documentElement.style.setProperty('--chat-banner', hoehe + 'px');
    document.documentElement.classList.toggle('chat-mit-banner', hoehe > 0);
    if (beobachter && banner !== beobachtet) {
      if (beobachtet) beobachter.unobserve(beobachtet);
      if (banner) beobachter.observe(banner);
      beobachtet = banner;
    }
  }

  if (window.MutationObserver) new MutationObserver(abstandSetzen).observe(document.body, { childList: true });
  window.addEventListener('resize', abstandSetzen);

  document.body.appendChild(knopf);
  document.body.appendChild(fenster);
  abstandSetzen();

})();
