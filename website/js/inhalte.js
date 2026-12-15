/* studio.leerzeile – Mini-CMS im Shop: veröffentlichte Inhalte aus der Datenbank zeigen (seit 14.12.2026)
   Braucht vorher: js/lib/supabase.js, js/supabase_config.js, js/datenbank.js (studioDatenbank.faqEintraege,
   studioDatenbank.aktionsbanner). Geladen nur auf faq.html und index.html (nach shop.js, vor chatbot.js).

   - faq.html: Die Einträge im HTML sind der Rückfall. Antwortet die Datenbank mit mindestens einem
     veröffentlichten Eintrag, ersetzt dieses Skript die Liste. Ohne Datenbank, bei Fehler, ohne Einträge
     oder ohne JavaScript bleibt der Text im HTML sichtbar.
   - index.html: Läuft gerade ein veröffentlichter Aktionsbanner, erscheint er über dem Startbereich.
     Ohne Datenbank gibt es keinen Banner (kein Rückfall nötig).
   - Sicher: Texte aus der Datenbank nur mit textContent, nie als HTML. Der Link des Banners wird nur aus
     einem erlaubten Ziel gebaut (geprüft in datenbank.js und in der Datenbank).
   - Einfache Sprache: data-einfach nur, wenn eine einfache Fassung gespeichert ist; danach
     window.studioSprache.anwenden() für die neuen Elemente.
   - Speichert nichts im Browser, sendet nichts (nur lesen). */
(function () {
  'use strict';

  var db = window.studioDatenbank;
  if (!db || typeof db.faqEintraege !== 'function') return;

  function sprache(wurzel) {
    if (window.studioSprache && typeof window.studioSprache.anwenden === 'function') window.studioSprache.anwenden(wurzel);
  }

  function textElement(tag, klasse, normal, einfach) {
    var e = document.createElement(tag);
    if (klasse) e.className = klasse;
    e.textContent = normal;
    if (einfach) e.setAttribute('data-einfach', einfach);
    return e;
  }

  /* ---------- FAQ ---------- */
  var liste = document.querySelector('.faq-liste');
  if (liste) {
    db.faqEintraege().then(function (eintraege) {
      if (!eintraege.length) return;   /* nichts veröffentlicht: Rückfall bleibt */
      var neu = document.createDocumentFragment();
      eintraege.forEach(function (x) {
        var details = document.createElement('details');
        details.className = 'faq';
        details.appendChild(textElement('summary', '', x.frage, x.frage_einfach));
        details.appendChild(textElement('p', '', x.antwort, x.antwort_einfach));
        neu.appendChild(details);
      });
      liste.textContent = '';
      liste.appendChild(neu);
      liste.setAttribute('data-quelle', 'datenbank');
      sprache(liste);
    }).catch(function () { /* Datenbank antwortet nicht: Text im HTML bleibt */ });
  }

  /* ---------- Aktionsbanner (nur Startseite) ---------- */
  /* liegt als Ebene oben auf dem Startbereich (CSS: position absolute) – nichts wird verschoben */
  var start = document.body && document.body.getAttribute('data-seite') === 'start' ? document.querySelector('#inhalt > section.start') : null;
  if (start) {
    db.aktionsbanner().then(function (b) {
      if (!b) return;
      var banner = document.createElement('aside');
      banner.className = 'aktionsbanner';
      banner.setAttribute('aria-label', 'Aktueller Hinweis');
      var innen = document.createElement('div');
      innen.className = 'aktionsbanner-innen';
      innen.appendChild(textElement('span', 'aktionsbanner-label', 'Neu'));   /* feste Marke, kein Text aus der Datenbank */
      innen.appendChild(textElement('p', 'aktionsbanner-text', b.text, b.text_einfach));
      if (b.link_ziel && b.link_text) {
        var link = document.createElement('a');
        link.className = 'textlink';
        link.href = b.link_ziel;
        link.textContent = b.link_text;
        var pfeil = document.createElement('span');   /* Zierde, wird nicht vorgelesen */
        pfeil.className = 'aktionsbanner-pfeil';
        pfeil.setAttribute('aria-hidden', 'true');
        pfeil.textContent = '→';
        link.appendChild(pfeil);
        innen.appendChild(link);
      }
      banner.appendChild(innen);
      start.insertBefore(banner, start.firstChild);
      sprache(banner);
    }).catch(function () { /* kein Banner */ });
  }
})();
