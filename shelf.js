/* Moore Family Tree: the Stories page and the Places page (23 Dec 2026, trial)
   1. Stories: every person with a story as a card, by generation, date, name or number of records
   2. Places: every town the tree can put on a map, sized by how many of the family were there; one town opens to its
      people, what brought them into its records, and the pictures whose captions name it
   3. The years: the bar under that map runs from 1580 to today and shows who was where in one year
   Both lie under the story, the Records page and the reader; records.js looks after the layers, Back and Esc.
   Nothing new is claimed here: people come from the dated facts in the tree, positions from story.js (locate). */
(function () {
'use strict';
const T = window.__tree, RC = window.__records, SY = window.__stories; if (!T || !RC || !SY) return;
const P = T.P, F = T.F, esc = T.esc, Fm = window.TreeFormat, loose = RC.loose;
const arr = x => Array.isArray(x) ? x : x ? [x] : [], num = n => n.toLocaleString('en-US'), narrow = () => innerWidth <= 820 || innerHeight <= 500;
const some = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
const make = (id, label) => { const e = document.createElement('section'); e.id = id; e.className = 'shelf'; e.hidden = true; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', label); document.body.append(e); return e; };
const els = { stories: make('stories', 'Stories'), towns: make('towns', 'Places') };
const lines = () => Object.entries(T.LINE_NAME).filter(([k]) => T.ids.some(id => T.line[id] === k && T.gen[id] > 1));
const lineOptions = v => `<option value="">Whole family</option><option value="direct">Direct ancestors only</option>` + lines().map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join('');
const inLine = (id, v) => !v || (v === 'direct' ? T.direct.has(id) : T.line[id] === v);
const later = fn => { let t = 0; return () => { clearTimeout(t); t = setTimeout(fn, 160); }; };

/* ---------- 1. Stories ---------- */
const S = { kind: 'direct', line: '', q: '', sort: 'gen', root: null };
let books = null;
const bare = t => String(t || '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`#]/g, '').replace(/\s+/g, ' ').trim();
const SERVED = /^(MILI|_MILT)$/;
function gather() {
  if (books) return books;
  return books = T.ids.filter(SY.has).map(id => {
    const p = P[id], recs = (RC.byPerson[id] || []).filter(r => !r.ruled), face = T.portraitOf(id), notes = arr(p.notes);
    const lead = bare(p.narrative ? T.splitNarrative(p.narrative).short || p.narrative.replace(/^#.*$/gm, '') : (window.TREE_STORIES || {})[id]).slice(0, 330);
    const kinds = new Set(['all']); if (p.narrative) kinds.add('written'); if (T.direct.has(id)) kinds.add('direct'); if (face) kinds.add('face');
    if (T.MF.has(id) || notes.some(n => /^NOTABLE:/i.test(n))) kinds.add('note'); if (T.arrival[id] && T.arrival[id].us) kinds.add('came');
    if (arr(p.events).some(e => SERVED.test(e.tag) || (e.tag === 'EVEN' && /militar|service|militia|regiment/i.test(e.type || ''))) || recs.some(r => r.kind === 'war' && r.people.length < 4)) kinds.add('war');
    const own = recs.find(r => r.kind === 'photo' && r.people.length < 3 && /^media\/photos\//.test(r.f) && !/house|gravestone|tombstone|headstone|view\b/i.test(r.short)), pic = face ? face.file : own ? own.f : null; // a face, or a letter: not a page of a register
    return { id, kinds, lead, pic, face: !!face, n: recs.length, y: p.by || T.estYear(id) || 0, text: loose([p.name, lead, ...arr(p.events).map(e => e.place || '')].join(' ')) };
  });
}
const KINDS = [['all', 'Everyone'], ['direct', 'Direct ancestors'], ['written', 'Researched sketches'], ['face', 'With a portrait'], ['note', 'Noteworthy'], ['came', 'Came to America'], ['war', 'Military records']];
els.stories.innerHTML = `<header class="rec-bar">${RC.tabs('stories')}<span class="sh-count" role="status"></span>
  <input type="search" class="sh-q" placeholder="Search names, places, words…" autocomplete="off" aria-label="Search the stories">
  <select class="sh-line" aria-label="Which side of the family"></select>
  <select class="sh-sort" aria-label="Order"><option value="gen">By generation</option><option value="old">Oldest first</option><option value="new">Newest first</option><option value="recs">Most records</option><option value="az">A to Z</option></select>
  <button class="rec-x" data-close aria-label="Close the stories" title="Back to the tree (Esc)">×</button></header>
  <div class="rec-kinds" role="group" aria-label="Which stories"></div><div class="rec-scroll sh-list" tabindex="-1"></div>`;
const s$ = q => els.stories.querySelector(q);
const half = y => !y ? 'No date' : y < 1600 ? 'Before 1600' : `${Math.floor(y / 50) * 50} to ${Math.floor(y / 50) * 50 + 49}`;
function fillStories() {
  const terms = loose(S.q.trim()).split(/\s+/).filter(Boolean), pool = gather().filter(b => inLine(b.id, S.line) && terms.every(t => b.text.includes(t)));
  const n = {}; pool.forEach(b => b.kinds.forEach(k => { n[k] = (n[k] || 0) + 1; })); if (!n[S.kind]) S.kind = 'all';
  const l = pool.filter(b => b.kinds.has(S.kind)), hop = b => T.hop[b.id] || 0, name = b => P[b.id].name.split(' ').filter(w => !/^(Jr|Sr|I+|IV)\.?$/.test(w)).reverse().join(' ');
  const by = { gen: (a, b) => T.gen[a.id] - T.gen[b.id] || T.direct.has(b.id) - T.direct.has(a.id) || hop(a) - hop(b) || a.y - b.y, old: (a, b) => (a.y || 9999) - (b.y || 9999), new: (a, b) => b.y - a.y, recs: (a, b) => b.n - a.n, az: (a, b) => name(a).localeCompare(name(b)) }[S.sort];
  l.sort(by);
  const head = b => S.sort === 'gen' ? T.genLabel(T.gen[b.id]) : S.sort === 'old' || S.sort === 'new' ? half(b.y) : S.sort === 'az' ? (name(b)[0] || '').toUpperCase() : '', groups = [];
  l.forEach(b => { const h = head(b), g = groups[groups.length - 1]; if (g && g.h === h) g.l.push(b); else groups.push({ h, l: [b] }); });
  s$('.sh-count').textContent = l.length === books.length ? `${num(l.length)} stories` : `${num(l.length)} of ${num(books.length)}`; const first = terms.length ? l.filter(b => terms.every(t => loose(P[b.id].name).includes(t))) : [];
  if (first.length && first.length < l.length) { groups.length = 0; groups.push({ h: 'By name', l: first }, { h: 'Named in the story', l: l.filter(b => !first.includes(b)) }); }
  s$('.rec-kinds').innerHTML = KINDS.filter(([k]) => n[k]).map(([k, t]) => `<button data-k="${k}" aria-pressed="${S.kind === k}">${t} <i>${num(n[k])}</i></button>`).join('');
  const cols = Math.max(1, Math.floor((innerWidth - 22) / 358));
  s$('.sh-list').innerHTML = groups.map(g => `<section class="rec-era" style="contain-intrinsic-size:auto ${Math.ceil(g.l.length / cols) * 146 + 50}px">${g.h ? `<h3>${esc(g.h)} <small>${num(g.l.length)}</small></h3>` : '<h3></h3>'}<div class="sh-grid">${g.l.map(book).join('')}</div></section>`).join('')
    || '<p class="rec-none">No stories match. <button data-clear>Clear the search and filters</button></p>';
}
const book = b => `<button class="sh-book" data-story="${b.id}">${b.pic ? `<img loading="lazy" decoding="async" class="${b.face ? 'face' : ''}" src="${esc(RC.thumb(b.pic))}" alt="">` : `<span class="sh-no" aria-hidden="true">${esc(P[b.id].name[0])}</span>`}`
  + `<span><small class="sh-rel">${esc(T.relLabel(b.id).replace(/^./, x => x.toUpperCase()))}</small><b>${esc(P[b.id].name)}</b><small>${esc(Fm.years(P[b.id]))}${b.n ? ` · ${some(b.n, 'record')}` : ''}</small><span class="sh-lead">${esc(b.lead)}</span></span></button>`;
s$('.sh-q').oninput = later(() => { S.q = s$('.sh-q').value; fillStories(); s$('.sh-list').scrollTop = 0; });
s$('.sh-line').onchange = e => { S.line = e.target.value; fillStories(); s$('.sh-list').scrollTop = 0; };
s$('.sh-sort').onchange = e => { S.sort = e.target.value; fillStories(); s$('.sh-list').scrollTop = 0; };
els.stories.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.story) RC.story(b.dataset.story);
  else if (b.dataset.k) { S.kind = b.dataset.k; const x = s$('.rec-kinds').scrollLeft; fillStories(); s$('.rec-kinds').scrollLeft = x; s$('.sh-list').scrollTop = 0; s$(`[data-k="${S.kind}"]`).focus({ preventScroll: true }); }
  else if (b.dataset.clear !== undefined) { Object.assign(S, { kind: 'all', line: '', q: '' }); setStories(); }
});
function setStories() { s$('.sh-line').innerHTML = lineOptions(); s$('.sh-line').value = S.line; s$('.sh-q').value = S.q; s$('.sh-sort').value = S.sort; fillStories(); }

/* ---------- 2. Places ---------- */
const W = { era: '', line: '', q: '', more: 1, year: null };
const ERAS = [['', 'All years'], ['0-1649', 'Before 1650'], ['1650-1749', '1650 to 1749'], ['1750-1799', '1750 to 1799'], ['1800-1849', '1800 to 1849'], ['1850-1899', '1850 to 1899'], ['1900-2100', 'Since 1900']];
const VERB = { BIRT: 'born', CHR: 'baptised', BAPM: 'baptised', MARR: 'married', DEAT: 'died', BURI: 'buried', RESI: 'lived', CENS: 'lived', IMMI: 'arrived', EMIG: 'left', PROB: 'estate settled', WILL: 'made a will', NATU: 'naturalized', EDUC: 'at school', GRAD: 'graduated', OCCU: 'worked', DIV: 'divorced', MILI: 'served', _MILT: 'served', home: 'home', land: 'land', origin: 'came from here', settlement: 'settled', port: 'landed', grave: 'buried', family: 'family place' };
let towns = null, byKey = {}, shown = [], picked = null;
function survey() { // every dated or undated fact with a place that has a position, gathered town by town
  if (towns) return towns;
  const cells = {}, all = [], cell = (a, b) => `${a}|${b}`;
  const put = (id, g, name, tag, y, spot) => {
    const a = Math.round(g.lat / 0.04), b = Math.round(g.lon / 0.04); let t = null;
    for (let i = -1; i < 2 && !t; i++) for (let j = -1; j < 2 && !t; j++) t = (cells[cell(a + i, b + j)] || []).find(x => x.near === g.near && Math.hypot(x.lat - g.lat, (x.lon - g.lon) * Math.cos(g.lat * Math.PI / 180)) < 0.03);
    if (!t) { t = { lat: g.lat, lon: g.lon, near: g.near, names: {}, facts: [], spots: new Set() }; all.push(t); (cells[cell(a, b)] = cells[cell(a, b)] || []).push(t); }
    if (name) t.names[name] = (t.names[name] || 0) + (spot ? 0.1 : 1); t.facts.push({ id, tag, y }); if (spot && spot.desc) t.spots.add(spot);
    if (y && !/^(BURI|PROB|grave|family)$/.test(tag)) (trail[id] = trail[id] || []).push({ t, y, tag });
  };
  const event = (id, e) => { const g = e.place && SY.locate(e.place); if (g) put(id, g, e.place, e.tag, (Fm.parseDate(e.date) || {}).y || 0); };
  T.ids.forEach(id => {
    arr(P[id].events).forEach(e => event(id, e));
    arr(P[id].fams).forEach(f => { if (F[f]) arr(F[f].events).forEach(e => event(id, e)); });
  });
  arr(T.D.places).forEach(pl => { const lat = parseFloat(pl.lat), lon = parseFloat(pl.lon); if (!isFinite(lat) || !isFinite(lon) || pl.type === 'event') return; arr(pl.people).forEach(id => {
    if (!P[id]) return; // the date is the place's own (a cemetery's first burial, a town's founding): theirs only if they were living then
    const y = parseInt(pl.y1, 10) || 0, b = P[id].by || T.estYear(id) || 0, own = pl.type !== 'grave' && y && b && y >= b && y <= (P[id].dy || b + 85);
    put(id, { lat, lon, near: false }, pl.name, own || pl.type === 'grave' ? pl.type : 'family', own ? y : 0, pl);
  }); });
  all.forEach(t => { // named as it is most often written
    const tally = {}, where = {}; Object.entries(t.names).forEach(([n, c]) => { const w = n.replace(/ ?\([^)]*\)/g, ''), s = Fm.placeShort(w); if (!s || /\d/.test(s)) return; tally[s] = (tally[s] || 0) + c; if (!where[s] || c > where[s][1]) where[s] = [w, c]; });
    const best = Object.entries(tally).sort((a, b) => b[1] - a[1])[0]; const whole = Fm.fmtPlace(Object.keys(t.names)[0]), plot = /\b(Sec|T\d+[NS]|R\d+[EW])\b/.test(whole) && whole.replace(/\([^)]*\)/g, '').split(', ').filter(x => !/\d/.test(x)).join(', ').trim(); t.name = best ? best[0] : plot ? `Farm in ${plot}` : whole;
    const full = Fm.fmtPlace(best ? where[t.name][0] : Object.keys(t.names)[0]).split(', '), i = full.indexOf(t.name); t.region = full.slice(i + 1).join(', ');
    t.also = Object.keys(tally).filter(x => x !== t.name).sort((a, b) => tally[b] - tally[a]); t.text = loose([t.name, t.region, ...t.also].join(' '));
    let k = `${t.name} ${t.region}${t.near ? ' area' : ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), n = 2; const k0 = k; while (byKey[k]) k = `${k0}-${n++}`; t.key = k; byKey[k] = t;
  });
  return towns = all;
}

/* The years: who was where. A person stands in a town from a dated fact there (a birth, a census, a marriage, a child
   born) until the next fact somewhere else or their death. Ten years after the last record they are drawn pale; after
   twenty-five without one they are left off the map: nobody is put anywhere by a guess. */
const trail = {}, Y0 = T.YEAR_MIN, Y1 = T.YEAR_MAX, PALE = 10, LOST = 25;
let paths = null, moves = [], news = {};
const alike = (a, b) => a === b || Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180)) < (a.near || b.near ? 0.6 : 0.2); // next door, or a town in its own county: not a move
const lasted = (p, b) => p.dy || (p.dead ? b + 70 : b + 100), alive = (id, y) => { const p = P[id], b = p.by; return !!b && b <= y && y <= lasted(p, b); }; // as the tree's own Timeline has it
function travel() {
  if (paths) return paths; survey(); paths = {}; const kids = [];
  const tell = (y, id, w, place) => { if (y >= Y0) (news[y] = news[y] || []).push({ id, w, place: Fm.placeShort(place) }); };
  Object.values(F).forEach(f => {
    arr(f.children).forEach(c => (trail[c] || []).forEach(x => { if (/^(BIRT|CHR|BAPM)$/.test(x.tag)) [f.husb, f.wife].forEach(q => { if (P[q]) kids.push([q, x]); }); }));
    arr(f.events).forEach(e => { const y = (Fm.parseDate(e.date) || {}).y, a = P[f.husb] ? f.husb : f.wife, b = a === f.husb && P[f.wife] ? f.wife : null; if (e.tag === 'MARR' && y && P[a]) tell(y, b && T.direct.has(b) && !T.direct.has(a) ? b : a, b ? `married ${P[b && T.direct.has(b) && !T.direct.has(a) ? a : b].name}` : 'married', e.place); });
  });
  kids.forEach(([q, x]) => { const b = P[q].by; if (!b || x.y > b + 12) (trail[q] = trail[q] || []).push({ t: x.t, y: x.y, tag: 'KID' }); });
  T.ids.forEach(id => {
    const p = P[id], b = p.by || 0, d = p.dy || 0, g = [];
    [['BIRT', 'was born'], ['DEAT', 'died'], ['IMMI', 'arrived']].forEach(([k, w]) => { const e = arr(p.events).find(x => x.tag === k), y = e && (Fm.parseDate(e.date) || {}).y; if (y) tell(y, id, w, e.place); });
    (trail[id] || []).filter(x => (!b || x.y >= b) && (!d || x.y <= d)).sort((m, n) => m.y - n.y || (m.tag === 'DEAT') - (n.tag === 'DEAT')).forEach(x => { const e = g[g.length - 1]; if (e && e.t === x.t) e.last = x.y; else g.push({ t: x.t, a: x.y, last: x.y }); });
    if (!g.length) return; const z = g[g.length - 1].last, end = d || (p.dead || !b ? z + PALE : Math.min(Y1, b + 100));
    g.forEach((e, i) => { const n = g[i + 1]; e.b = Math.min(n ? n.a - 1 : end, e.last + LOST); if (i && !alike(g[i - 1].t, e.t)) moves.push({ id, from: g[i - 1].t, to: e.t, y: e.a, was: g[i - 1].last }); });
    const l = g.filter(e => e.b >= e.a && e.b >= Y0); if (l.length) paths[id] = l;
  });
  Object.values(news).forEach(l => l.sort((a, b) => T.direct.has(b.id) - T.direct.has(a.id)));
  return paths;
}
const here = (id, y) => { const e = (paths[id] || []).find(x => x.a <= y && y <= x.b); return e ? { t: e.t, last: Math.min(y, e.last), sure: y <= e.last + PALE } : null; };
let now = { on: 0, alive: 0 };
function moment(y) { // the towns of one year, each with the people there
  travel(); const m = new Map(); now = { on: 0, alive: 0 };
  T.ids.forEach(id => { if (!inLine(id, W.line)) return; const h = here(id, y); if (h || alive(id, y)) now.alive++; if (!h) return; now.on++; if (!m.has(h.t)) m.set(h.t, { t: h.t, f: [], n: 0, sure: 0 }); const x = m.get(h.t); x.f.push({ id, tag: 'here', y: h.last, sure: h.sure }); x.n++; if (h.sure) x.sure++; });
  return [...m.values()];
}
function crowd() { // how many stand on the map in each year, for the shape behind the slider
  travel(); const n = new Array(Y1 - Y0 + 2).fill(0); Object.entries(paths).forEach(([id, l]) => { if (inLine(id, W.line)) l.forEach(e => { n[Math.max(e.a, Y0) - Y0]++; n[Math.min(e.b, Y1) - Y0 + 1]--; }); });
  let c = 0; const v = n.slice(0, -1).map(x => c += x), top = Math.max(...v, 1); return `M0 100 ${v.map((x, i) => `L${i} ${(100 - Math.sqrt(x / top) * 96).toFixed(1)}`).join(' ')} L${Y1 - Y0} 100Z`;
}
const era = () => W.era.split('-').map(Number);
const factsOf = t => { const [a, b] = era(); return t.facts.filter(f => (!W.era || (f.y && f.y >= a && f.y <= b)) && inLine(f.id, W.line)); };
els.towns.innerHTML = `<header class="rec-bar">${RC.tabs('towns')}<span class="sh-count" role="status"></span>
  <input type="search" class="sh-q" placeholder="Find a town, county or state…" autocomplete="off" aria-label="Find a place">
  <select class="sh-line" aria-label="Which side of the family"></select>
  <button class="rec-x" data-close aria-label="Close the places" title="Back to the tree (Esc)">×</button></header>
  <div class="rec-kinds" role="group" aria-label="Which years"></div>
  <div class="tw-body"><div class="tw-left"><div class="tw-map" role="region" aria-label="Map of the family’s places"></div><div class="tw-zones" role="group" aria-label="Move the map to"><button data-zone="us">America</button><button data-zone="eu">Europe</button><button data-zone="all">All</button></div><p class="tw-key"></p>
    <div class="yr-bar" role="group" aria-label="One year on the map"><button class="yr-play" data-play aria-pressed="false" aria-label="Play the years">▶</button><output class="yr-now">Pick a year</output>
    <div class="yr-track"><svg viewBox="0 0 ${Y1 - Y0} 100" preserveAspectRatio="none" aria-hidden="true"><path class="yr-all"/><path class="yr-past"/></svg><input type="range" min="${Y0}" max="${Y1}" step="1" value="${Y0}" aria-label="Year"><div class="yr-ticks" aria-hidden="true">${[1600, 1650, 1700, 1750, 1800, 1850, 1900, 1950, 2000].map(y => `<span style="left:${(y - Y0) / (Y1 - Y0) * 100}%">${y}</span>`).join('')}</div></div></div></div><div class="tw-side" tabindex="-1"></div></div>`;
const t$ = q => els.towns.querySelector(q);
let map = null, dots = null, ring = null, night = null, tiles = [];
function fillTowns(fit) {
  fillYear();
  t$('.rec-kinds').innerHTML = ERAS.map(([k, l]) => `<button data-era="${k}" aria-pressed="${!W.year && W.era === k}">${l}</button>`).join('');
  side(); draw(fit); bar();
}
function fillYear() {
  const q = loose(W.q.trim()).split(/\s+/).filter(Boolean); survey();
  shown = (W.year ? moment(W.year) : towns.map(t => { const f = factsOf(t); return { t, f, n: new Set(f.map(x => x.id)).size }; })).filter(x => x.n && q.every(w => x.t.text.includes(w))).sort((a, b) => b.n - a.n || a.t.name.localeCompare(b.t.name));
  t$('.sh-count').textContent = W.year ? `${some(shown.length, 'place')} in ${W.year}` : shown.length === towns.length ? some(towns.length, 'place') : `${num(shown.length)} of ${num(towns.length)}`;
}
const span = f => { const y = f.map(x => x.y).filter(Boolean).sort((a, b) => a - b); return !y.length ? '' : y[0] === y[y.length - 1] ? String(y[0]) : `${y[0]} to ${y[y.length - 1]}`; };
const where = t => [t.region, !t.near ? '' : / county$/i.test(t.name) ? 'town not recorded' : 'position approximate'].filter(Boolean).join(' · ');
function side() {
  const box = t$('.tw-side'); if (picked) { box.innerHTML = townHTML(picked); box.scrollTop = 0; return; }
  if (W.year) { box.innerHTML = yearHTML(W.year); return; }
  const l = shown.slice(0, 120 * W.more);
  box.innerHTML = l.length ? `<ol class="tw-list">${l.map(x => `<li><button data-town="${esc(x.t.key)}"><span><b>${esc(x.t.name)}</b><small>${esc(where(x.t))}</small></span><span class="n">${num(x.n)}<small>${esc(span(x.f))}</small></span></button></li>`).join('')}</ol>${shown.length > l.length ? `<button class="sh-btn" data-more>Show more of the ${num(shown.length)}</button>` : ''}`
    : '<p class="rec-none">No places match. <button data-clear>Clear the search and filters</button></p>';
}
/* one year in words: the family then, what happened to them, and where the direct ancestors were */
const upTo = (l, n, one, more) => l.slice(0, n).map(one).join('') + (l.length > n ? more(l.length - n) : '');
const aged = (id, y) => { const b = Fm.birthOf(P[id]), n = b && y - b.y; return n == null ? '' : n === 0 ? 'born that year' : `age ${b.approx ? 'about ' : ''}${n}`; };
const ageAt = id => aged(id, W.year), link = id => SY.has(id) ? `data-story="${id}" title="Read their story"` : `data-p="${id}" title="Show in the tree"`;
const town = t => [t.name, t.region].filter(Boolean).join(', ');
function yearHTML(y) {
  const at = new Map(); shown.forEach(x => x.f.forEach(f => at.set(f.id, [x.t, f])));
  const world = arr(T.D.context).filter(c => y >= c.year && y <= (c.end_year || c.year)).slice(0, 3), told = (news[y] || []).filter(e => inLine(e.id, W.line));
  const own = T.ids.filter(id => T.direct.has(id) && inLine(id, W.line) && (at.has(id) || alive(id, y))).sort((a, b) => at.has(b) - at.has(a) || T.gen[a] - T.gen[b]);
  const row = id => { const q = at.get(id); return `<li><button ${link(id)}><span><b>${esc(P[id].name)}</b><small>${esc([ageAt(id), q ? town(q[0]) + (q[1].sure ? '' : `, last recorded ${q[1].y}`) : 'place not recorded around then'].filter(Boolean).join(' · '))}</small></span></button></li>`; };
  const spots = shown.slice(0, 40);
  return `<button class="sh-btn" data-era="">‹ All years</button><h2>${y}</h2>
    <p class="tw-sum">${now.alive ? `${some(now.alive, 'person', 'people')} of the ${W.line ? 'chosen side' : 'family'} living, ${now.on ? `${num(now.on)} of them on the map` : 'none of them on the map'}.${now.alive > now.on ? ' The others have no place on record around then.' : ''}` : 'Nobody of the family is recorded this early.'}</p>
    ${world.map(c => `<p class="yr-world"><b>${esc(c.title)}.</b> ${esc(c.text)}</p>`).join('')}
    ${told.length ? `<h3>That year</h3><ul class="yr-news">${upTo(told, 6, e => `<li><button ${link(e.id)}>${esc(P[e.id].name)}</button> ${esc(e.w)}${e.place ? `, ${esc(e.place)}` : ''}</li>`, n => `<li class="and">and ${some(n, 'more birth, marriage or death', 'more births, marriages and deaths')}</li>`)}</ul>` : ''}
    ${own.length ? `<h3>Direct ancestors then <small>${num(own.length)}</small></h3><ul class="tw-people">${own.slice(0, 12).map(row).join('')}</ul>${own.length > 12 ? `<details class="tw-rest"><summary>Show the other ${num(own.length - 12)}</summary><ul class="tw-people">${own.slice(12).map(row).join('')}</ul></details>` : ''}` : ''}
    ${spots.length ? `<h3>Where the family was <small>${some(shown.length, 'place')}</small></h3><ol class="tw-list">${spots.map(x => `<li><button data-town="${esc(x.t.key)}"><span><b>${esc(x.t.name)}</b><small>${esc(where(x.t))}</small></span><span class="n">${num(x.n)}</span></button></li>`).join('')}</ol>` : ''}`;
}
function thenHere(t) { // the people of one town in the chosen year
  const x = shown.find(q => q.t === t), l = x ? x.f.slice().sort((a, b) => T.direct.has(b.id) - T.direct.has(a.id) || (P[a.id].by || 0) - (P[b.id].by || 0)) : [];
  const row = f => `<li><button ${link(f.id)}><span><b>${esc(P[f.id].name)}</b><small>${esc([ageAt(f.id), f.sure ? '' : `last recorded here ${f.y}`].filter(Boolean).join(' · '))}</small></span></button></li>`;
  return `<h3>In ${W.year} <small>${num(l.length)}</small></h3>${l.length ? `<ul class="tw-people">${l.slice(0, 6).map(row).join('')}</ul>${l.length > 6 ? `<details class="tw-rest"><summary>Show the other ${num(l.length - 6)}</summary><ul class="tw-people">${l.slice(6).map(row).join('')}</ul></details>` : ''}` : '<p class="yr-none">Nobody in the tree is placed here around then.</p>'}`;
}
const SAID = { land: 'had land here', home: 'had a home here', settlement: 'settled here', port: 'landed here', origin: 'came from here', family: 'is linked with it', PROB: '– estate settled here', EMIG: 'left from here', BURI: 'was buried here', grave: 'was buried here', BIRT: 'was born here', CHR: 'was baptised here', BAPM: 'was baptised here', EDUC: 'was at school here' };
function thenNow(t, f) { // the first and the latest dated thing the tree has here, and how busy the town was between them
  const l = f.filter(x => x.y).sort((a, b) => a.y - b.y); if (l.length < 2 || l[0].y === l[l.length - 1].y) return '';
  const a = l[0], z = l[l.length - 1], per = {}; l.forEach(x => { const d = Math.floor(x.y / 10) * 10; (per[d] = per[d] || new Set()).add(x.id); });
  const d0 = Math.floor(a.y / 10) * 10, d1 = Math.floor(z.y / 10) * 10, top = Math.max(...Object.values(per).map(s => s.size)), peak = +Object.keys(per).find(d => per[d].size === top), bars = [];
  for (let d = d0; d <= d1; d += 10) { const n = per[d] ? per[d].size : 0; bars.push(`<i data-y="${d}" class="${n ? '' : 'no'}" title="${d}s: ${n ? some(n, 'person', 'people') : 'nobody recorded'}"><b style="height:${n ? Math.max(6, Math.round(n / top * 100)) : 0}%"></b></i>`); }
  const dated = pics.filter(r => r.year), pa = dated[0], pz = dated.length > 1 ? dated[dated.length - 1] : null;
  const card = (h, x, r) => `<div><h4>${h}</h4>${r ? `<button class="tn-pic" data-f="${esc(r.f)}" title="${esc(r.short)}"><img loading="lazy" src="${esc(RC.thumb(r.f))}" alt="${esc(r.short)}"><small>Record of ${r.year}</small></button>` : ''}<p><b>${x.y}</b> <button ${link(x.id)}>${esc(P[x.id].name)}</button> ${esc(SAID[x.tag] || (VERB[x.tag] ? VERB[x.tag] + ' here' : 'is recorded here'))}</p></div>`;
  return `<h3>Then and now</h3><div class="tn">${card('First on record', a, pa)}${card('Latest on record', z, pz)}</div>
    <div class="tn-bars" role="img" aria-label="People recorded here in each ten years, from the ${d0}s to the ${d1}s; most in the ${peak}s, ${some(top, 'person', 'people')}">${bars.join('')}</div><p class="tn-ends"><span>${d0}s</span><span>most in the ${peak}s</span><span>${d1}s</span></p>`;
}
function did(f) { // "born 1857 · lived 1860 to 1880 · buried 1901"
  const m = new Map(); f.slice().sort((a, b) => (a.y || 9999) - (b.y || 9999)).forEach(x => { const v = VERB[x.tag] || 'recorded'; if (!m.has(v)) m.set(v, []); if (x.y) m.get(v).push(x.y); });
  if (m.size > 1) { m.delete('recorded'); m.delete('family place'); } if (m.has('home') && m.has('lived')) m.delete('home');
  return [...m].slice(0, 4).map(([v, y]) => v + (y.length ? ' ' + (y[0] === y[y.length - 1] ? y[0] : /^(lived|worked|at school|served|land|home)$/.test(v) ? `${y[0]} to ${y[y.length - 1]}` : [...new Set(y)].slice(0, 3).join(', ')) : '')).join(' · ');
}
function picturesOf(t, people) { // pictures of these people whose caption names the town
  const names = [t.name, ...t.also.slice(0, 6)].map(loose).filter(n => n.length > 3 && !/ county$/.test(n) || t.near); if (!names.length) return [];
  const re = new RegExp(`(^|[^a-z])(${names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![a-z])`), out = new Set();
  people.forEach(id => (RC.byPerson[id] || []).forEach(r => { if (!r.ruled && re.test(loose(r.caps[id] || r.title))) out.add(r); }));
  return [...out].sort((a, b) => (a.year || 9999) - (b.year || 9999));
}
let pics = [];
function townHTML(t) {
  const f = factsOf(t), per = new Map(); f.forEach(x => { if (!per.has(x.id)) per.set(x.id, []); per.get(x.id).push(x); });
  const first = id => Math.min(...per.get(id).map(x => x.y || 9999)), ids = [...per.keys()].sort((a, b) => first(a) - first(b)), own = ids.filter(id => T.direct.has(id)), rest = ids.filter(id => !T.direct.has(id));
  const count = (re) => new Set(f.filter(x => re.test(x.tag)).map(x => x.id)).size, sums = [[/^BIRT$/, 'born'], [/^MARR$/, 'married'], [/^DEAT$/, 'died'], [/^(BURI|grave)$/, 'buried']].map(([re, w]) => [count(re), w]).filter(x => x[0]).map(([n, w]) => `${num(n)} ${w}`);
  pics = picturesOf(t, ids); const spots = [...t.spots].filter(s => arr(s.people).some(id => per.has(id)));
  const row = id => `<li><button data-${SY.has(id) ? 'story' : 'p'}="${id}" title="${SY.has(id) ? 'Read their story' : 'Show in the tree'}"><span><b>${esc(P[id].name)}</b><small>${esc(did(per.get(id)))}</small></span>${SY.has(id) ? '<i>Story</i>' : ''}</button></li>`;
  const list = (l, h, cap) => l.length ? `<h3>${h} <small>${num(l.length)}</small></h3><ul class="tw-people">${l.slice(0, cap).map(row).join('')}</ul>${l.length > cap ? `<details class="tw-rest"><summary>Show the other ${num(l.length - cap)}</summary><ul class="tw-people">${l.slice(cap).map(row).join('')}</ul></details>` : ''}` : '';
  return `<button class="sh-btn" data-all>‹ All places</button><h2 tabindex="-1">${esc(t.name)}</h2><p class="tw-where">${esc(where(t))}</p>
    <p class="tw-sum">${some(ids.length, 'person', 'people')}${span(f) ? `, ${span(f)}` : ''}${sums.length ? `: ${sums.join(', ')}` : ''}.${W.era || W.line ? ' <button data-wide>Show everyone, all years</button>' : ''}</p>
    <div class="tw-then">${W.year ? thenHere(t) : ''}</div>
    ${thenNow(t, f)}
    ${pics.length ? `<h3>Records that name it <small>${num(pics.length)}</small></h3><div class="tw-pics">${pics.slice(0, 6).map(r => `<button data-f="${esc(r.f)}" title="${esc(r.short)}"><img loading="lazy" src="${esc(RC.thumb(r.f))}" alt="${esc(r.short)}"><small>${r.year || 'undated'}</small></button>`).join('')}</div>${pics.length > 6 ? '<button class="sh-btn" data-pics>See them all</button>' : ''}` : ''}
    ${list(own, 'Direct ancestors', 14)}${list(rest, own.length ? 'Other family' : 'Family', 20)}
    ${spots.length ? `<h3>Farms, homes and graves <small>${num(spots.length)}</small></h3><ul class="tw-spots">${spots.slice(0, 12).map(s => `<li><b>${esc(Fm.fmtPlace(s.name))}</b><small>${esc([s.y1, s.y2].filter((y, i, a) => y && a.indexOf(y) === i).join(' to '))}</small><p>${esc(s.desc.length > 240 ? s.desc.slice(0, 237).replace(/\s\S*$/, '') + '…' : s.desc)}</p></li>`).join('')}</ul>` : ''}`;
}
const tint = k => getComputedStyle(document.body).getPropertyValue('--' + k).trim() || '#888';
function draw(fit) {
  const box = t$('.tw-map');
  SY.lib().then(L => {
    if (els.towns.hidden) return;
    if (!map) {
      box.textContent = ''; box.classList.remove('off'); map = L.map(box, { preferCanvas: true, minZoom: 2, worldCopyJump: true }).setView([42, -60], 3); map.attributionControl.setPrefix(false);
      dots = L.layerGroup().addTo(map); ring = L.layerGroup().addTo(map); fit = true;
    }
    const dark = document.body.classList.contains('night'); if (night !== dark) { night = dark; tiles.forEach(x => x.remove()); tiles = SY.tiles(L, map); }
    if (!W.year) map.invalidateSize(); dots.clearLayers(); if (W.year) trails(L);
    shown.forEach(x => { // largest first, so a small place is never hidden under a big one
      const tally = {}; new Set(x.f.map(v => v.id)).forEach(id => { const k = T.line[id]; tally[k] = (tally[k] || 0) + 1; });
      const c = tint(Object.entries(tally).sort((a, b) => b[1] - a[1])[0][0]); // the side of the family with most people there
      L.circleMarker([x.t.lat, x.t.lon], W.year ? { radius: Math.min(24, 4 + Math.sqrt(x.n) * 1.8), color: c, weight: x.sure ? 1 : 0, fillColor: c, fillOpacity: 0.16 + 0.44 * x.sure / x.n } : { radius: Math.min(22, 3.5 + Math.sqrt(x.n) * 1.5), color: c, weight: x.t.near ? 0 : 1, fillColor: c, fillOpacity: x.t.near ? 0.2 : 0.5 })
        .bindTooltip(`${esc(x.t.name)} · ${some(x.n, 'person', 'people')}`, { direction: 'top', offset: [0, -6] }).on('click', () => pick(x.t.key)).addTo(dots);
    });
    mark(L); if (picked) near(); else if (fit) { if (W.year) { lead = true; keepUp(true); } else frame(L); }
  }, () => { box.classList.add('off'); box.textContent = 'The map needs an internet connection. The list still works.'; });
}
const SPELL = 7; // a move stays on the map this many years
function trails(L) { // who had just moved: from the town of the last record to that of the next, those who went together as one line
  const g = new Map(); moves.forEach(m => { if (m.y > W.year || m.y <= W.year - SPELL || !inLine(m.id, W.line)) return; const k = m.from.key + '>' + m.to.key; if (!g.has(k)) g.set(k, { a: m.from, b: m.to, n: 0, y: m.y, k: T.line[m.id] }); const x = g.get(k); x.n++; x.y = Math.max(x.y, m.y); });
  g.forEach(({ a, b, n, y, k }) => { const dx = b.lon - a.lon, dy = b.lat - a.lat, cx = (a.lon + b.lon) / 2 - dy * 0.16, cy = (a.lat + b.lat) / 2 + Math.abs(dx) * 0.16, pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16, u = 1 - t; pts.push([u * u * a.lat + 2 * u * t * cy + t * t * b.lat, u * u * a.lon + 2 * u * t * cx + t * t * b.lon]); }
    L.polyline(pts, { color: tint(k), weight: Math.min(5, 1 + Math.sqrt(n) * 0.8), opacity: 0.75 * (1 - (W.year - y) / SPELL), interactive: false }).addTo(dots); });
}

/* the bar under the map: the year, its slider and the play button */
let playing = 0, settle = 0;
function bar() {
  const y = W.year, r = t$('.yr-track input'), p = crowd(), on = (y || Y0) - Y0; t$('.yr-all').setAttribute('d', p); const past = t$('.yr-past'); past.setAttribute('d', p); past.style.clipPath = `inset(0 ${100 - on / (Y1 - Y0) * 100}% 0 0)`;
  r.value = y || Y0; r.setAttribute('aria-valuetext', y ? String(y) : 'All years'); t$('.yr-now').textContent = y || 'Pick a year'; t$('.yr-bar').classList.toggle('on', !!y); t$('.tw-key').innerHTML = keyHTML();
}
function toYear(y) { // null: all years again
  const was = W.year; W.year = y ? Math.min(Y1, Math.max(Y0, y)) : null; if (W.year === was) return; if (!W.year) play(false); else if (!was) { W.era = ''; W.more = 1; }
  const box = t$('.tw-side'), top = box.scrollTop, open = !!t$('.tw-side details[open]');
  if (was && W.year) { // from year to year: only what changes is drawn again
    fillYear(); if (picked) t$('.tw-then').innerHTML = thenHere(picked); else { side(); if (open && t$('.tw-side details')) t$('.tw-side details').open = true; box.scrollTop = top; } draw(false); bar();
  } else { fillTowns(false); box.scrollTop = 0; if (W.year) { lead = true; keepUp(true); } }
  clearTimeout(settle); settle = setTimeout(() => { RC.note({ year: W.year }); if (!playing) keepUp(); }, 350); if (playing && W.year % 8 === 0) keepUp();
}
let flying = 0; // the years wait while the map is on its way, or the dots would be drawn out of place
let lead = true; // the map goes with the family until someone moves it by hand
function keepUp(now) { // frame where nearly everyone was; small shifts are left alone, so the map does not fidget
  if (!map || !lead || picked || !W.year || (!now && performance.now() < flying)) return; const L = window.L, w = []; shown.forEach(x => { for (let i = 0; i < Math.min(x.n, 30); i++) w.push(x.t); }); if (!w.length) return;
  const am = w.filter(west), l = am.length > w.length * 0.8 ? am : am.length < w.length * 0.2 ? w.filter(x => !west(x)) : w; // once most have crossed, the few left behind do not hold the map back
  const edge = k => { const v = l.map(t => t[k]).sort((a, b) => a - b); return [v[Math.floor((v.length - 1) * 0.05)], v[Math.ceil((v.length - 1) * 0.95)]]; }, [a, b] = edge('lat'), [c, d] = edge('lon');
  const box = L.latLngBounds([a, c], [b, d]).pad(0.12), z = Math.min(5, map.getBoundsZoom(box)); if (!now && map.getBounds().contains(L.latLngBounds([a, c], [b, d])) && z <= map.getZoom() + 1) return;
  if (still()) map.setView(box.getCenter(), z, { animate: false }); else { flying = performance.now() + 2500; map.once('moveend', () => { flying = 0; if (tiles[1]) tiles[1].redraw(); }); /* no large names left over from the last zoom */ map.flyTo(box.getCenter(), z, { duration: 1.2 }); }
}
function play(on) {
  clearInterval(playing); playing = 0; const b = t$('.yr-play');
  if (on && !T.calm()) { if (!W.year || W.year >= Y1) toYear(Y0); playing = setInterval(() => { if (performance.now() < flying) return; if (els.towns.hidden || W.year >= Y1) play(false); else toYear(W.year + 1); }, 160); }
  b.textContent = playing ? '❚❚' : '▶'; b.setAttribute('aria-pressed', !!playing); b.setAttribute('aria-label', playing ? 'Pause' : 'Play the years');
  b.disabled = T.calm(); b.title = T.calm() ? 'Play is off because this device is set to reduce motion; drag the slider instead' : playing ? 'Pause' : 'Play the years, about six a second';
}
['pointerdown', 'wheel'].forEach(k => t$('.tw-left').addEventListener(k, e => { if (e.target.closest('.tw-map, .tw-zones')) lead = false; }, { passive: true, capture: true }));
t$('.yr-track input').oninput = e => { play(false); toYear(+e.target.value); };
t$('.tw-side').addEventListener('pointerdown', () => { if (playing) play(false); }); // nothing moves away from under a finger
function mark(L) { ring.clearLayers(); if (picked) L.circleMarker([picked.lat, picked.lon], { radius: 26, color: getComputedStyle(document.body).getPropertyValue('--accent').trim(), weight: 2.5, fill: false, interactive: false }).addTo(ring); }
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const near = () => { const z = Math.max(map.getZoom(), picked.near ? 8 : 9); if (still()) map.setView([picked.lat, picked.lon], z); else map.once('moveend', () => { if (tiles[1]) tiles[1].redraw(); }).flyTo([picked.lat, picked.lon], z, { duration: 0.9 }); };
const west = t => t.lon < -30;
function frame(L, zone) { // where most of them were, America or Europe; within it, the stretch that holds nearly everyone
  if (!shown.length) return; const w = [], put = l => l.forEach(x => { for (let i = 0; i < Math.min(x.n, 40); i++) w.push(x.t); }), am = shown.filter(x => west(x.t)), n = l => l.reduce((a, x) => a + x.n, 0);
  zone = zone || (W.q ? 'all' : n(am) > n(shown) * 0.6 ? 'us' : n(am) < n(shown) * 0.4 ? 'eu' : 'all');
  put(zone === 'us' ? am : zone === 'eu' ? shown.filter(x => !west(x.t) && x.t.lon < 45) : shown); if (!w.length) return;
  const cut = W.q || zone === 'all' ? 0 : 0.03, edge = k => { const s = w.map(t => t[k]).sort((a, b) => a - b); return [s[Math.floor((s.length - 1) * cut)], s[Math.ceil((s.length - 1) * (1 - cut))]]; }, [a, b] = edge('lat'), [c, d] = edge('lon');
  map.fitBounds(L.latLngBounds([a, c], [b, d]).pad(0.08), { maxZoom: 9, animate: !still() });
}
function pick(key) { const s = RC.state || {}; RC.go({ view: 'towns', town: key || null, year: W.year }, !(s.town && key)); } // from town to town replaces, so Back returns to the list
els.towns.addEventListener('click', e => {
  const dec = e.target.closest('.tn-bars i'); if (dec) { play(false); toYear(+dec.dataset.y + 5); t$('.tw-then').scrollIntoView({ block: 'nearest' }); return; }
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.play !== undefined) play(!playing); else if (d.town) pick(d.town); else if (d.all !== undefined) RC.close(); else if (d.story) RC.story(d.story); else if (d.p) RC.toPerson(d.p);
  else if (d.f) RC.read(d.f, pics); else if (d.pics !== undefined) RC.open({ label: `${picked.name}: records`, set: new Set(), recs: new Set(pics.map(r => r.f)) });
  else if (d.zone) { if (map) frame(window.L, d.zone); }
  else if (d.more !== undefined) { const y = t$('.tw-side').scrollTop; W.more++; side(); t$('.tw-side').scrollTop = y; }
  else if (d.era !== undefined) { play(false); const y = W.year; W.year = null; W.era = d.era; W.more = 1; fillTowns(!picked); if (y) RC.note({ year: null }); t$(`.rec-kinds [data-era="${d.era}"]`).focus({ preventScroll: true }); }
  else if (d.wide !== undefined) { W.era = ''; W.line = ''; W.year = null; RC.note({ year: null }); setTowns(); }
  else if (d.clear !== undefined) { Object.assign(W, { era: '', line: '', q: '', year: null }); RC.note({ year: null }); setTowns(); }
});
t$('.sh-q').oninput = later(() => { W.q = t$('.sh-q').value; W.more = 1; if (picked) { const v = W.q; pick(null); W.q = v; } fillTowns(true); });
t$('.sh-line').onchange = e => { W.line = e.target.value; W.more = 1; fillTowns(!picked); };
const keyHTML = () => lines().map(([k, n]) => `<span><i style="background:var(--${k})"></i>${esc(n)}</span>`).join('') + (T.ids.filter(id => !T.LINE_NAME[T.line[id]]).length > 50 ? '<span><i style="background:#888"></i>Other family</span>' : '') + (W.year ? '<span>Pale: no record for ten years</span><span>Curves: recent moves</span>' : '<span>Pale: town not known</span>');
function setTowns() { t$('.sh-line').innerHTML = lineOptions(); t$('.sh-line').value = W.line; t$('.sh-q').value = W.q; fillTowns(true); }
let listAt = 0;

/* ---------- opening and closing (called by records.js) ---------- */
let on = null;
window.__shelf = {
  els, survey, books: gather, get shown() { return shown; }, get map() { return map; }, has: (v, town) => !!els[v] && (v !== 'towns' || !town || (survey(), !!byKey[town])),
  open(view, town, year) {
    const fresh = on !== view || S.root !== T.ROOT; if (S.root !== T.ROOT) { books = null; S.root = T.ROOT; if (![...Object.keys(T.LINE_NAME), 'direct', ''].includes(S.line)) S.line = W.line = ''; }
    on = view;
    if (view === 'stories') { if (fresh) { setStories(); if (!els.stories.contains(document.activeElement)) (narrow() ? s$('.sh-list') : s$('.sh-q')).focus({ preventScroll: true }); } return; }
    survey(); const t = byKey[town] || null, moved = t !== picked; if (!picked && t) listAt = t$('.tw-side').scrollTop; const left = picked; picked = t;
    if (fresh) { W.year = +year >= Y0 && +year <= Y1 ? Math.round(+year) : null; if (W.year) W.era = ''; setTowns(); play(false); if (W.year && !t && map) setTimeout(() => { lead = true; keepUp(true); }, 80); if (!t && !narrow()) t$('.sh-q').focus({ preventScroll: true }); }
    else if (moved) { side(); if (map) { mark(window.L); if (t) near(); } if (!t) { t$('.tw-side').scrollTop = listAt; const row = left && t$(`[data-town="${left.key}"]`); if (row && !els.towns.contains(document.activeElement)) row.focus({ preventScroll: true }); if (W.year) keepUp(); } }
    if (!fresh && (+year || null) !== W.year) RC.note({ year: W.year }); /* the year may have been changed since this page was left */ if (moved && t) t$('.tw-side h2').focus({ preventScroll: true }); if (map) setTimeout(() => map && map.invalidateSize(), 60);
  },
  shut() { on = null; picked = null; play(false); }, travel, here: (id, y) => { travel(); return here(id, y); }, toYear, get moves() { return moves; }, get now() { return now; }, get year() { return W.year; }, get playing() { return !!playing; },
};
document.addEventListener('click', e => { if (e.target.closest('.shelf [data-close]')) RC.close(); });
addEventListener('resize', () => { if (map && !els.towns.hidden) map.invalidateSize(); });

/* ---------- ways in: the top bar, the map's own bar, S with nobody open, W ---------- */
document.getElementById('btnStories').onclick = () => RC.go({ view: 'stories' });
const mb = document.createElement('button'); mb.className = 'tw-open'; mb.textContent = 'Every town and its people'; mb.title = 'All the family’s places, each with its people and records (W)'; mb.onclick = () => RC.go({ view: 'towns' });
document.getElementById('mapClose').before(mb);
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || RC.state || !document.getElementById('help').hidden || (e.target.closest && e.target.closest('input, textarea, select'))) return; const k = e.key.toLowerCase();
  if (k === 's' && !(T.focusId && SY.has(T.focusId))) { e.preventDefault(); RC.go({ view: 'stories' }); }
  if (k === 'w') { e.preventDefault(); RC.go({ view: 'towns' }); }
});
})();
