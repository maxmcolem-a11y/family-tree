/* Moore Family Tree: the Records page and the reader (23 Dec 2026, trial)
   1. the catalogue: every picture in the tree once, with its kind, year, heading and the people it is filed under,
      all read from its caption
   2. the Records page: the whole collection by date, with search, kinds, family lines and a bar of years
   3. the reader: one record full screen, to zoom, pan and turn, with its notes beside it
   4. the wording of the records, typed out (records-text.js, made by build_typed.ps1): searched with the
      captions, and read beside the picture
   Loaded after app.js and before extras.js, so its keys come first while it is open. Sizes come from
   records-data.js and the small previews from thumbs\ (both made by build_records.ps1). */
(function () {
'use strict';
const T = window.__tree; if (!T) return;
const P = T.P, F = T.F, esc = T.esc, SZ = window.TREE_RECORD_SIZES || {};
const $ = s => document.querySelector(s), arr = x => Array.isArray(x) ? x : x ? [x] : [];
const base = f => f.split('/').pop().replace(/\.\w+$/, '');
const thumb = f => window.TreeThumbSrc ? window.TreeThumbSrc(f) : 'thumbs/' + encodeURIComponent(base(f)) + '.jpg'; // TreeThumbSrc, TreeMediaURL, TreeWords: the locked copy's loader (tools/build_share.ps1)
const whole = f => window.TreeMediaURL ? window.TreeMediaURL(f) : Promise.resolve(T.media(f)); // the address of the full picture
const plain = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").toLowerCase();
const loose = s => plain(s).replace(/([aou])e/g, '$1').replace(/ß/g, 'ss'); // Schönhaar, Schoenhaar and Schonhaar are one name to the search
// old and modern spellings of a word come to one form: Rideing and riding, bequeth and bequeath, dafter stays its own
const kept = f => { const m = new Map(); return w => { let v = m.get(w); if (v === undefined) m.set(w, v = f(w)); return v; }; }; // each word is worked out once: the records use the same words over and over
const bare = kept(w => loose(w).replace(/[^a-z0-9]/g, ''));
const spelt = kept(w => loose(w).replace(/[^a-z0-9]/g, '').replace(/^ff/, 'f').replace(/y/g, 'i').replace(/ea/g, 'e').replace(/v/g, 'u').replace(/ck/g, 'k').replace(/our/g, 'or').replace(/(.)\1+/g, '$1').replace(/ei?ng(s?)$/, 'ing$1').replace(/ie(s?)$/, 'i$1').replace(/e(s?)$/, '$1'));
const num = n => n.toLocaleString('en-US');
const narrow = () => innerWidth <= 820 || innerHeight <= 500;

/* ---------- 1. the catalogue ---------- */
// The kind is the one whose word comes first in the caption ("Deed of the heirs ..." is a deed, "Will of ..." a will).
const KINDS = [
  ['photo', 'Photos & portraits', /portrait|photograph|headshot|tombstone|gravestone|headstone|(?<!\b(?:sale of a|in the|his|her|at the|to the) )\bhouse\b(?! of| and lot)|\bview\b/i],
  ['birth', 'Births & baptisms', /bapti[sz]|\bbirths?\b|\bborn\b|\bbo\.|christen|as sponsor|sponsors?\b|godparents/i],
  ['marriage', 'Marriages', /marriages?|\bmarried\b|wedding|\bbanns\b|licen[cs]e list|\bcouples\b/i],
  ['death', 'Deaths & burials', /burials?|\bburied\b|deaths?\b|\bdied\b|cemetery|\bgraves?\b|soul register|register of the dead/i],
  ['news', 'Obituaries & news', /obituar|death notice|funeral|death roll|in memoriam|\bdies\b|passes away|\bexpires\b/i],
  ['will', 'Wills & estates', /\bwills?\b|codicil|probate|\bestates?\b|inventor(y|ies)|administrat|guardian|\bheirs\b|orphans.? court|executors?|account of (the )?sale|sale of the goods/i],
  ['land', 'Land & deeds', /\bdeeds?\b|quitclaim|mortgage|\bpatent|\bgrant(s|or|ee)?\b|\brelease\b|\bacres\b|\bsurvey|\blease\b|indenture|\bsells?\b|\bland\b|\btract\b/i],
  ['census', 'Census & tax lists', /census|household|\btax|assessment|assessed|\brent roll|inhabitants|city director|slave schedule/i],
  ['travel', 'Travel & immigration', /passenger|passport|manifest|naturali[sz]|\barrival|\bship\b/i],
  ['war', 'Military & pensions', /\bdraft\b|pension|regiment|militia|\bmuster|military|\bsoldier|\bpay abstract|signal (service|co)|special order|\bcompany,|lieutenant/i],
  ['court', 'Court & town', /\bcourts?\b|petition|deposition|\bbond\b|\bjury\b|road order|\bminutes\b|\border book|\btown (book|record|meeting)|election|\boath\b|^(the )?(answer|bill) of\b/i],
  ['church', 'Church & meeting', /\bmeeting\b|communicant|consistory|\bchurch\b|\bparish\b|vestry|certificate of removal|\bpastor/i],
  ['papers', 'Letters & papers', /letter|telegram|envelope|\bdiary|\bbible\b|sticky note|\bcards?\b|memorandum|\bnote\b|receipt|\bsignatures?\b/i],
  ['book', 'Books & indexes', /history of|genealog|encyclop|\bbook\b|yearbook|index\b|magazine|journal,|vol\. ?\d|\(1[89]\d\d\)/i],
  ['other', 'Other', /$^/],
];
const KIND_NAME = Object.fromEntries(KINDS.map(k => [k[0], k[1]]));
const NEWS = /newspapers\.com|fultonhistory|digital newspapers|newspaperarchive|chronicling america|(tribune|courier|gazette|herald|freeman|times|globe|news|press|sentinel|censor|inquirer|dispatch|journal|daily|republican)( \([^)]*\))?, (the )?\d{1,2} [a-z]{3,9} 1[789]\d\d, p\./i;
// where the description ends and the source begins
const SOURCE = /[\s;,.:(]+(?=(?:u\.?s\.?, )?(?:familysearch|ancestry|https?:|film \d|dgs\b|staatsarchiv|tna rg|ho107|internet archive|newspapers\.com|fultonhistory|fold3|hathitrust|americanancestors|utah digital|image \d|images \d|screen (?:crop|capture)|crop (?:read|saved)|read \d|downloaded|already saved|photographer not|private copy|public domain))/i;
function split(t) {
  const m = SOURCE.exec(t.slice(14)); if (!m) return [t.trim(), ''];
  let at = 14 + m.index;
  const open = t.lastIndexOf('(', at + m[0].length); // a source in brackets: the bracket belongs to it
  if (open > 14 && !t.slice(open, at).includes(')') && at - open < 60) at = open;
  return [t.slice(0, at).replace(/[\s;,.:(]+$/, ''), t.slice(at).replace(/^[\s;,.:]+/, '')];
}
// the record's own year: the first in the caption that falls in the lifetime of someone it is filed under (house and
// page numbers look like years too); failing that, the first that is not long before all of them
function yearOf(t, people) {
  const c = /\b(1[6-9]\d\d)(?: (?:u\.?s\.?|federal|state|new york state|n\.y\. state))? census\b/i.exec(t); if (c) return +c[1];
  let s = t.replace(/https?:\S+/g, ' ').replace(/\b\d{4} (?:[NSEW]\.? )?(?:[A-Z]\w+ ){1,2}(?:Road|Rd|Street|St|Avenue|Ave|Drive|Dr|Place|Lane|Boulevard|Blvd|Court|Terrace)\b/g, ' ').replace(/(screen |crop |saved |read |downloaded )*\d{1,2} (nov|dec)\w* 2026/gi, ' ').replace(/war of 1812/gi, ' ').replace(/rg \d+\/\S+|ho107\/\S+/gi, ' ')
    .replace(/\b(images?|pp?\.|pages?|nos?\.|coll\.|collections?|set|film|cases?|rec\.|vol\.|seq\.|liber|libers|certificate|dwelling|entry|entries|item|file)\s*(no\. ?)?\d[\d,\-–/]*( of [\d,]+)?/gi, ' ');
  const ys = [...(s.replace(/\b\d{4}\s?[-–]\s?\d{2,4}\b/g, ' ').match(/\b\d{4}\b/g) || []), ...(s.match(/\b\d{4}\b/g) || [])].map(Number).filter(y => y >= 1050 && y <= 2026);
  const from = Math.min(...people.map(id => P[id].by || T.estYear(id) || 9999)), to = Math.max(...people.map(id => P[id].dy || (P[id].by || T.estYear(id) || 0) + 85));
  if (from === 9999) return ys[0] || null;
  return ys.find(y => y >= from - 2 && y <= to + 25) || ys.find(y => y >= from - 60) || null;
}
// the date in the picture's file name (the record's own, given when it was saved): it settles which of the caption's
// years is the record's, and dates a caption that gives none
const tidy = T.tidy || (s => s);
const nameYears = f => [...new Set((base(f).match(/(?:^|[-_])(1[5-9]\d\d|20[012]\d)(?=$|[-_.])/g) || []).map(x => +x.replace(/\D/g, '')))];
function dated(r) {
  const n = /file name|earlier dated/i.test(r.title) ? [] : nameYears(r.f), said = n.filter(y => new RegExp('\\b' + y + '\\b').test(r.title));
  if (said.length === 1) return said[0];
  if (r.root !== r && !/\b1[5-9]\d\d\b|\b20[012]\d\b/.test(r.head)) return n.length === 1 ? n[0] : null; // a further page: only the volume's years are in its caption
  return yearOf(r.title, r.people) || (n.length === 1 ? n[0] : null);
}
const cap1 = s => s.replace(/^["“']*\p{Ll}/u, c => c.toUpperCase());
const RULED = /^not\b(?! only)/i, UNPROVED = /\bno link (to|with|is|was|shown)|not entered|not (shown|proved|known) to be|\bPOSSIBLE\b|a candidate only|candidate baptism|\b[Aa] lead only|[Oo]nly a lead|\bnamesake\b|^DOUBTFUL|^[Pp]robably not (his|hers|her|this)|\bnot this (man|woman|person|James|John|Thomas|William)\b|\(another man;|[Pp]ossibly this (man|woman)|POSSIBLY this|probably another (child|man|woman)|^Burial of a child of .* not this man/;
function heading(head) {
  let h = head;
  if (RULED.test(h)) { const i = h.indexOf(': '); if (i > 0 && i < 60) h = h.slice(i + 2); }
  if (h.length > 92) {
    const stop = h.slice(24).search(/[:;]\s|\s\(/); if (stop >= 0 && stop + 24 <= 110) h = h.slice(0, stop + 24);
    if (h.length > 110) { const c = h.lastIndexOf(', ', 100); h = c > 34 ? h.slice(0, c) : h.slice(0, h.lastIndexOf(' ', 96)) + ' …'; }
  }
  if ((h.match(/"/g) || []).length % 2) h = h.replace(/[\s.,…]*$/, '') + ' …"'; // a quotation cut short
  return cap1(h.trim());
}
const R = [], byFile = {}, byPerson = {}, byName = {};
(function catalogue() {
  T.ids.forEach(id => {
    let before = null;
    arr(P[id].media).forEach(m => {
      let r = byFile[m.file];
      if (!r) { r = byFile[m.file] = { f: m.file, caps: {}, people: [], from: null }; R.push(r); byName[base(m.file)] = r; }
      if (!r.people.includes(id)) { r.people.push(id); (byPerson[id] = byPerson[id] || []).push(r); }
      r.caps[id] = m.title || base(m.file);
      if (!r.title || (/^(his|her|the same|same)\b/i.test(r.title) && !/^(his|her|the same|same)\b/i.test(r.caps[id]))) r.title = r.caps[id];
      if (!r.from && before && /^(the same|same)\b|^close-up of the same|^second page|^last page/i.test(r.caps[id])) r.from = before;
      before = r;
    });
  });
  // pictures kept with a couple rather than with either of them
  Object.values(F).forEach(f => arr(f.media).concat(...arr(f.events).map(e => arr(e.media))).forEach(m => {
    const ps = [f.husb, f.wife].filter(x => P[x]); if (!m.file || !ps.length) return;
    let r = byFile[m.file]; if (!r) { r = byFile[m.file] = { f: m.file, caps: {}, people: [], from: null, title: m.title || base(m.file) }; R.push(r); byName[base(m.file)] = r; }
    ps.forEach(id => { if (!r.people.includes(id)) { r.people.push(id); (byPerson[id] = byPerson[id] || []).push(r); r.caps[id] = m.title || r.title; } });
  }));
  R.forEach(r => { let x = r, k = 0; while (x.from && k++ < 40) x = x.from; r.root = x; (x.pages = x.pages || [x]).includes(r) || x.pages.push(r); });
  R.forEach(r => {
    const [head, src] = split(r.title); r.head = head; r.src = src; r.ruled = RULED.test(head) || UNPROVED.test(r.title);
    r.year = dated(r); r.sz = SZ[r.f] && SZ[r.f][0] ? SZ[r.f] : null;
    let best = 'other', at = 1e9; KINDS.forEach(([k, , re]) => { const m = re.exec(head); if (m && m.index < at && (k !== 'photo' || m.index < 60)) { at = m.index; best = k; } });
    if (NEWS.test(r.title) && best !== 'photo') best = 'news';
    if (/^media\/photos\//.test(r.f) && !/letter|telegram|envelope|sticky|note|page|contents|certificate|signature/i.test(head)) best = 'photo';
    r.kind = best; r.head = tidy(head) || head; r.short = heading(r.head);
    if (best === 'photo') { const own = [...new Set(r.short.match(/\b(1[6-9]\d\d|20[012]\d)\b/g) || [])]; if (own.length === 1 && !/reading|gravestone|tombstone|\bborn\b/i.test(r.short)) r.year = +own[0]; } // the year of the picture, not of the house in it
  });
  R.forEach(r => { // a further page goes with the record it continues
    if (r.root === r) return;
    if (!r.year) r.year = r.root.year; if (!/^(will|land|marriage|birth|death|census|news)$/.test(r.kind) || /^(the )?same\b/i.test(r.head)) r.kind = r.root.kind;
    if (/^(the )?same\b/i.test(r.short) || r.short.length < 14) r.short = r.root.short + ' (continued)';
  });
  R.forEach(r => { r.text = loose([...new Set(Object.values(r.caps)), ...r.people.map(id => P[id].name), KIND_NAME[r.kind]].join(' ')); r.typed = null; });
  R.sort((a, b) => (a.root.year || a.year || 9999) - (b.root.year || b.year || 9999));
})();

// a record's own words, ready for the search: made ready in idle moments, or when a search first needs them
const wordsOf = r => r.words !== undefined ? r.words : (r.words = r.typed ? ' ' + (r.typed.t + ' ' + r.typed.s).split(/[\s\-\u2014]+/).map(w => bare(w) + ' ' + spelt(w)).join(' ') + ' ' : '');
const idle = window.requestIdleCallback || (f => setTimeout(() => { const t = performance.now(); f({ timeRemaining: () => 12 - (performance.now() - t) }); }, 60));
// The typed wording (3 MB) comes after the tree itself is up, or at once when a record, a story or the Records page is opened
let words = null;
function needWords() {
  return words = words || new Promise(done => {
    const failed = () => { words = null; done(false); };
    const come = () => {
      const X = window.TREE_RECORD_TEXT || {}; R.forEach(r => { r.typed = X[r.f] || null; delete r.words; });
      let i = 0; const some = d => { while (i < R.length && d.timeRemaining() > 3) wordsOf(R[i++]); if (i < R.length) idle(some); }; idle(some);
      if (st && st.page && query) fill(); if (rec) { setNotes(notes); fillSide(); } if (st && st.story && window.__stories) window.__stories.again(); done(true);
    };
    if (window.TreeWords) { window.TreeWords().then(come, failed); return; }
    const s = document.createElement('script'); s.src = 'records-text.js'; s.onerror = failed; s.onload = come; document.head.append(s);
  });
}
const soon = () => setTimeout(() => idle(() => needWords()), 4000);
if (document.readyState === 'complete') soon(); else addEventListener('load', soon);

/* ---------- the two layers, and the browser's Back button ----------
   st: null (nothing open) or {view: "stories" or "towns" (shelf.js) with its town, story: whose story is open (story.js),
   page: is the Records page open, f: the record in
   the reader}; the reader lies over the Records page, that over the story, and that over the view. Every state is
   kept in the browser's history, so Back closes the reader, then the page, and from a person opened out of a record
   goes back to that record. */
let st = null, who = null, list = [], back = null, held = 0, seen = ''; // held: how far down the Records page was left, and with which filter
const pageEl = document.createElement('section'), readEl = document.createElement('section');
pageEl.id = 'records'; readEl.id = 'reader';
[pageEl, readEl].forEach(e => { e.hidden = true; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); });
pageEl.setAttribute('aria-labelledby', 'recTitle'); readEl.setAttribute('aria-labelledby', 'rdTitle');
document.body.append(pageEl, readEl);
function urlFor(s) {
  const u = new URL(location.href), q = u.searchParams;
  if (s && s.page) q.set('records', '1'); else q.delete('records');
  if (s && s.f) q.set('rec', base(s.f)); else q.delete('rec');
  if (s && s.story) q.set('story', s.story); else q.delete('story');
  if (s && s.view) q.set('view', s.view); else q.delete('view');
  if (s && s.town) q.set('town', s.town); else q.delete('town');
  if (s && s.view === 'towns' && s.year) q.set('at', s.year); else q.delete('at');
  return u.toString();
}
function put(s, push) {
  try {
    const h = Object.assign({}, history.state || {}); if (push) s.pushed = true; else if (s && h.rec) s.pushed = h.rec.pushed;
    h.rec = s; history[push ? 'pushState' : 'replaceState'](h, '', urlFor(s));
  } catch (err) { /* some browsers limit how often this may be called */ }
}
function show(s) {
  const was = st, SY = window.__stories, SH = window.__shelf; if (was && was.page) held = scroll.scrollTop; st = s && (s.page || s.f || s.story || s.view) ? s : null;
  if (st && !was) { back = document.activeElement; if (window.__front) window.__front.pause(); } if (st && st.view !== 'towns') needWords();
  [readEl, pageEl, SY && SY.el, ...(SH ? Object.values(SH.els) : [])].forEach(e => { if (e && e.contains(document.activeElement)) e.last = document.activeElement; }); // where the keyboard was in the layer being covered
  document.body.classList.toggle('recon', !!st);
  pageEl.hidden = !(st && st.page); readEl.hidden = !(st && st.f); if (SY) SY.el.hidden = !(st && st.story); if (SH) Object.entries(SH.els).forEach(([k, e]) => { e.hidden = !(st && st.view === k); });
  // what is underneath cannot be reached by Tab or a screen reader while a layer is open
  const top = st && (st.f ? readEl : st.page ? pageEl : st.story ? SY.el : SH.els[st.view]);
  [...document.body.children].forEach(e => { if (e.id !== 'toast' && e.tagName !== 'SCRIPT') e.inert = !!top && e !== top; });
  if (st && st.view) SH.open(st.view, st.town, st.year); else if (was && was.view) SH.shut();
  if (st && st.story) SY.open(st.story); else if (was && was.story) SY.shut();
  if (st && st.page && !(was && was.page)) openPage();
  if (st && st.f) openRecord(byFile[st.f]); else if (was && was.f) stopReading(was.f);
  if (top && !top.contains(document.activeElement) && top.last && top.last.isConnected) top.last.focus({ preventScroll: true });
  if (!st && back && back.isConnected) { try { back.focus({ preventScroll: true }); } catch (err) { /* gone */ } }
}
function go(s, push = true) { if (s) put(s, push); show(s); }
let leaving = 0; // a second Esc before the browser has stepped back must not step back twice
function close() { // the top layer
  if (!st || performance.now() - leaving < 600) return;
  if (history.state && history.state.rec && history.state.rec.pushed) { leaving = performance.now(); history.back(); return; }
  const s = Object.assign({}, st, st.f ? { f: null } : st.page ? { page: false } : st.story ? { story: null } : st.town ? { town: null } : { view: null }), ok = s.view || s.story || s.page ? s : null; put(ok, false); show(ok);
}
function toPerson(id) {
  show(null);
  if (T.focusId === id) { try { history.pushState({ p: id, n: (history.state || {}).n || 0 }, '', urlFor(null)); } catch (err) { /* ignore */ } }
  T.focusPerson(id);
}
window.__records = {
  note(more) { if (st) { Object.assign(st, more); put(st, false); } }, // something about the open layer to keep in the address
  R, byPerson, byFile, thumb, get state() { return st; },
  cleanURL: () => urlFor(null),
  // the Back button: true when it was dealt with here
  back(e) {
    leaving = 0;
    const s = e.state || {}, had = !!st, want = s.rec && (s.rec.page || byFile[s.rec.f] || P[s.rec.story] || (window.__shelf && window.__shelf.has(s.rec.view, s.rec.town))) ? s.rec : null;
    if (!had && !want) return false;
    show(want); return !!want || (s.p || null) === T.focusId;
  },
  seek(words) { who = null; kind = null; line = ''; query = words; needWords(); go(Object.assign({}, st, { page: true, f: null })); },
  open(filter) { who = filter || null; if (who) { kind = null; line = ''; query = ''; } go(Object.assign({}, st, { page: true, f: null })); },
  read(f, from) { list = from && from.length ? from : R; go(Object.assign({}, st, { f })); },
  story(id) { if (st && st.story === id && !st.page && !st.f) return; window.__stories.fresh(id); go(Object.assign({}, st, { story: id, page: false, f: null })); }, toPerson, close, byName, go, loose,
  // the three pages of the archive, each a step from the others
  tabs: cur => `<nav class="arc-tabs" aria-label="The archive">${[['stories', 'Stories'], ['records', 'Records'], ['towns', 'Places']].map(([k, n]) => k === cur ? `<h2${k === 'records' ? ' id="recTitle"' : ''}>${n}</h2>` : `<button data-tab="${k}">${n}</button>`).join('')}</nav>`,
  copyLink(what) {
    const u = location.href, done = ok => T.toast(ok ? 'Link copied: ' + what : `Copy this link: <input class="linkbox" value="${esc(u)}" readonly>`, ok ? 3500 : 12000);
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(u).then(() => done(true), () => done(false)); else done(false);
  },
};

/* ---------- 2. the Records page ---------- */
let kind = 'photo', line = '', query = '', newest = false, shown = [], hunt = [];
pageEl.innerHTML = `<header class="rec-bar">${window.__records.tabs('records')}<span id="recCount" role="status"></span>
  <input id="recSearch" type="search" placeholder="Search names, places, words…" autocomplete="off" aria-label="Search the records">
  <select id="recLine" aria-label="Which side of the family"></select>
  <select id="recSort" aria-label="Order"><option value="">Oldest first</option><option value="new">Newest first</option></select>
  <button id="recClose" class="rec-x" aria-label="Close the records" title="Back to the tree (Esc)">×</button></header>
  <div class="rec-kinds" id="recKinds" role="group" aria-label="Kinds of record"></div>
  <div class="rec-years" id="recYears" role="group" aria-label="Jump to a time"></div>
  <div class="rec-scroll" id="recScroll" tabindex="-1"></div>`;
const scroll = $('#recScroll'), sBox = $('#recSearch');
const inLine = r => line === 'direct' ? r.people.some(id => T.direct.has(id)) : r.people.some(id => T.line[id] === line);
const has = r => (!who || (who.recs ? who.recs.has(r.f) : false) || r.people.some(id => who.set.has(id))) && (!line || inLine(r));
function openPage() {
  const L = $('#recLine'), names = Object.entries(T.LINE_NAME).filter(([k]) => T.ids.some(id => T.line[id] === k && T.gen[id] > 1));
  L.innerHTML = `<option value="">Whole family</option><option value="direct">Direct ancestors only</option>` + names.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join('');
  if (line && ![...L.options].some(o => o.value === line)) line = '';
  L.value = line; sBox.value = query; $('#recSort').value = newest ? 'new' : '';
  const now = who ? who.label : ''; fill(); scroll.scrollTop = now === seen ? held : 0; seen = now; (narrow() ? $('#recClose') : sBox).focus({ preventScroll: true });
}
// dated by decade from 1700, by half-century before that
const era = y => !y ? null : y >= 1700 ? Math.floor(y / 10) * 10 : Math.floor(y / 50) * 50;
const eraName = (e, to = e) => { if (e == null) return 'No date in the caption'; const a = Math.min(e, to), b = Math.max(e, to); return a === b && a >= 1700 ? `${a}s` : `${a} to ${b + (b >= 1700 ? 9 : 49)}`; };
function fill() {
  const terms = loose(query.trim()).split(/\s+/).filter(Boolean);
  const pool = R.filter(r => has(r) && terms.every(t => r.text.includes(t) || inWords(wordsOf(r), t))); hunt = terms;
  const n = {}; pool.forEach(r => { n[r.kind] = (n[r.kind] || 0) + 1; if (r.ruled) n.ruled = (n.ruled || 0) + 1; });
  if (kind && !n[kind]) kind = null;
  shown = pool.filter(r => !kind || (kind === 'ruled' ? r.ruled : r.kind === kind));
  // by date; the pages of one record stay together, in order
  const at = new Map(R.map((r, i) => [r, i])), key = r => r.root.year || r.year || 9999, dir = newest ? -1 : 1;
  shown.sort((a, b) => ((a.year || a.root.year ? 0 : 1) - (b.year || b.root.year ? 0 : 1)) || (key(a) - key(b)) * dir || at.get(a.root) - at.get(b.root) || a.root.pages.indexOf(a) - b.root.pages.indexOf(b));
  $('#recCount').textContent = shown.length === R.length ? `${num(R.length)} pictures` : `${num(shown.length)} of ${num(R.length)}`;
  $('#recKinds').innerHTML = (who ? `<button class="rec-who" data-who title="Show everyone's records again">${esc(who.label)} <b>×</b></button>` : '')
    + `<button data-k="" aria-pressed="${!kind}">All <i>${num(pool.length)}</i></button>`
    + KINDS.filter(k => n[k[0]]).map(([k, l]) => `<button data-k="${k}" aria-pressed="${kind === k}">${esc(l)} <i>${num(n[k])}</i></button>`).join('')
    + (n.ruled ? `<button data-k="ruled" aria-pressed="${kind === 'ruled'}" title="Records looked at and set aside: another person of the name, or a link not proved">Not proved, or not ours <i>${num(n.ruled)}</i></button>` : '');
  const few = shown.length <= 30, groups = []; shown.forEach(r => { const e = era(r.root.year || r.year), g = groups[groups.length - 1]; if (g && (few || g.to === e || (e != null && g.e != null && g.r.length < 6))) { g.r.push(r); g.to = e; } else groups.push({ e, to: e, r: [r] }); }); // thin stretches share a heading
  const cw = narrow() ? innerWidth / 2 : 196, cols = Math.max(2, Math.floor((innerWidth - 40) / cw));
  scroll.innerHTML = groups.map(g => `<section class="rec-era" data-e="${g.e}" style="contain-intrinsic-size:auto ${Math.ceil(g.r.length / cols) * 262 + 50}px">${few ? '<h3></h3>' : `<h3>${eraName(g.e, g.to)} <small>${num(g.r.length)}</small></h3>`}<div class="rec-grid">${g.r.map(card).join('')}</div></section>`).join('')
    || `<p class="rec-none">No records match. <button data-clear>Clear the search and filters</button></p>`;
  years(groups);
}
const alt = r => `${KIND_NAME[r.kind]}${r.year ? ', ' + r.year : ''}`;
function card(r) {
  const s = r.sz || [4, 3];
  return `<button class="rec-card" data-f="${esc(r.f)}"><span class="pic"><img loading="lazy" decoding="async" src="${esc(thumb(r.f))}" width="${s[0]}" height="${s[1]}" style="aspect-ratio:${s[0]}/${s[1]}" alt=""></span>`
    + `<span class="y">${r.year || 'undated'} · ${esc(KIND_NAME[r.kind])}</span><span class="t">${esc(r.short)}</span>${found(r)}${r.ruled ? '<span class="no">Not proved, or not ours</span>' : ''}</button>`;
}
// a search word found only in the record's own wording: the words round it
const SURNAMES = new Set(T.ids.map(id => bare(String(P[id].name).split(' ').pop()))); // a family name is looked for as it is typed: Moore is not more
const same1 = t => SURNAMES.has(bare(t)) ? bare(t) : spelt(t);
const inWords = (words, t) => { const s = same1(t); return s.length > 1 && (words.includes(' ' + bare(t)) || (s !== bare(t) || s === spelt(t)) && words.includes(' ' + s + ' ')); }, same = (w, t) => { const s = same1(t); return s.length > 1 && w.split(/[-\u2014]/).some(x => (spelt(x) === s && (s !== bare(t) || s === spelt(t))) || bare(x).startsWith(bare(t))); }; // the word begins as typed, or is the same word in another spelling
const marked = (w, terms) => terms.some(t => same(w, t)) ? `<mark>${esc(w)}</mark>` : esc(w);
function found(r) {
  const only = r.typed ? hunt.filter(t => !r.text.includes(t)) : []; if (!only.length) return '';
  const w = (r.typed.t + ' ' + r.typed.s).split(/\s+/), at = w.map((x, i) => hunt.some(t => same(x, t)) ? i : -1).filter(i => i >= 0); if (!at.length) return '';
  const worth = i => new Set(at.filter(j => j >= i && j < i + 9).flatMap(j => hunt.filter(t => same(w[j], t)))).size, i = at.reduce((b, j) => worth(j) > worth(b) ? j : b, at[0]); // where most of the search words come together
  const a = Math.max(0, i - 6), b = Math.min(w.length, i + 9);
  return `<span class="hit">${a ? '… ' : ''}${w.slice(a, b).map(x => marked(x, hunt)).join(' ')}${b < w.length ? ' …' : ''}</span>`;
}
function years(groups) { // a bar for each stretch of time: how much there is, and a way to jump to it
  const box = $('#recYears'), g = groups.filter(x => x.e != null); box.hidden = g.length < 4; if (box.hidden) { box.innerHTML = ''; return; }
  const top = Math.max(...g.map(x => x.r.length));
  box.innerHTML = g.map((x, i) => `<button data-e="${x.e}" title="${eraName(x.e, x.to)}: ${num(x.r.length)}" aria-label="${eraName(x.e, x.to)}, ${num(x.r.length)}"><i style="height:${Math.max(3, Math.round(27 * x.r.length / top))}px"></i>${x.e % 100 === 0 && !(narrow() && g[i + 1] && g.slice(i + 1, i + 5).some(v => v.e % 100 === 0)) || (i === 0 && !g.slice(1, 5).some(v => v.e % 100 === 0)) ? `<b>${x.e}</b>` : ''}</button>`).join('');
}
$('#recYears').onclick = e => { const b = e.target.closest('[data-e]'), s = b && scroll.querySelector(`.rec-era[data-e="${b.dataset.e}"]`); if (s) s.scrollIntoView({ block: 'start' }); };
scroll.addEventListener('scroll', () => { // the bar shows where you are
  if (scroll.tick) return; scroll.tick = requestAnimationFrame(() => {
    scroll.tick = 0; const y = scroll.scrollTop + 60; let at = null; scroll.querySelectorAll('.rec-era').forEach(s => { if (s.offsetTop <= y) at = s.dataset.e; });
    $('#recYears').querySelectorAll('button').forEach(b => b.classList.toggle('here', b.dataset.e === at));
  });
});
let typing = null;
sBox.oninput = () => { clearTimeout(typing); typing = setTimeout(() => { query = sBox.value; fill(); scroll.scrollTop = 0; }, 160); };
$('#recLine').onchange = e => { line = e.target.value; fill(); scroll.scrollTop = 0; };
$('#recSort').onchange = e => { newest = !!e.target.value; fill(); scroll.scrollTop = 0; };
$('#recClose').onclick = () => close();
$('#recKinds').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.who !== undefined) who = null; else kind = b.dataset.k || null;
  const x = $('#recKinds').scrollLeft; fill(); $('#recKinds').scrollLeft = x; scroll.scrollTop = 0;
  const f = $('#recKinds').querySelector(`[data-k="${kind || ''}"]`); if (f) f.focus({ preventScroll: true });
};
scroll.onclick = e => {
  if (e.target.closest('[data-clear]')) { kind = null; line = ''; query = ''; who = null; openPage(); return; }
  const c = e.target.closest('.rec-card'); if (c) { if (c.querySelector('.hit')) wording = true; window.__records.read(c.dataset.f, shown); }
};

/* ---------- 3. the reader ---------- */
readEl.innerHTML = `<div class="rd-stage" id="rdStage"><div class="rd-pic" id="rdPic"><img id="rdImg" alt="" draggable="false"></div><div class="rd-fail" hidden>This picture could not be loaded.</div></div>
  <div class="rd-top"><span id="rdCount"></span><span class="rd-gap"></span>
    <button data-r="turn" title="Turn (R)" aria-label="Turn a quarter turn">↻</button><button data-r="link" title="Copy a link to this record"><i>Copy </i>link</button>
    <button data-r="text" title="What the record says, typed out (T)" aria-pressed="false" hidden>Read it</button><button data-r="info" title="What this record is, and whose (I)" aria-pressed="true">About</button><button data-r="close" class="rec-x" title="Close (Esc)" aria-label="Close the record">×</button></div>
  <button class="rd-go prev" data-r="prev" title="Previous (←)" aria-label="Previous record">‹</button><button class="rd-go next" data-r="next" title="Next (→)" aria-label="Next record">›</button>
  <div class="rd-zoom"><button data-r="out" aria-label="Zoom out" title="Zoom out (-)">−</button><button data-r="fit" id="rdPct" title="Fit (0)">100%</button><button data-r="in" aria-label="Zoom in" title="Zoom in (+)">+</button></div>
  <div class="rd-cap" id="rdCap"></div><aside class="rd-info" id="rdInfo" tabindex="-1"></aside>`;
const stage = $('#rdStage'), pic = $('#rdPic'), img = $('#rdImg'), info = $('#rdInfo');
let rec = null, W = 1, H = 1, z = 1, x = 0, y = 0, turn = 0, fitted = true, notes = !narrow(), wording = false; // wording: the side shows the record's own words instead of the notes
const across = () => turn % 2 ? H : W, down = () => turn % 2 ? W : H;
const fitZ = () => { // the whole picture; a long column of print or a long strip is fitted to its narrow side, to be read
  const side = narrow() ? 12 : 136, w = stage.clientWidth - side, h = stage.clientHeight - (narrow() ? 12 : 84), all = Math.min(w / across(), h / down());
  return Math.min(down() > across() * 2.2 ? Math.min(w / across(), 1.1, all * 4) : all, 2.5);
};
function place() {
  const sw = stage.clientWidth, sh = stage.clientHeight, w = across() * z, h = down() * z;
  const foot = narrow() ? 6 : 72;
  x = w <= sw ? (sw - w) / 2 : Math.min(12, Math.max(sw - w - 12, x)); y = h <= sh - foot - 6 ? 6 + (sh - foot - 6 - h) / 2 : Math.min(12, Math.max(sh - h - foot, y));
  const t = [``, `translate(${H}px,0) rotate(90deg)`, `translate(${W}px,${H}px) rotate(180deg)`, `translate(0,${W}px) rotate(270deg)`][turn];
  pic.style.transform = `translate(${x}px,${y}px) scale(${z}) ${t}`; $('#rdPct').textContent = Math.round(z * 100) + '%';
}
function fit() { fitted = true; z = fitZ(); x = 0; y = 12; place(); }
function zoom(f, cx = stage.clientWidth / 2, cy = stage.clientHeight / 2) {
  const n = Math.min(8, Math.max(Math.min(fitZ(), 1) * 0.6, z * f)); f = n / z; z = n; x = cx - (cx - x) * f; y = cy - (cy - y) * f; fitted = false; place();
}
function size(w, h) { W = w; H = h; img.style.width = w + 'px'; img.style.height = h + 'px'; }
let ticket = 0;
function openRecord(r) {
  if (!r) return; const mine = ++ticket, same = rec === r; rec = r; if (wording && r.typed) notes = true; setNotes(notes);
  if (!same) {
    turn = 0; readEl.querySelector('.rd-fail').hidden = true; if (r.sz) size(r.sz[0], r.sz[1]);
    img.src = thumb(r.f); img.alt = r.short; fit(); // the small preview at once, the full picture when it has come
    const full = new Image(); full.decoding = 'async';
    full.onload = () => { if (mine !== ticket) return; const w = full.naturalWidth, h = full.naturalHeight; if (w !== W || h !== H) { size(w, h); fit(); } img.src = full.src; };
    full.onerror = () => { if (mine === ticket) readEl.querySelector('.rd-fail').hidden = false; };
    whole(r.f).then(u => { if (mine === ticket) full.src = u; }, full.onerror);
  } else if (fitted) fit();
  const i = list.indexOf(r);
  $('#rdCount').textContent = i >= 0 ? `${num(i + 1)} of ${num(list.length)}` : '';
  readEl.querySelector('.prev').disabled = i <= 0; readEl.querySelector('.next').disabled = i < 0 || i >= list.length - 1;
  fillSide(); $('#rdCap').textContent = r.short + (r.year && !/\b1[5-9]\d\d\b|\b20[012]\d\b/.test(r.short) ? ', ' + r.year : '');
  if (!readEl.contains(document.activeElement)) info.focus({ preventScroll: true });
  if (list[i + 1]) whole(list[i + 1].f).then(u => { new Image().src = u; }, () => {});
}
function stopReading(f) { // back on the Records page: the card just read is in view and has the focus
  ticket++; rec = null; img.removeAttribute('src');
  if (!st || !st.page) return; const c = [...scroll.querySelectorAll('.rec-card')].find(k => k.dataset.f === f); if (c) { c.scrollIntoView({ block: 'nearest' }); c.focus({ preventScroll: true }); }
}
function setNotes(on) {
  notes = on; const t = !!(rec && rec.typed && wording); readEl.classList.toggle('notes', on); readEl.classList.toggle('words', on && t);
  readEl.querySelector('[data-r="info"]').setAttribute('aria-pressed', on && !t);
  const b = readEl.querySelector('[data-r="text"]'); b.hidden = !(rec && rec.typed); b.setAttribute('aria-pressed', on && t);
}
function fillSide() { info.innerHTML = wording && rec.typed ? wordsHTML(rec) : notesHTML(rec); info.scrollTop = 0; const m = wording && info.querySelector('mark'); if (m) m.scrollIntoView({ block: 'center' }); }
function side(which) { // the notes or the wording: a second press puts the side away
  const same = notes && (wording && !!rec.typed) === (which === 'text'); if (!same) { wording = which === 'text'; }
  setNotes(!same); if (!same) fillSide(); if (fitted) fit(); else place();
}
/* the record's own words. [?] marks a doubtful reading, square brackets the typist's remarks */
const HOW = { good: 'nearly every word is sure', fair: 'several words are doubtful', poor: 'hard to read: many words are doubtful' };
function wordsHTML(r) {
  const own = r.root.pages.filter(q => q.typed), i = own.indexOf(r), on = own[i + 1], para = p => `<p>${p.split(/(\s+|\[(?:[^\[\]]|\[[^\[\]]*\])*\])/).map(w => /^\[\?\]$/.test(w) ? '<i class="q" title="a doubtful reading">[?]</i>' : /^\[/.test(w) ? `<i>${esc(w)}</i>` : /\S/.test(w) && hunt.length && st && st.page ? marked(w, hunt) : esc(w)).join('')}</p>`;
  return `<p class="rd-kind">${esc(KIND_NAME[r.kind])}${r.year ? ' · ' + r.year : ''}</p><h2 id="rdTitle">${esc(r.short)}</h2><p class="rd-short">${esc(r.typed.s)}</p>`
    + `<div class="rd-words">${r.typed.t.split(/\n\s*\n/).map(para).join('')}</div>`
    + (on ? `<button class="rd-on" data-f="${esc(on.f)}">Next page of this record ›</button>` : '')
    + `<p class="rd-how">Typed from the picture by computer, in the old spelling; ${HOW[r.typed.q] || HOW.fair}. Check a name or a date against the picture before relying on it. <button data-r="copy">Copy the wording</button></p>`;
}
function step(d) { const i = list.indexOf(rec), n = i >= 0 && list[i + d]; if (n) go(Object.assign({}, st, { f: n.f }), false); }

/* the notes beside a record */
const links = s => esc(s).replace(/https?:\/\/[^\s<>]+?(?=[).,;]*(?:\s|$))/g, u => `<a href="${u}" target="_blank" rel="noopener">${u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 44)}${u.length > 56 ? '…' : ''}</a>`);
function facts(r) { // what the tree has for these people in the year of the record
  if (!r.year || r.ruled) return [];
  const out = [], seen = new Set(), hit = d => { const m = /\b(\d{4})(?:\/(\d\d))?\b/.exec(d || ''); return m && (+m[1] === r.year || (m[2] && +m[1] + 1 === r.year)); };
  const add = (who, e, extra = '') => { const k = who + e.tag + e.date; if (hit(e.date) && !seen.has(k)) { seen.add(k); out.push(`<li><b>${esc(T.EV[e.tag] || 'Event')}${extra}</b> ${esc(T.fmtDate(e.date))}${e.place ? ', ' + esc(T.fmtPlace(e.place)) : ''} <small>${esc(who)}</small></li>`); } };
  r.people.slice(0, 6).forEach(id => {
    arr(P[id].events).forEach(e => add(P[id].name, e));
    arr(P[id].fams).forEach(f => { if (!F[f] || seen.has(f)) return; seen.add(f); arr(F[f].events).forEach(e => { const s = F[f].husb === id ? F[f].wife : F[f].husb; add(P[id].name, e, s && P[s] ? ' ' + esc(P[s].name) + ',' : ''); }); });
  });
  return out.slice(0, 8);
}
function related(r) {
  const score = new Map(), add = (q, n) => { if (q !== r && q.root !== r.root) score.set(q, (score.get(q) || 0) + n); };
  r.people.forEach(id => {
    (byPerson[id] || []).forEach(q => add(q, 5));
    [...T.spouses(id), ...T.parents(id), ...T.children(id)].forEach(k => { (byPerson[k] || []).forEach(q => { if (r.year && q.year && Math.abs(q.year - r.year) <= 12) add(q, 2); }); });
  });
  score.forEach((v, q) => { const d = r.year && q.year ? Math.abs(q.year - r.year) : 30; score.set(q, v + (d <= 1 ? 3 : d <= 10 ? 1.5 : 0) + (q.kind === r.kind ? 1 : 0) - (q.ruled ? 4 : 0) - (q.root !== q ? 1.5 : 0)); });
  return [...score].sort((a, b) => b[1] - a[1]).slice(0, 6).map(q => q[0]);
}
const mini = q => `<button class="rd-mini" data-f="${esc(q.f)}"><img loading="lazy" src="${esc(thumb(q.f))}" alt=""><span><small>${q.year || 'undated'} · ${esc(KIND_NAME[q.kind])}</small>${esc(q.short)}</span></button>`;
function rest(r) { // what the caption says beyond the heading
  const h = plain(r.short), t = plain(cap1(r.head)); if (t === h) return '';
  if (t.length === r.head.length && t.startsWith(h) && /^\s*[:;(]/.test(r.head.slice(r.short.length))) { const s = r.head.slice(r.short.length).replace(/^[\s:;]+/, ''); return cap1(/^\([^()]*\)$/.test(s) ? s.slice(1, -1) : s); }
  return cap1(r.head);
}
function notesHTML(r) {
  const pages = r.root.pages, f = facts(r), rel = related(r);
  const other = [...new Set(Object.values(r.caps))].filter(c => c !== r.title).map(c => tidy(split(c)[0])).filter(c => c !== r.head);
  return `<p class="rd-kind">${esc(KIND_NAME[r.kind])}${r.year ? ' · ' + r.year : ''}</p><h2 id="rdTitle">${esc(r.short)}</h2>`
    + (r.ruled ? '<p class="no">Not proved, or not ours: looked at and set aside.</p>' : '')
    + (r.typed ? `<p class="rd-short">${esc(r.typed.s)}</p><button class="rd-on" data-r="text">Read what it says</button>` : '')
    + (rest(r) ? `<p class="rd-text">${esc(rest(r))}</p>` : '')
    + other.slice(0, 3).map(c => `<p class="rd-text">${esc(cap1(c))}</p>`).join('')
    + `<h3>Filed under</h3><ul class="rd-people">${r.people.slice(0, 12).map(id => `<li><button data-p="${id}" title="Open in the tree"><b>${esc(P[id].name)}</b> <small>${esc(T.lifeLine(id))} · ${esc(T.relLabel(id))}</small></button></li>`).join('')}${r.people.length > 12 ? `<li><small>and ${r.people.length - 12} more</small></li>` : ''}</ul>`
    + (f.length ? `<h3>In the tree for ${r.year}</h3><ul class="rd-facts">${f.join('')}</ul>` : '')
    + (pages.length > 1 ? `<h3>Pages of this record</h3><div class="rd-pages">${pages.map((q, i) => `<button data-f="${esc(q.f)}" ${q === r ? 'aria-current="true"' : ''} title="${esc(q.head)}"><img loading="lazy" src="${esc(thumb(q.f))}" alt="Page ${i + 1}"></button>`).join('')}</div>` : '')
    + (rel.length ? `<h3>Related records</h3>${rel.map(mini).join('')}` : '')
    + (r.src ? `<h3>Source</h3><p class="rd-src">${links(cap1(tidy(r.src)))}</p>` : '');
}
info.onclick = e => {
  const p = e.target.closest('[data-p]'), f = e.target.closest('[data-f]');
  if (p) toPerson(p.dataset.p);
  else if (f) { const q = byFile[f.dataset.f]; if (!list.includes(q)) list = [rec, ...related(rec)].concat(rec.root.pages).filter((v, i, a) => a.indexOf(v) === i); go(Object.assign({}, st, { f: q.f }), false); info.focus({ preventScroll: true }); }
};
function act(k) {
  if (k === 'close') close(); else if (k === 'prev') step(-1); else if (k === 'next') step(1);
  else if (k === 'in') zoom(1.4); else if (k === 'out') zoom(1 / 1.4); else if (k === 'fit') fit();
  else if (k === 'turn') { turn = (turn + 1) % 4; fit(); }
  else if (k === 'info' || (k === 'text' && rec.typed)) side(k);
  else if (k === 'copy') { const t = rec.short + '\n\n' + rec.typed.t; if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(() => T.toast('The wording is copied.', 2500), () => T.toast('This browser would not copy it.', 3500)); }
  else if (k === 'link') window.__records.copyLink('it opens this record.');
}
readEl.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) act(b.dataset.r); });
// wheel: the same way round as in the tree (Solid Edge: forward is out), at the cursor
stage.addEventListener('wheel', e => { e.preventDefault(); const q = stage.getBoundingClientRect(), d = Math.max(-1, Math.min(1, e.deltaY / 100)) * (e.ctrlKey || T.scheme !== 'se' ? -1 : 1); zoom(Math.exp(d * 0.22), e.clientX - q.left, e.clientY - q.top); }, { passive: false });
// drag to move; two fingers to zoom; a swipe across a picture that fits turns to the next record; double-click: closer, or fit
const pts = new Map(); let grab = null, tapT = 0;
stage.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && e.button > 1) return; e.preventDefault(); stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
  grab = { x: e.clientX, y: e.clientY, x0: x, y0: y, two: pts.size > 1, moved: false };
});
stage.addEventListener('pointermove', e => {
  if (!pts.has(e.pointerId) || !grab) return; const was = [...pts.values()]; pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (pts.size === 2) {
    const now = [...pts.values()], d = a => Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) || 1, q = stage.getBoundingClientRect();
    grab.two = true; zoom(d(now) / d(was), (now[0][0] + now[1][0]) / 2 - q.left, (now[0][1] + now[1][1]) / 2 - q.top); return;
  }
  if (grab.two) return;
  if (Math.hypot(e.clientX - grab.x, e.clientY - grab.y) > 4) grab.moved = true;
  x = grab.x0 + e.clientX - grab.x; y = grab.y0 + e.clientY - grab.y; place(); stage.classList.add('drag');
});
const lift = e => {
  if (!pts.delete(e.pointerId) || !grab) return; stage.classList.remove('drag');
  const dx = e.clientX - grab.x, dy = e.clientY - grab.y, q = stage.getBoundingClientRect();
  if (e.type === 'pointerup' && !grab.two) {
    if (e.pointerType === 'touch' && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2 && across() * z <= stage.clientWidth + 1) step(dx < 0 ? 1 : -1);
    else if (!grab.moved) { if (e.timeStamp - tapT < 350) { tapT = 0; if (fitted) zoom(Math.max(2, 1 / z), e.clientX - q.left, e.clientY - q.top); else fit(); } else tapT = e.timeStamp; }
  }
  if (!pts.size) grab = null;
};
stage.addEventListener('pointerup', lift); stage.addEventListener('pointercancel', lift);
new ResizeObserver(() => { if (rec) { if (fitted) fit(); else place(); } }).observe(stage);

// a picture with no small preview shows itself instead
document.addEventListener('error', e => { const im = e.target; if (im.tagName !== 'IMG' || !/^thumbs\//.test(im.getAttribute('src') || '')) return; const r = byName[decodeURIComponent(im.getAttribute('src').slice(7, -4))]; if (r) im.src = T.media(r.f); }, true);

/* ---------- keys: nothing behind an open layer hears them ---------- */
addEventListener('keydown', e => {
  const field = e.target.closest && e.target.closest('input, textarea, select');
  if (!st) {
    if (field || e.ctrlKey || e.metaKey || e.altKey || (e.key !== 'r' && e.key !== 'R') || !$('#help').hidden) return;
    e.preventDefault(); e.stopImmediatePropagation(); window.__records.open(); return;
  }
  e.stopImmediatePropagation();
  if (e.key === 'Escape') { e.preventDefault(); if (field && field.type === 'search' && field.value) { field.value = ''; field.oninput(); } else close(); return; }
  if (field || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!st.f && !st.page && !st.story && e.key === '/') { const b = window.__shelf.els[st.view].querySelector('.sh-q'); e.preventDefault(); b.focus(); b.select(); return; }
  if (!st.f && !st.page) return; // a story: the arrows, Page Down and Space scroll it
  if (!st.f) { if (e.key === '/') { e.preventDefault(); sBox.focus(); sBox.select(); } return; }
  const k = { ArrowLeft: 'prev', ArrowRight: 'next', '+': 'in', '=': 'in', '-': 'out', 0: 'fit', i: 'info', t: 'text', r: 'turn' }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (k) { e.preventDefault(); act(k); }
}, true);

/* ---------- ways in: the top bar, a person's page, an opened family, a link ---------- */
$('#btnRecords').onclick = () => window.__records.open();
document.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; if (b.dataset.tab === 'records') { who = null; go({ page: true }, false); } else go({ view: b.dataset.tab }, false); }); // the tabs are one place, not steps: Back and × leave it
T.on('panel', id => {
  const mine = byPerson[id] || [], body = $('#panelBody');
  body.querySelectorAll('img[data-file]').forEach(im => {
    im.onclick = () => window.__records.read(im.dataset.file, mine);
    im.tabIndex = 0; im.setAttribute('role', 'button'); im.alt = im.alt || (byFile[im.dataset.file] || {}).short || 'Record';
    const cap = im.closest('figure') && im.closest('figure').querySelector('figcaption'), r = byFile[im.dataset.file]; if (cap && r && r.caps[id]) cap.textContent = cap1(tidy(split(r.caps[id])[0])); // the source is in the reader
    im.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); im.onclick(); } };
  });
  const docs = body.querySelector('.docs'); if (!docs || mine.length < 4) return;
  const b = document.createElement('button'); b.className = 'recall'; b.textContent = `See all ${mine.length} by date`;
  b.onclick = () => window.__records.open({ label: P[id].name, set: new Set([id]) }); docs.before(b);
});
document.addEventListener('click', e => {
  if (!e.target.closest('[data-famrec]')) return; const f = T.famPeople(); if (f) window.__records.open({ label: f.label, set: f.set });
});
list = R;
addEventListener('DOMContentLoaded', () => { // a link to a story, the Records page or a record (story.js and the stories have loaded by now)
  const q = new URLSearchParams(location.search), r = byName[q.get('rec') || ''], who = window.__stories && window.__stories.has(q.get('story')) ? q.get('story') : null;
  const v = window.__shelf && window.__shelf.has(q.get('view'), q.get('town')) ? q.get('view') : null;
  if (r || who || v || q.get('records')) { const s = { view: v, town: v === 'towns' ? q.get('town') : null, year: v === 'towns' ? +q.get('at') || null : null, story: who, page: !!q.get('records'), f: r ? r.f : null }; put(s, false); show(s); }
});
})();
