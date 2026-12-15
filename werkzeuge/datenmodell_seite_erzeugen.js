/* Erzeugt datenmodell_seite/index.html aus datenmodell.md
   Aufruf im Projektordner:  node werkzeuge/datenmodell_seite_erzeugen.js
   - Alles (Tabellen, Spalten, Beziehungen, Rollen, offene Fragen) wird aus datenmodell.md gelesen.
   - Fest in diesem Skript stehen nur: die Lage der Kästen im Diagramm, der Zweck-Satz je Tabelle
     und die Beispielsätze der Legende.
   - Die Seite lädt nichts von fremden Servern (kein Mermaid, keine Schriften, kein JavaScript). */

const fs = require('fs');
const path = require('path');

const WURZEL = path.join(__dirname, '..');
const QUELLE = path.join(WURZEL, 'datenmodell.md');
const ZIEL_ORDNER = path.join(WURZEL, 'datenmodell_seite');
const ZIEL = path.join(ZIEL_ORDNER, 'index.html');

const md = fs.readFileSync(QUELLE, 'utf8').replace(/\r\n/g, '\n');
const zeilen = md.split('\n');

function fehler(text) { console.error('Fehler: ' + text); process.exit(1); }

/* ---------- Hilfen: Markdown-Bausteine ---------- */
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function inline(s) {
  // `code` zuerst herauslösen, damit ** darin nicht ausgewertet wird
  const teile = String(s).split(/(`[^`]*`)/);
  return teile.map(t => {
    if (/^`[^`]*`$/.test(t)) return '<code>' + esc(t.slice(1, -1)) + '</code>';
    return esc(t).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  }).join('');
}
function zellen(zeile) {
  return zeile.trim().replace(/^\|/, '').replace(/\|$/, '')
    .split(/(?<!\\)\|/).map(z => z.trim().replace(/\\\|/g, '|'));
}
function tabelleLesen(ab) {           // liest eine Markdown-Tabelle ab Zeile "ab"
  const kopf = zellen(zeilen[ab]);
  const rows = [];
  let i = ab + 2;
  while (i < zeilen.length && zeilen[i].trim().startsWith('|')) { rows.push(zellen(zeilen[i])); i++; }
  return { kopf, rows, ende: i };
}
function abschnitt(titelRegex) {      // Zeilenbereich eines "## "-Abschnitts
  const start = zeilen.findIndex(z => titelRegex.test(z));
  if (start < 0) fehler('Abschnitt fehlt: ' + titelRegex);
  let ende = zeilen.findIndex((z, i) => i > start && /^## /.test(z));
  if (ende < 0) ende = zeilen.length;
  return [start, ende];
}

/* ---------- 0. Kopf ---------- */
const titel = (zeilen[0].match(/^# (.+)/) || [])[1] || fehler('Titel fehlt');
const standZeile = zeilen.find(z => z.startsWith('Stand:')) || '';
const stand = (standZeile.match(/Stand: ([0-9.]+)/) || [])[1] || '';

/* ---------- 1. Tabellen ---------- */
const [t1, t1Ende] = abschnitt(/^## 1\. Tabellen/);
const tabellen = [];
for (let i = t1; i < t1Ende; i++) {
  const m = zeilen[i].match(/^### (\w+) – (.+)$/);
  if (!m) continue;
  const t = { name: m[1], titel: m[2], spalten: null, notizen: [] };
  let j = i + 1;
  while (j < t1Ende && !/^### /.test(zeilen[j])) {
    const z = zeilen[j];
    if (z.trim().startsWith('|') && !t.spalten) { const tab = tabelleLesen(j); t.spalten = tab; j = tab.ende; continue; }
    if (z.trim()) t.notizen.push(z.replace(/^- /, ''));
    j++;
  }
  if (!t.spalten) fehler('Spaltentabelle fehlt bei ' + t.name);
  tabellen.push(t);
}

/* ---------- 2. Schlüssel ---------- */
const [s2, s2Ende] = abschnitt(/^## 2\. Schlüssel/);
const fkStart = zeilen.findIndex((z, i) => i > s2 && i < s2Ende && /^\| Fremdschlüssel \|/.test(z));
if (fkStart < 0) fehler('Fremdschlüssel-Tabelle fehlt');
const fks = tabelleLesen(fkStart).rows.map(r => ({ spalte: r[0], ziel: r[1], loeschen: r[2], grund: r[3] }));

/* ---------- 3. ER-Diagramm (Mermaid) ---------- */
const [s3, s3Ende] = abschnitt(/^## 3\. ER-Diagramm/);
const mStart = zeilen.findIndex((z, i) => i > s3 && z.trim() === '```mermaid');
const mEnde = zeilen.findIndex((z, i) => i > mStart && z.trim() === '```');
if (mStart < 0 || mEnde < 0) fehler('Mermaid-Block fehlt');
const mermaid = zeilen.slice(mStart + 1, mEnde);
const ENDE = { '||': 'eins', '|o': 'keins_eins', 'o|': 'keins_eins', '}|': 'eins_viele', '|{': 'eins_viele', '}o': 'keins_viele', 'o{': 'keins_viele' };
const beziehungen = [];
const entitaeten = {};
let aktuell = null;
mermaid.forEach(z => {
  const r = z.match(/^\s*(\w+)\s+([|}o]{2})--([|{o]{2})\s+(\w+)\s*:\s*"([^"]*)"/);
  if (r) {
    if (!ENDE[r[2]] || !ENDE[r[3]]) fehler('Unbekanntes Linienende: ' + z.trim());
    beziehungen.push({ von: r[1], vonEnde: ENDE[r[2]], nach: r[4], nachEnde: ENDE[r[3]], text: r[5] });
    return;
  }
  const e = z.match(/^\s*(\w+)\s*\{\s*$/);
  if (e) { aktuell = entitaeten[e[1]] = []; return; }
  if (/^\s*\}\s*$/.test(z)) { aktuell = null; return; }
  if (aktuell) {
    const a = z.trim().match(/^(\w+)\s+(\w+)(?:\s+([A-Z, ]+?))?(?:\s+"([^"]*)")?$/);
    if (a) aktuell.push({ typ: a[1], name: a[2], schluessel: (a[3] || '').trim(), kommentar: a[4] || '' });
  }
});
const lesungen = [];
for (let i = mEnde; i < s3Ende; i++) {
  const m = zeilen[i].match(/^- \*\*(.+?):\*\* (.+)$/);
  if (m) lesungen.push({ label: m[1], text: m[2] });
}
const hinweisDiagramm = zeilen.slice(mEnde + 1, s3Ende).find(z => z.includes('login_konto')) || '';

/* ---------- 4. Rollen ---------- */
const [s4, s4Ende] = abschnitt(/^## 4\. Rollen/);
const rStart = zeilen.findIndex((z, i) => i > s4 && i < s4Ende && /^\| Tabelle \|/.test(z));
const rollen = tabelleLesen(rStart);
const rollenText = [];
for (let i = s4 + 1; i < s4Ende; i++) {
  if (i >= rStart && i < rollen.ende) continue;
  const z = zeilen[i].trim();
  if (z) rollenText.push(z);
}

/* ---------- 7. Offene Fragen ---------- */
const [s7, s7Ende] = abschnitt(/^## \d+\. Offene Fragen/);
const entschieden = [], fragen = [];
for (let i = s7 + 1; i < s7Ende; i++) {
  const z = zeilen[i].trim();
  if (/^\d+\. /.test(z)) fragen.push(z.replace(/^\d+\. /, ''));
  else if (z) entschieden.push(z);
}

/* ---------- Prüfungen ---------- */
const namen = tabellen.map(t => t.name);
if (tabellen.length !== 13) fehler('13 Tabellen erwartet, gefunden: ' + namen.join(', '));
namen.forEach(n => { if (!entitaeten[n]) fehler('Tabelle fehlt im Diagramm: ' + n); });
tabellen.forEach(t => {
  const md = t.spalten.rows.map(r => r[0]);
  const er = entitaeten[t.name].map(a => a.name);
  if (md.join() !== er.join()) fehler('Spalten von ' + t.name + ' weichen zwischen Tabelle und Diagramm ab');
});
if (beziehungen.length !== 6) fehler('6 Beziehungen erwartet');

/* ---------- Diagramm zeichnen ---------- */
// Lage der Kästen (nur die Anordnung steht hier fest)
const LAGE = {
  events: [20, 30], categories: [330, 30], products: [640, 30], product_variants: [950, 30],
  login_konto: [20, 300], profiles: [330, 300], orders: [640, 300], order_items: [950, 300],
  chat_protokoll: [20, 470], chatbot_einstellungen: [330, 470], kontaktanfragen: [640, 470], faq_eintraege: [950, 470],
  aktionsbanner: [20, 580], cms_protokoll: [330, 580]
};
Object.keys(entitaeten).forEach(n => { if (!LAGE[n]) fehler('Keine Lage für ' + n); });
const B = 230, KOPF = 34, ZEILE = 24;
const box = {};
Object.keys(entitaeten).forEach(n => {
  const schl = entitaeten[n].filter(a => a.schluessel);
  const [x, y] = LAGE[n];
  box[n] = { x, y, w: B, h: KOPF + Math.max(1, schl.length) * ZEILE + 10, schl, alle: entitaeten[n].length };
});
const FARBE = { linie: '#3D5C4B', text: '#161616', flaeche: '#E7ECE5', grund: '#FFFFFF', leise: '#3D5C4B' };

// Linienende zeichnen: P = Punkt am Kasten, (dx,dy) = Richtung vom Kasten weg
function ende(art, px, py, dx, dy) {
  const nx = -dy, ny = dx;                          // senkrecht zur Linie
  const pt = (a, b) => `${(px + dx * a + nx * b).toFixed(1)},${(py + dy * a + ny * b).toFixed(1)}`;
  const strich = a => `<line x1="${pt(a, -8).split(',')[0]}" y1="${pt(a, -8).split(',')[1]}" x2="${pt(a, 8).split(',')[0]}" y2="${pt(a, 8).split(',')[1]}"/>`;
  const kreis = a => `<circle cx="${pt(a, 0).split(',')[0]}" cy="${pt(a, 0).split(',')[1]}" r="6" fill="${FARBE.grund}"/>`;
  const fuss = () => `<polyline fill="none" points="${pt(0, -9)} ${pt(16, 0)} ${pt(0, 9)}"/><line x1="${pt(0, 0).split(',')[0]}" y1="${pt(0, 0).split(',')[1]}" x2="${pt(16, 0).split(',')[0]}" y2="${pt(16, 0).split(',')[1]}"/>`;
  if (art === 'eins') return strich(10) + strich(18);
  if (art === 'keins_eins') return strich(10) + kreis(24);
  if (art === 'eins_viele') return fuss() + strich(23);
  if (art === 'keins_viele') return fuss() + kreis(29);
  fehler('Linienende ' + art);
}

function verbindung(b) {
  const A = box[b.von], Z = box[b.nach];
  let p1, p2, d1, d2, lx, ly, anker = 'middle';
  if (A.y === Z.y) {                                 // waagerecht
    const y = A.y + KOPF / 2 + 4;
    const links = A.x < Z.x ? A : Z, rechts = A.x < Z.x ? Z : A;
    p1 = [links.x + links.w, y]; p2 = [rechts.x, y];
    if (links !== A) { [p1, p2] = [p2, p1]; }
    d1 = [Math.sign(p2[0] - p1[0]), 0]; d2 = [-d1[0], 0];
    lx = (p1[0] + p2[0]) / 2; ly = y - 12;
  } else {                                           // senkrecht
    const x = A.x + A.w / 2;
    const oben = A.y < Z.y ? A : Z, unten = A.y < Z.y ? Z : A;
    p1 = [x, oben.y + oben.h]; p2 = [x, unten.y];
    if (oben !== A) { [p1, p2] = [p2, p1]; }
    d1 = [0, Math.sign(p2[1] - p1[1])]; d2 = [0, -d1[1]];
    lx = x + 12; ly = (p1[1] + p2[1]) / 2 + 5; anker = 'start';
  }
  return `<g class="linie">
    <line x1="${p1[0]}" y1="${p1[1]}" x2="${p2[0]}" y2="${p2[1]}"/>
    ${ende(b.vonEnde, p1[0], p1[1], d1[0], d1[1])}
    ${ende(b.nachEnde, p2[0], p2[1], d2[0], d2[1])}
  </g>
  <text class="beschriftung" x="${lx}" y="${ly}" text-anchor="${anker}">${esc(b.text)}</text>`;
}

function kasten(n) {
  const k = box[n];
  const zeilenSvg = k.schl.length ? k.schl.map((a, i) =>
    `<text x="${k.x + 12}" y="${k.y + KOPF + 20 + i * ZEILE}"><tspan class="schl">${esc(a.schluessel)}</tspan> ${esc(a.name)}</text>`).join('')
    : `<text x="${k.x + 12}" y="${k.y + KOPF + 20}" class="leise">keine Schlüssel</text>`;
  const extra = n === 'events' ? 'ohne Beziehung' : ['chat_protokoll', 'chatbot_einstellungen', 'kontaktanfragen', 'faq_eintraege', 'aktionsbanner', 'cms_protokoll'].includes(n) ? '' : (n === 'login_konto' ? 'beim Login-Dienst' : `${k.alle} Spalten`);
  return `<g class="kasten">
    <rect x="${k.x}" y="${k.y}" width="${k.w}" height="${k.h}" rx="6" fill="${FARBE.grund}"/>
    <path d="M${k.x} ${k.y + KOPF} V${k.y + 6} Q${k.x} ${k.y} ${k.x + 6} ${k.y} H${k.x + k.w - 6} Q${k.x + k.w} ${k.y} ${k.x + k.w} ${k.y + 6} V${k.y + KOPF} Z" fill="${FARBE.flaeche}"/>
    <text class="name" x="${k.x + 12}" y="${k.y + 23}">${esc(n)}</text>
    <text class="extra" x="${k.x + k.w - 12}" y="${k.y + 23}" text-anchor="end">${esc(extra)}</text>
    ${zeilenSvg}
  </g>`;
}

const hoehe = Math.max(...Object.values(box).map(k => k.y + k.h)) + 30;
const breite = 1200;
const beschreibung = 'Beziehungen: ' + lesungen.map(l => l.text).join(' ') + ' Die Tabellen events, chat_protokoll, chatbot_einstellungen, kontaktanfragen, faq_eintraege, aktionsbanner und cms_protokoll sind mit keiner anderen Tabelle verbunden.';
const svg = `<svg class="er" viewBox="0 0 ${breite} ${hoehe}" role="img" aria-labelledby="er-titel er-beschreibung" xmlns="http://www.w3.org/2000/svg">
  <title id="er-titel">ER-Diagramm des Datenmodells (Krähenfuß-Notation)</title>
  <desc id="er-beschreibung">${esc(beschreibung)}</desc>
  <rect width="${breite}" height="${hoehe}" fill="${FARBE.grund}"/>
  ${beziehungen.map(verbindung).join('\n  ')}
  ${Object.keys(box).map(kasten).join('\n  ')}
</svg>`;

/* ---------- Legende ---------- */
const LEGENDE = [
  ['eins', 'genau eins', 'Ein Produkt gehört zu genau einer Kategorie.', true],
  ['keins_eins', 'keins oder eins', 'Kommt im Datenmodell derzeit nicht vor. Beispiel, nicht im Modell: Eine Bestellung hätte keine oder eine Sendungsnummer.', false],
  ['eins_viele', 'eins oder viele', 'Eine Bestellung besteht aus einer bis vielen Positionen.', true],
  ['keins_viele', 'keins oder viele', 'Eine Kategorie enthält null bis viele Produkte.', true]
];
// Beispielsätze müssen wörtlich in der Lesung aus datenmodell.md vorkommen (außer "nicht im Modell")
LEGENDE.filter(l => l[3]).forEach(l => {
  if (!lesungen.some(x => x.text.includes(l[2]))) fehler('Legendensatz nicht in datenmodell.md: ' + l[2]);
});
function legendenSymbol(art) {
  return `<svg class="symbol" viewBox="0 0 110 30" aria-hidden="true" focusable="false"><g class="linie"><line x1="8" y1="15" x2="100" y2="15"/>${ende(art, 100, 15, -1, 0)}</g><rect x="100" y="3" width="8" height="24" fill="${FARBE.flaeche}" stroke="${FARBE.linie}"/></svg>`;
}

/* ---------- Zweck je Tabelle (ein Satz, fest) ---------- */
const ZWECK = {
  categories: 'Die vier Sortimentsbereiche des Shops, mit Bild für die Kacheln der Startseite.',
  products: 'Ein Produkt mit Texten, Bruttopreis in Cent und Bild; die Artikelnummer ist der Schlüssel.',
  product_variants: 'Die Farbvarianten eines Produkts mit eigener SKU und eigenem Demo-Bestand.',
  profiles: 'Das Kundenprofil zum Login-Konto: Name, Anschrift und Rolle, aber kein Passwort.',
  orders: 'Eine Bestellung mit Summen und einer Kopie der Lieferadresse zum Kaufzeitpunkt.',
  order_items: 'Die Positionen einer Bestellung: welche Variante, wie oft, zu welchem Preis.',
  events: 'Anonyme Nutzungsereignisse für Auswertungen, ohne Bezug zu Personen.',
  chat_protokoll: 'Protokoll des Chatbots mit Tokens (auch Cache), Kosten und maskierten Texten, ohne Bezug zu Personen; Texte nach 30 Tagen geleert, der Admin sieht nur die Zahlen.',
  chatbot_einstellungen: 'Eine einzige Zeile: welches Modell (Haiku oder Sonnet) der Chatbot nutzt; ändert nur der Admin.',
  kontaktanfragen: 'Anfragen aus dem Kontaktformular im Chatfenster mit Name, E-Mail und Anliegen; liest nur der Admin, erledigte nach 30 Tagen gelöscht.',
  faq_eintraege: 'Fragen und Antworten der FAQ-Seite (Mini-CMS); der Admin pflegt sie, alle lesen nur veröffentlichte.',
  aktionsbanner: 'Hinweis mit Zeitraum über dem Startbereich der Startseite (Mini-CMS); sichtbar nur veröffentlicht und im Zeitraum.',
  cms_protokoll: 'Änderungsprotokoll des Mini-CMS mit alter Fassung und Konto-ID; schreibt ein Trigger, liest nur der Admin, nach 12 Monaten gelöscht.'
};
namen.forEach(n => { if (!ZWECK[n]) fehler('Zweck fehlt für ' + n); });

/* ---------- HTML bauen ---------- */
function htmlTabelle(tab, beschriftung, ersteSpalteCode) {
  return `<div class="tabelle-rahmen" role="region" aria-label="${esc(beschriftung)}" tabindex="0">
  <table>
    <caption class="sr-nur">${esc(beschriftung)}</caption>
    <thead><tr>${tab.kopf.map(k => `<th scope="col">${inline(k)}</th>`).join('')}</tr></thead>
    <tbody>
${tab.rows.map(r => `      <tr>${r.map((c, i) => i === 0 ? `<th scope="row">${ersteSpalteCode ? '<code>' + esc(c) + '</code>' : inline(c)}</th>` : `<td>${inline(c)}</td>`).join('')}</tr>`).join('\n')}
    </tbody>
  </table>
  </div>`;
}

function beziehungenVon(n) {
  const saetze = lesungen.filter(l => {
    const paar = l.label.split(' – ').map(s => s.trim());
    if (paar.length === 2 && namen.concat('login_konto').includes(paar[0])) return paar.includes(n);
    return l.text.includes('`' + n + '`');
  });
  const loeschen = fks.filter(f => f.spalte.startsWith(n + '.') || f.ziel.startsWith(n + '.'));
  const teile = [];
  if (saetze.length) teile.push('<ul>' + saetze.map(l => `<li>${inline(l.text)}</li>`).join('') + '</ul>');
  if (loeschen.length) teile.push('<p class="klein">Beim Löschen:</p><ul class="klein">' + loeschen.map(f =>
    `<li><code>${esc(f.spalte)}</code> → <code>${esc(f.ziel)}</code>: ${inline(f.loeschen)}. ${inline(f.grund)}</li>`).join('') + '</ul>');
  if (!teile.length) teile.push('<p>Keine Beziehungen zu anderen Tabellen.</p>');
  return teile.join('\n');
}

const tabellenHtml = tabellen.map(t => `
  <section class="tabelle" id="t-${t.name}" aria-labelledby="h-${t.name}">
    <h3 id="h-${t.name}"><code>${esc(t.name)}</code> <span class="untertitel">${esc(t.titel)}</span></h3>
    <p class="zweck">${esc(ZWECK[t.name])}</p>
    ${htmlTabelle(t.spalten, 'Spalten der Tabelle ' + t.name, true)}
    ${t.notizen.length ? '<div class="notizen">' + t.notizen.map(z => `<p>${inline(z)}</p>`).join('') + '</div>' : ''}
    <h4>Beziehungen</h4>
    ${beziehungenVon(t.name)}
  </section>`).join('\n');

const rollenZusatz = rollenText.filter(z => !/^Nach der Rechtematrix/.test(z)).map(z =>
  z.startsWith('>') ? `<blockquote><p>${inline(z.replace(/^>\s*/, ''))}</p></blockquote>` : `<p>${inline(z)}</p>`).join('\n');
const rollenQuelle = rollenText.find(z => /^Nach der Rechtematrix/.test(z)) || '';

const html = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="only light">
<title>${esc(titel)}</title>
<link rel="icon" href="../Logo/favicon/favicon.ico" sizes="any">
<!-- Erzeugt von werkzeuge/datenmodell_seite_erzeugen.js aus datenmodell.md – nicht von Hand bearbeiten. -->
<style>
:root{
  --hintergrund:#FAFAF7; --text:#161616; --terrakotta:#B8441F; --salbei:#3D5C4B; --flaeche:#E7ECE5; --weiss:#FFFFFF;
  --serif:"Iowan Old Style","Palatino Linotype",Palatino,Georgia,"Times New Roman",serif;
  --sans:"Segoe UI",system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif;
}
*{box-sizing:border-box;}
html{color-scheme:light;}
body{margin:0;background:var(--hintergrund);color:var(--text);font-family:var(--sans);font-size:17px;line-height:1.6;}
a{color:var(--terrakotta);text-underline-offset:3px;}
a:focus-visible,[tabindex]:focus-visible{outline:2px solid var(--terrakotta);outline-offset:3px;}
code{font-family:Consolas,"Cascadia Mono",Menlo,monospace;font-size:.92em;background:var(--flaeche);padding:.05em .3em;border-radius:3px;overflow-wrap:anywhere;}
h1,h2,h3{font-family:var(--serif);font-weight:400;line-height:1.2;}
h1{font-size:clamp(30px,4.5vw,48px);margin:.2em 0 .3em;}
h2{font-size:clamp(25px,3vw,34px);margin:2.2em 0 .5em;padding-top:.6em;border-top:1px solid rgba(61,92,75,.3);}
h3{font-size:clamp(21px,2.4vw,26px);margin:1.8em 0 .3em;}
h3 code{font-size:.8em;}
h4{font-size:16px;letter-spacing:.06em;text-transform:uppercase;color:var(--salbei);margin:1.2em 0 .3em;}
.sprungmarke{position:absolute;left:-9999px;}
.sprungmarke:focus{left:16px;top:8px;background:var(--weiss);padding:10px 14px;z-index:2;}
.demohinweis{margin:0;background:var(--text);color:var(--weiss);text-align:center;font-size:14px;letter-spacing:.08em;text-transform:uppercase;padding:8px 16px;}
.seite{max-width:1120px;margin:0 auto;padding:24px clamp(16px,4vw,40px) 64px;}
.label{font-size:14px;letter-spacing:.12em;text-transform:uppercase;color:var(--salbei);margin:24px 0 0;}
.einleitung{max-width:62ch;}
.klein{font-size:16px;color:var(--salbei);}
.inhalt{background:var(--flaeche);padding:16px 20px;border-radius:6px;}
.inhalt ul{margin:.3em 0 0;padding-left:1.2em;columns:2 16em;}
.inhalt a{display:inline-block;min-height:44px;padding:10px 0;line-height:24px;}
.untertitel{font-family:var(--sans);font-size:16px;color:var(--salbei);margin-left:.4em;}
.zweck{font-size:18px;margin:.2em 0 .8em;}
/* breite Inhalte: eigener Kasten, der seitlich wischbar ist – die Seite selbst scrollt nie seitlich */
.diagramm-rahmen,.tabelle-rahmen{overflow-x:auto;-webkit-overflow-scrolling:touch;border:1px solid rgba(61,92,75,.3);border-radius:6px;background:var(--weiss);}
.diagramm-rahmen svg.er{display:block;width:100%;min-width:900px;height:auto;}
.hinweis-wischen{display:none;}
@media (max-width:900px){.hinweis-wischen{display:block;}}
svg .linie{stroke:var(--salbei);stroke-width:2;fill:none;}
svg .linie circle{fill:var(--weiss);}
svg .kasten rect{stroke:var(--salbei);stroke-width:1.5;}
svg text{font-family:var(--sans);font-size:15px;fill:var(--text);}
svg text.name{font-weight:600;font-size:16px;}
svg text.extra,svg text.leise{font-size:13px;fill:var(--salbei);}
svg text.beschriftung{font-size:14px;fill:var(--salbei);font-style:italic;}
svg tspan.schl{font-weight:600;fill:var(--salbei);}
table{border-collapse:collapse;width:100%;font-size:16px;}
th,td{text-align:left;vertical-align:top;padding:8px 12px;border-bottom:1px solid rgba(61,92,75,.2);}
thead th{background:var(--flaeche);font-weight:600;white-space:nowrap;}
tbody th{font-weight:400;white-space:nowrap;}
.tabelle-rahmen table{min-width:640px;}
.legende{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;}
.legende li{background:var(--weiss);border:1px solid rgba(61,92,75,.3);border-radius:6px;padding:12px 14px;}
.legende .symbol{display:block;width:110px;height:30px;margin-bottom:6px;}
.legende strong{display:block;}
.legende .nicht-im-modell{color:var(--salbei);}
blockquote{margin:1em 0;padding:12px 16px;border-left:3px solid var(--salbei);background:var(--weiss);}
blockquote p{margin:0;}
.fragen li{margin-bottom:.6em;}
.sr-nur{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;}
footer{margin-top:48px;padding-top:16px;border-top:1px solid rgba(61,92,75,.3);font-size:16px;color:var(--salbei);}
</style>
</head>
<body>
<a class="sprungmarke" href="#inhalt">Direkt zum Inhalt</a>
<p class="demohinweis">Demo-Shop: keine echten Bestellungen</p>
<main class="seite" id="inhalt">
  <p class="label">studio.leerzeile · Stand ${esc(stand)}</p>
  <h1>${esc(titel)}</h1>
  <p class="einleitung">Diese Seite erklärt die Datenbank des Demo-Shops <strong>studio.leerzeile</strong>, einer kleinen Papeterie: welche Tabellen es gibt, wie sie zusammenhängen und wer was darf. Sie ist für das Onboarding und für externe Entwicklerinnen und Entwickler gedacht. <strong>Alle Produkte, Preise, Personen und Adressen sind erfunden.</strong> Geld steht immer in Cent (brutto inkl. 19 % MwSt.), Zeitpunkte mit Zeitzone. Grundlage ist die Datei <code>datenmodell.md</code>.</p>

  <nav class="inhalt" aria-label="Inhalt dieser Seite">
    <strong>Inhalt</strong>
    <ul>
      <li><a href="#diagramm">ER-Diagramm</a></li>
      <li><a href="#legende">Linienenden lesen</a></li>
      ${tabellen.map(t => `<li><a href="#t-${t.name}">Tabelle ${esc(t.name)}</a></li>`).join('\n      ')}
      <li><a href="#rollen">Wer darf was</a></li>
      <li><a href="#fragen">Entscheidungen und offene Fragen</a></li>
    </ul>
  </nav>

  <h2 id="diagramm">ER-Diagramm</h2>
  <p>Jeder Kasten ist eine Tabelle; gezeigt werden Primärschlüssel (PK), Fremdschlüssel (FK) und eindeutige Spalten (UK). Alle Spalten stehen weiter unten bei der jeweiligen Tabelle. ${inline(hinweisDiagramm)}</p>
  <p class="klein hinweis-wischen">Das Diagramm ist breiter als der Bildschirm: im Kasten seitlich wischen.</p>
  <div class="diagramm-rahmen" role="region" aria-label="ER-Diagramm, seitlich verschiebbar" tabindex="0">
  ${svg}
  </div>
  <h3 class="sr-nur">Beziehungen in Worten</h3>
  <ul>
    ${lesungen.map(l => `<li><strong>${inline(l.label)}:</strong> ${inline(l.text)}</li>`).join('\n    ')}
  </ul>

  <h2 id="legende">Linienenden lesen</h2>
  <p>Ein Linienende sagt, wie viele Zeilen der Tabelle <strong>an diesem Ende</strong> zu einer Zeile der Tabelle am anderen Ende gehören. Der Strich bedeutet „mindestens eins“, der Kreis „auch keins“, der Krähenfuß „viele“.</p>
  <ul class="legende">
    ${LEGENDE.map(l => `<li>${legendenSymbol(l[0])}<strong>${esc(l[1])}</strong><span${l[3] ? '' : ' class="nicht-im-modell"'}>${esc(l[2])}</span></li>`).join('\n    ')}
  </ul>

  <h2 id="tabellen">Die Tabellen</h2>
  <p>Tabellen und Spalten sind klein geschrieben, Wörter mit Unterstrich. „Pflicht“ heißt: Das Feld darf nicht leer sein. Passwörter stehen in keiner Tabelle; die Anmeldung übernimmt der Login-Dienst.</p>
${tabellenHtml}

  <h2 id="rollen">Wer darf was</h2>
  <p>${inline(rollenQuelle)}</p>
  ${htmlTabelle(rollen, 'Rollen-Matrix: Rechte je Tabelle', true)}
  ${rollenZusatz}

  <h2 id="fragen">Entscheidungen und offene Fragen</h2>
  ${entschieden.map(z => `<p>${inline(z)}</p>`).join('\n  ')}
  <h3>Offene Fragen</h3>
  <ol class="fragen">
    ${fragen.map(f => `<li>${inline(f)}</li>`).join('\n    ')}
  </ol>

  <footer>
    <p>Demo-Shop im Rahmen einer Weiterbildung – alle Produkte, Preise, Personen und Firmendaten sind erfunden. Erzeugt aus <code>datenmodell.md</code> (Stand ${esc(stand)}).</p>
  </footer>
</main>
</body>
</html>
`;

if (!fs.existsSync(ZIEL_ORDNER)) fs.mkdirSync(ZIEL_ORDNER);
fs.writeFileSync(ZIEL, html);
console.log('geschrieben: datenmodell_seite/index.html ·', tabellen.length, 'Tabellen ·',
  tabellen.reduce((s, t) => s + t.spalten.rows.length, 0), 'Spalten ·', beziehungen.length, 'Beziehungen ·',
  lesungen.length, 'Lesungen ·', fragen.length, 'offene Fragen');
