/* Moore Family Tree: illustrated stories (23 Dec 2026, trial)
   A person's life sketch as a page to read: the words as written, each record beside the paragraph it belongs to, a
   map of the places and a timeline that follow the reading. Nothing is written here: the text is the sketch from
   research\narratives (or, without one, the story put together from the records), and the matching is by date, kind
   and names. A record that fits no paragraph goes to "More records" at the end; one marked not proved is left out.
   The layers, the Back button and Esc are looked after by records.js. */
(function () {
'use strict';
const T = window.__tree, RC = window.__records; if (!T || !RC) return;
const P = T.P, F = T.F, D = T.D, esc = T.esc, Fm = window.TreeFormat;
const arr = x => Array.isArray(x) ? x : x ? [x] : [];
const narrow = () => innerWidth <= 1000, still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const plain = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const el = document.createElement('section'); el.id = 'story'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'stTitle');
document.body.append(el);
const $ = s => el.querySelector(s);
const auto = id => (window.TREE_STORIES || {})[id];
const has = id => !!P[id] && !T.alive[id] && !!(P[id].narrative || (auto(id) && (RC.byPerson[id] || []).length));

/* ---------- where a place is ----------
   first the positions researched for the tree's own list of places, then the GeoNames list matched by build_places.ps1;
   by the town, or by its county or wider area when only that is known (drawn as a wide, soft circle) */
const ST = { AL: 'alabama', AR: 'arkansas', AZ: 'arizona', CA: 'california', CO: 'colorado', CT: 'connecticut', DE: 'delaware', FL: 'florida', GA: 'georgia', IA: 'iowa', ID: 'idaho', IL: 'illinois', IN: 'indiana', KS: 'kansas', KY: 'kentucky', LA: 'louisiana', MA: 'massachusetts', MD: 'maryland', ME: 'maine', MI: 'michigan', MN: 'minnesota', MO: 'missouri', MS: 'mississippi', MT: 'montana', NC: 'north carolina', ND: 'north dakota', NE: 'nebraska', NH: 'new hampshire', NJ: 'new jersey', NM: 'new mexico', NV: 'nevada', NY: 'new york', OH: 'ohio', OK: 'oklahoma', OR: 'oregon', PA: 'pennsylvania', RI: 'rhode island', SC: 'south carolina', SD: 'south dakota', TN: 'tennessee', TX: 'texas', UT: 'utah', VA: 'virginia', VT: 'vermont', WA: 'washington', WI: 'wisconsin', WV: 'west virginia', WY: 'wyoming' };
const STATES = new Set(Object.values(ST)), LAND = /^(usa|england|germany|france|switzerland|netherlands|the netherlands|holland|scotland|ireland|wales|belgium|denmark|canada|northern ireland)$/;
function parts(s) {
  const p = String(s || '').replace(/\([^)]*\)/g, '').split(/[,;]/).map(x => plain(x).trim().replace(/\bco\.?$/, 'county').replace(/\btwp\.?$/, 'township').replace(/^st\.? /, 'saint ').replace(/ue/g, 'u')).filter(Boolean).map(x => ST[x.toUpperCase()] || x);
  let state = null; if (p[p.length - 1] === 'usa') p.pop(); if (STATES.has(p[p.length - 1]) && p.length > 1) state = p.pop();
  const land = p.find(x => LAND.test(x)) || (p.includes('quebec') || p.includes('ontario') ? 'canada' : null);
  return { state, land, p: p.filter(x => !LAND.test(x)), only: p.length < 2 && STATES.has(p[0]) };
}
const GAZ = {}, CTY = {}, OWN = {}, GEO = window.TREE_PLACE_GEO || {};
const cty = q => q.p.find(x => / county$/.test(x)), geo = name => { const g = GEO[name]; return g ? { lat: g[0], lon: g[1], near: !!g[2] } : null; };
arr(D.places).forEach(pl => {
  const lat = parseFloat(pl.lat), lon = parseFloat(pl.lon); if (!isFinite(lat) || !isFinite(lon)) return;
  const q = parts(pl.name), at = { lat, lon, q }; OWN[pl.name] = OWN[pl.name] || { lat, lon, near: false };
  q.p.forEach(x => { const G = / county$/.test(x) ? CTY : GAZ; (G[x] = G[x] || []).push(at); });
});
const mid = l => { const s = k => l.map(x => x[k]).sort((a, b) => a - b)[l.length >> 1]; return { lat: s('lat'), lon: s('lon') }; };
const found = {};
function locate(name) {
  if (name in found) return found[name]; const q = parts(name), g = geo(name); let r = OWN[name] || (g && !g.near ? g : null);
  if (!r && !q.only) {
    for (const x of q.p) {
      if (/ county$/.test(x)) continue;
      const l = (GAZ[x] || []).filter(a => q.state ? a.q.state === q.state && (!cty(q) || !cty(a.q) || cty(q) === cty(a.q)) : !a.q.state && !(a.q.land && q.land && a.q.land !== q.land) && !/^(notre|saint|church|cathedral)\b/.test(x) && (a.q.p.length < 2 || q.p.length < 2 || a.q.p.some(y => y !== x && q.p.includes(y))));
      if (l.length) { r = Object.assign(mid(l), { near: false }); break; }
    }
    if (!r) r = g;
    if (!r && q.state) for (const x of q.p) if (/ county$/.test(x)) { const l = (CTY[x] || []).filter(a => a.q.state === q.state); if (l.length) r = Object.assign(mid(l), { near: true }); }
  }
  return (found[name] = r);
}

/* ---------- the life in dates ---------- */
const DO = { BIRT: 'Born', CHR: 'Baptised', BAPM: 'Baptised', DEAT: 'Died', BURI: 'Buried', MARR: 'Married', RESI: 'Lived', IMMI: 'Came to America', EMIG: 'Left home', CENS: 'Census', PROB: 'Estate settled', WILL: 'Made a will', NATU: 'Naturalized', GRAD: 'Graduated', EDUC: 'At school', OCCU: 'Work', DIV: 'Divorced', MILI: 'Military service', _MILT: 'Military service' };
const first = n => String(n || '').split(' ')[0];
function life(id) {
  const out = [], add = (e, label, tag = e.tag) => { const d = Fm.parseDate(e.date); if (d) out.push({ y: d.y, m: d.m, d: d.d, approx: d.approx, when: T.fmtDate(e.date), label, tag, place: e.place || '' }); };
  const evs = arr(P[id].events), gone = Fm.deathOf(P[id]);
  evs.forEach(e => { if (e.tag === 'BAPM' && evs.some(x => x.tag === 'CHR' && x.date === e.date)) return; const w = e.val && e.val !== 'Y' ? e.val : '', v = w.length < 60 ? w : w.split(/[;,(]/)[0].trim().slice(0, 60); if (/^(OCCU|EVEN|FACT|EDUC)$/.test(e.tag) && !v && !e.type) return; add(e, e.tag === 'EVEN' ? e.type || v || 'Event' : (DO[e.tag] || T.EV[e.tag] || 'Event') + (v && e.tag !== 'RESI' ? ': ' + v : '')); });
  arr(P[id].fams).forEach(f => {
    if (!F[f]) return; const s = F[f].husb === id ? F[f].wife : F[f].husb;
    arr(F[f].events).forEach(e => add(e, (DO[e.tag] || T.EV[e.tag] || 'Event') + (P[s] ? (e.tag === 'DIV' ? ' from ' : ' ') + P[s].name : '')));
    arr(F[f].children).forEach(c => { const e = P[c] && arr(P[c].events).find(x => x.tag === 'BIRT' && x.date); if (e && (!gone || Fm.parseDate(e.date) && Fm.parseDate(e.date).y <= gone.y + 1)) add(e, `${first(P[c].name)} born`, 'KID'); });
  });
  const rank = { BIRT: 0, CHR: 1, BAPM: 1, DEAT: 8, BURI: 9, PROB: 10 };
  out.sort((a, b) => a.y - b.y || (a.m && b.m ? a.m - b.m || (a.d || 0) - (b.d || 0) : 0) || (rank[a.tag] || 4) - (rank[b.tag] || 4));
  // the same home written down again adds nothing; a long life keeps its turning points
  let at = null; const said = new Set(), l = out.filter(e => { if (/^(EDUC|OCCU)$/.test(e.tag)) { const w = e.label.split(', ')[0]; if (said.has(w)) return false; said.add(w); return true; } if (e.tag !== 'RESI' && e.tag !== 'CENS') { if (e.tag !== 'KID') at = null; return true; } const k = Fm.placeShort(e.place); if (k && k === at) return false; at = k; return true; });
  return l.length > 30 ? l.filter(e => e.tag !== 'KID') : l;
}
function stopsOf(id, L) { // the numbered places, in the order they come in the life
  const S = [], born = Fm.birthOf(P[id]), far = (a, b) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180)) > 0.03;
  const add = (g, name, y) => { let s = S.find(x => !far(x, g) && x.near === g.near) || S.find(x => x.name === name && Math.hypot(x.lat - g.lat, x.lon - g.lon) < 0.5); /* two Lexingtons in two states stay two places */ if (!s) { s = { lat: g.lat, lon: g.lon, near: g.near, name, ys: [], order: S.length }; S.push(s); } if (y) s.ys.push(y); return s; };
  const all = L.filter(e => e.tag !== 'KID').map(e => ({ e, y: e.y, g: e.place && locate(e.place), name: Fm.placeShort(e.place) }));
  arr(T.placesBy[id]).forEach(pl => {     const lat = parseFloat(pl.lat); if (!isFinite(lat) || pl.type === 'event') return; let y = parseInt(pl.y1, 10) || 0;
    if (pl.type === 'grave' || (born && y < born.y) || (P[id].dy && y > P[id].dy)) y = 0; // the date is the place's own (an older house, a cemetery's first burial): on the map, but not a dated step of the way
    const w = String(pl.name).replace(/ \([^)]*\)/g, '');
    all.push({ y, g: { lat, lon: parseFloat(pl.lon), near: false }, name: Fm.placeShort(w), own: 1, also: w.split(',').map(x => x.trim()).filter(x => x.length > 4 && !/\d|\bCo\.?$|County|\bTwp/.test(x) && !STATES.has(plain(x))) });
  });
  all.sort((a, b) => (a.y || 9999) - (b.y || 9999));
  all.forEach(x => { if (x.g && !(x.own && S.some(s => !far(s, x.g)))) { const s = add(x.g, x.name, x.y); s.names = [...new Set([...(s.names || []), x.name, ...(x.also || [])])]; if (x.e) x.e.stop = s; } });
  L.forEach(e => { if (e.tag === 'KID' && e.place) { const g = locate(e.place); if (g) e.stop = S.find(s => !far(s, g)); } });
  L.forEach(e => { if (!e.stop && e.place && !locate(e.place) && !parts(e.place).only) e.stop = S.find(s => s.names.includes(Fm.placeShort(e.place))); });
  S.route = []; all.filter(x => x.y).forEach(x => { const s = x.e ? x.e.stop : x.g && S.find(q => !far(q, x.g)); if (s && s !== S.route[S.route.length - 1]) S.route.push(s); });
  S.lost = new Set(all.filter(x => x.e && x.e.place && !x.e.stop && !parts(x.e.place).only).map(x => x.name)).size;
  return S;
}

/* ---------- the words ---------- */
const BACK = /^(how we know|open questions|still to find|sources?|notes)\b/i;
function chapters(id) {
  const n = P[id].narrative; if (!n) return { lead: '', ch: [{ h: '', b: String(auto(id) || '').split(/\n\n+/) }], end: [], made: true };
  const s = T.splitNarrative(n), ch = [], end = []; let cur = { h: '', b: [] };
  s.rest.replace(/\r/g, '').split(/\n(?=## )/).forEach(sec => {
    const m = /^\s*## +(.*)\n?/.exec(sec), h = m ? m[1].trim() : '', body = (m ? sec.slice(m[0].length) : sec).trim(); if (!body) return;
    if (BACK.test(h)) { end.push({ h, body }); return; }
    // a table or a list stays whole
    cur = { h: /^life$/i.test(h) ? '' : h, b: body.split(/\n\s*\n/).filter(x => x.trim()) }; ch.push(cur);
  });
  return { lead: s.short, ch, end, made: false };
}
const MON = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const DATE = /\b(\d{1,2}) (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,? (\d{4})\b/gi, MY = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,? (\d{4})\b/gi;
function clues(t) { // the dates, years and names a piece of text gives
  const days = new Set(), months = new Set(), ys = new Set(); let m;
  DATE.lastIndex = MY.lastIndex = 0; while ((m = DATE.exec(t))) days.add(`${+m[1]} ${m[2].toLowerCase()} ${m[3]}`); while ((m = MY.exec(t))) months.add(`${m[1].toLowerCase()} ${m[2]}`);
  (t.match(/\b1\d{3}\b|\b20[0-2]\d\b/g) || []).forEach(y => ys.add(+y));
  return { days, months, ys, low: plain(t), words: new Set((plain(t).match(/[a-z]{4,}/g) || [])) };
}
const TALK = { census: /census|household|tax list|assess|living with|aged/, marriage: /marri|wedding|\bwed\b|banns|licen/, birth: /\bborn\b|bapti|birth/, death: /\bdied\b|death|buried|burial|grave|funeral/, news: /obituar|notice|newspaper|paper|funeral|died/, will: /\bwill\b|estate|executor|administ|inventor|heirs|guardian/, land: /deed|\bland\b|acres|bought|sold|patent|farm/, war: /draft|regiment|militia|army|enlist|war\b|pension|served|soldier/, court: /court|petition|bond|sued|oath/, church: /church|meeting|communicant|pastor/, travel: /ship|passport|sailed|passenger|arriv/, papers: /letter|bible|card|note/, photo: /yearbook|school|portrait|photograph|house/, book: /history|book|genealog/, other: /$^/ };
const COMMON = new Set('with from that this page county register record image copy first second third part near year census household also john mary william book right left line lines township probably his her their they were been have into about after before other two three four five jan feb mar apr may june july august september october november december'.split(' '));
function match(id, blocks) { // each record to the paragraph that tells of it
  const own = new Set(plain(P[id].name).split(' ')), txt = P[id].narrative || '', pool = new Map();
  (RC.byPerson[id] || []).forEach(r => pool.set(r.root, r.root));
  (txt.match(/[\w-]+(?=\.(?:jpe?g|png)\b)/gi) || []).forEach(b => { const r = RC.byName[b]; if (r) pool.set(r.root, r.root); }); // pictures the sketch itself cites
  T.spouses(id).forEach(s => (RC.byPerson[s] || []).forEach(r => { if (r.kind === 'marriage' && arr(P[id].fams).some(f => F[f] && (F[f].husb === s || F[f].wife === s) && arr(F[f].events).some(e => e.tag === 'MARR' && (Fm.parseDate(e.date) || {}).y === r.year))) pool.set(r.root, r.root); }));
  const rest = [], face = T.portraitOf(id);
  pool.forEach(r => {
    if (r.ruled || (face && face.file === r.f)) return;
    const c = clues((r.caps[id] || r.title).slice(0, Math.max(r.head.length + 80, 160)).replace(/\b\d{1,2} (nov|dec)\w* 2026/gi, '')); let best = null, top = 0;
    blocks.forEach(b => {
      let s = 0; if ([...c.days].some(d => b.c.days.has(d))) s += 8; else if ([...c.months].some(d => b.c.months.has(d))) s += 5;
      if (r.year && b.c.ys.has(r.year)) s += 4;
      // told without its year: a draft card, or their own will
      if (!s && !b.side && ((/draft/i.test(r.head) && b.c.low.includes('draft')) || (r.kind === 'will' && /^will of/i.test(r.head) && [...own].every(w => plain(r.head).includes(w)) && /\b(his|her) will\b/.test(b.c.low)))) s = 4; if (!s) return;
      if (TALK[r.kind].test(b.c.low)) s += 2; if (r.kind === 'census' && b.c.low.includes(r.year + ' census')) s += 3;
      let w = 0; c.words.forEach(x => { if (!own.has(x) && !COMMON.has(x) && b.c.words.has(x)) w++; }); s += Math.min(4, w); if (b.side) s -= 1;
      if (s > top) { top = s; best = b; }
    });
    if (best && top >= 6) best.r.push({ r, s: top }); else rest.push(r);
  });
  blocks.forEach(b => { b.r.sort((x, y) => y.s - x.s); b.r.splice(3).forEach(x => rest.push(x.r)); b.r = b.r.map(x => x.r).sort((x, y) => (x.year || 0) - (y.year || 0)); });
  return rest.sort((a, b) => (a.year || 9999) - (b.year || 9999));
}
const KEYW = { BIRT: /\bborn\b/, CHR: /bapti/, BAPM: /bapti/, MARR: /marri|wedding/, DEAT: /\bdied\b|death/, BURI: /buried|burial/, KID: /born|child|son|daughter/ };
function place(L, blocks) { // each date of the timeline to its paragraph
  L.forEach(e => {
    let top = 0; const mo = e.m ? MON[e.m - 1] : '', town = plain(Fm.placeShort(e.place));
    blocks.forEach(b => {
      let s = e.d && b.c.days.has(`${e.d} ${mo} ${e.y}`) ? 8 : mo && b.c.months.has(`${mo} ${e.y}`) ? 5 : b.c.ys.has(e.y) ? 3 : 0;
      const k = KEYW[e.tag] && KEYW[e.tag].test(b.c.low); if (!s && !(k && /BIRT|DEAT|MARR/.test(e.tag))) return;
      if (k) s += 2; if (town.length > 3 && b.c.low.includes(town)) s += 2; if (b.side) s -= 1.5; if (s > top && s >= 3) { top = s; e.b = b; }
    });
  });
}

/* ---------- the page ---------- */
const DAY = r => r.sz ? r.sz[0] / r.sz[1] : 1.3;
function figure(r, k = 300) { // a tall column of print shows its top; the whole of it opens in the reader
  const a = DAY(r), box = Math.max(0.78, Math.min(a, 7)), n = r.pages ? r.pages.length : 1;
  return `<figure class="st-fig" style="flex:${box.toFixed(3)} 1 0;max-width:${Math.round(Math.max(k, 110) * box)}px"><button data-f="${esc(r.f)}" title="Open this record" style="aspect-ratio:${box.toFixed(3)}"><img loading="lazy" decoding="async" src="${esc(T.media(r.f))}" alt="${esc(r.short)}">${a < 0.74 ? '<i class="more">See the whole page</i>' : ''}</button>`
    + `<figcaption>${esc(r.short)}${r.year && !r.short.includes(r.year) ? ', ' + r.year : ''}${n > 1 ? ` <small>${n} pages</small>` : ''}${r.typed && k >= 260 ? `<span class="short">${esc(r.typed.s)}</span>` : ''}</figcaption></figure>`;
}
const KIND = { census: 'Census or tax list', birth: 'Birth record', marriage: 'Marriage record', death: 'Death record', news: 'In the newspaper', will: 'Estate papers', land: 'Land record', war: 'Military record', court: 'Court record', church: 'Church record', travel: 'Travel record', papers: 'Family papers', photo: 'Picture', book: 'In print', other: 'Record' };
function recLabel(r, id) { // the caption's first few words, unless they are only a name
  const t = r.short.replace(/^\d{4} /, '').replace(/^["\u201c]/, '').split(/[,:;("\u201d]/)[0].trim(), own = new Set(plain(P[id].name).split(' '));
  const said = plain(t).split(/\W+/).filter(w => w.length > 2 && !own.has(w));
  return t.length < 5 || t.length > 52 || !said.length || !/(^|\s)[a-z]{4}/.test(t) ? KIND[r.kind] : t.replace(/^./, x => x.toUpperCase());
}
const at = {}, keep = () => { const s = $('.st-scroll'); if (now && s) at[now.id] = s.scrollTop; }; // how far down each story was left
let now = null, map = null, layer = null, marks = [], active = null;
function build(id) {
  const c = chapters(id), blocks = [], L = life(id), S = stopsOf(id, L), k = T.kin(id);
  c.ch.forEach((ch, i) => ch.b.forEach(t => { const b = { t, side: i > 0 && !!ch.h, c: clues(t), r: [], ch, i: blocks.length }; if (!/^#/.test(t)) blocks.push(b); ch.x = (ch.x || []).concat(b); }));
  const rest = match(id, blocks); place(L, blocks);
  const face = T.portraitOf(id), all = (RC.byPerson[id] || []).length, evs = L.filter(e => e.y);
  const world = arr(D.context).filter(x => arr(x.applies_to_person_ids).includes(id)).map(x => ({ y: x.year, world: x }));
  // a paragraph with a record but no dated fact of its own: the record stands in the timeline
  const recs = blocks.filter(b => !L.some(e => e.b === b)).flatMap(b => b.r.filter(r => r.year).slice(0, 2).map(r => ({ y: r.year, b, label: recLabel(r, id), tag: 'REC' })));
  const line = [...evs, ...recs, ...world].sort((a, b) => a.y - b.y);
  now = { id, L, S, blocks, line, rest, shown: blocks.flatMap(b => b.r).concat(rest) };
  const fixed = T.HOME_ROOT !== T.ROOT && !c.made && /\byou(rs?)?\b/i.test(P[id].narrative || '') ? `<p class="st-voice">Written for ${esc(first(P[T.HOME_ROOT].name))}: “your” in this story is ${esc(first(P[T.HOME_ROOT].name))}’s, not ${esc(P[T.ROOT].name)}’s.</p>` : '';
  const [fa, mo] = T.fatherMother(id), next = [[fa, 'Father'], [mo, 'Mother'], ...T.spouses(id).map(x => [x, { M: 'Husband', F: 'Wife' }[T.sexOf(x)] || 'Spouse']), ...T.children(id).map(x => [x, { M: 'Son', F: 'Daughter' }[T.sexOf(x)] || 'Child'])].filter(x => has(x[0]) && (P[x[0]].narrative || x[1] === 'Father' || x[1] === 'Mother')).slice(0, 8);
  const cover = x => { const f = T.portraitOf(x); if (f) return RC.thumb(f.file); const r = (RC.byPerson[x] || []).find(q => !q.ruled); return r ? RC.thumb(r.f) : ''; };
  el.innerHTML = `<header class="st-bar"><span class="st-name">${esc(P[id].name)}</span><span class="st-gap"></span><button data-s="tree">Show in the tree</button>${all ? `<button data-s="records">${all === 1 ? '1 record' : `All ${all} records`}</button>` : ''}<button data-s="link" class="st-wide">Copy link</button><button data-s="close" class="rec-x" aria-label="Close the story" title="Back to the tree (Esc)">×</button><i class="st-prog"></i></header>
  <div class="st-scroll" tabindex="-1"><div class="st-hero${face ? ' face' : ''}">${face ? `<button class="st-face" data-f="${esc(face.file)}" title="${esc(face.title)}"><img src="${esc(T.media(face.file))}" alt="${esc(P[id].name)}"></button>` : ''}
    <div><p class="st-rel">${esc(T.relLabel(id).replace(/^./, x => x.toUpperCase()))}</p><h1 id="stTitle">${esc(P[id].name)}</h1><p class="st-dates">${esc(Fm.lifeLine(P[id]))}</p>${c.lead ? `<p class="st-lead${c.lead.length > 560 ? ' long' : ''}">${T.inline(c.lead)}</p>` : ''}${fixed}</div></div>
  <div class="st-cols${S.length || line.length ? '' : ' one'}"><main class="st-main">${c.ch.map(ch => `<section>${ch.h ? `<h2>${T.inline(ch.h)}</h2>` : ''}${(ch.x || []).map(b => `<div class="st-b" ${/^#/.test(b.t) ? '' : `data-b="${b.i}"`}>${T.md(b.t)}${b.r.length ? `<div class="st-figs">${b.r.map(r => figure(r, b.r.length > 1 ? 260 : 340)).join('')}</div>` : ''}</div>`).join('')}</section>`).join('')}
    ${c.made ? '<p class="st-voice">Assembled automatically from the tree’s records.</p>' : ''}
    ${rest.length ? `<section class="st-rest"><h2>${blocks.some(b => b.r.length) ? 'More records' : 'Records'}</h2><div class="st-figs wrap">${rest.slice(0, 12).map(r => figure(r, 130)).join('')}</div>${rest.length > 12 ? `<button class="st-btn" data-s="records">See all ${all} records</button>` : ''}</section>` : ''}
    ${c.end.filter(x => !/^still to find/i.test(x.h)).map(x => `<details class="st-end"><summary>${esc(x.h)}</summary>${T.md(x.body)}</details>`).join('')}
    ${next.length ? `<section class="st-next"><h2>Keep reading</h2><div>${next.map(([x, w]) => { const i = cover(x); return `<button data-story="${x}">${i ? `<img loading="lazy" src="${esc(i)}" alt="">` : '<span class="st-no"></span>'}<span><small>${w}</small><b>${esc(P[x].name)}</b><small>${esc(Fm.years(P[x]))}</small></span></button>`; }).join('')}</div></section>` : ''}</main>
    <aside class="st-side">${S.length ? `<div class="st-map" id="stMap" role="region" aria-label="Map of the places in this story"></div><p class="st-key">${S.some(s => s.near) ? 'Soft circles: somewhere in this area. ' : ''}${S.lost ? `${S.lost} place${S.lost > 1 ? 's' : ''} not on the map yet.` : ''}</p>` : ''}
    ${line.length ? `<ol class="st-line" aria-label="Timeline">${line.map((e, i) => e.world ? `<li class="w"><details><summary><b>${e.y}</b><span>${esc(e.world.title)}</span></summary><p>${esc(e.world.text)}</p></details></li>`
      : `<li><button data-e="${i}"><b>${e.approx ? 'c. ' : ''}${e.y}</b><span>${esc(T.tidy(e.label))}${e.place && e.tag !== 'KID' ? `<small>${e.stop ? `<i>${e.stop.order + 1}</i> ` : ''}${esc(Fm.placeShort(e.place))}</small>` : ''}</span></button></li>`).join('')}</ol>` : ''}</aside></div></div>`;
  weave(id); marks = []; map = null; active = null;
  const sc = $('.st-scroll'); sc.addEventListener('scroll', follow, { passive: true });
  if (S.length) drawMap(S);
}
// the names of close family open their stories; the names of mapped places show them on the map
function weave(id) {
  const kin = [...T.parents(id), ...T.spouses(id), ...T.children(id), ...T.siblings(id)], used = new Set(), mine = plain(P[id].name);
  const wrap = (root, re, make) => {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement.closest('button, a, figure') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT }); let n;
    while ((n = w.nextNode())) { const m = re.exec(n.data); if (!m) continue; const at = m.index + m[1].length, t = n.splitText(at); t.splitText(m[2].length); const b = make(m[2]); t.replaceWith(b); return true; }
    return false;
  };
  const rx = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  el.querySelectorAll('.st-b[data-b]').forEach(d => {
    kin.forEach(x => {
      if (used.has(x) || !P[x]) return; const w = P[x].name.split(' ').filter(q => !/^(Jr|Sr|I+)\.?$/.test(q)); if (w.length < 2) return;
      const names = [...new Set([P[x].name, w.join(' '), `${w[0]} ${w[w.length - 1]}`])].filter(q => plain(q) !== mine && !mine.startsWith(plain(q)));
      if (names.length && wrap(d, new RegExp(`(^|[^\\w])(${names.map(rx).join('|')})(?![\\w])`), t => { const b = document.createElement('button'); b.className = 'st-kin'; b.dataset[has(x) ? 'story' : 'p'] = x; b.textContent = t; b.title = has(x) ? 'Read their story' : 'Show in the tree'; return b; })) used.add(x);
    });
    const b = now.blocks[+d.dataset.b]; b.stops = [];
    now.S.forEach(s => { // only where the words around it say it is a place: people are called Lafayette and Madison too
      const ns = s.names.filter(x => x.length > 3); if (!ns.length) return;
      if (wrap(d, new RegExp(`(\\b(?:[Aa]t|[Ii]n|[Oo]f|[Tt]o|[Ff]rom|[Nn]ear|into|for|through|towards?|around|outside|between|reached|left|by) |(?:Street|Road|Avenue|Place|Church|Hall|Cemetery|County|Township), )(${ns.map(rx).join('|')})(?! [A-Z](?!ounty|ownship))(?![\\w])`), t => { const q = document.createElement('button'); q.className = 'st-plc'; q.dataset.stop = s.order; q.textContent = t; q.title = 'Show on the map'; return q; })) b.stops.push(s);
    });
    if (!b.stops.length) b.stops = [...new Set(now.L.filter(e => e.b === b && e.stop).map(e => e.stop))];
  });
}

/* ---------- the map: the same base map as the tree's own (Esri, Leaflet), so it needs a connection ---------- */
let libP = null;
function lib() {
  if (window.L) return Promise.resolve(window.L);
  return libP = libP || new Promise((ok, no) => {
    const u = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min', c = document.createElement('link'); c.rel = 'stylesheet'; c.href = u + '.css'; document.head.appendChild(c);
    const s = document.createElement('script'); s.src = u + '.js'; s.onload = () => ok(window.L); s.onerror = () => { libP = null; no(); }; document.head.appendChild(s);
  });
}
function tiles(L, m) { // the base map of the present theme
  const base = `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_${document.body.classList.contains('night') ? 'Dark' : 'Light'}_Gray_`;
  return [L.tileLayer(base + 'Base/MapServer/tile/{z}/{y}/{x}', { maxZoom: 14, attribution: '&copy; Esri, HERE, Garmin, OpenStreetMap' + (window.TREE_PLACE_GEO ? '; places: GeoNames' : '') }).addTo(m), L.tileLayer(base + 'Reference/MapServer/tile/{z}/{y}/{x}', { maxZoom: 14 }).addTo(m)];
}
function drawMap(S) {
  const box = $('#stMap'), mine = now;
  lib().then(L => {
    if (now !== mine || !box.isConnected) return;
    map = L.map(box, { scrollWheelZoom: false, zoomControl: true, attributionControl: true, minZoom: 2, zoomSnap: 0.5 }); map.attributionControl.setPrefix(false);
    tiles(L, map);
    if (S.route.length > 1) L.polyline(S.route.map(s => [s.lat, s.lon]), { color: getComputedStyle(document.body).getPropertyValue('--accent').trim(), weight: 1.6, opacity: 0.65, dashArray: '4 5' }).addTo(map);
    marks = S.map(s => {
      const ys = [...new Set(s.ys)], span = ys.length ? (ys[0] === ys[ys.length - 1] ? ys[0] : `${ys[0]}–${ys[ys.length - 1]}`) : '', d = s.near ? 34 : 22;
      return L.marker([s.lat, s.lon], { icon: L.divIcon({ className: 'st-stop' + (s.near ? ' near' : ''), html: String(s.order + 1), iconSize: [d, d] }), keyboard: false, riseOnHover: true }).bindTooltip(`${esc(s.name)}${span ? ' · ' + span : ''}${s.near ? '<br><small>somewhere in this area</small>' : ''}`, { direction: 'top', offset: [0, -10] }).on('click', () => { const e = now.L.find(x => x.stop === s && x.b); if (e) jump(e.b); light([s]); }).addTo(map);
    });
    whole(false); follow();
  }, () => { box.classList.add('off'); box.textContent = 'The map needs an internet connection.'; });
}
const fits = (l, move, z) => { if (!map || !l.length) return; const b = window.L.latLngBounds(l.map(s => [s.lat, s.lon])), o = { padding: [34, 34], maxZoom: z, animate: move && !still(), duration: 0.8 }; if (o.animate) map.flyToBounds(b, o); else map.fitBounds(b, o); };
const whole = move => fits(now.S, move, 9);
function light(l) { // these places stand out; the map moves only when one of them is out of sight or the group is a speck
  marks.forEach((m, i) => { const e = m.getElement(); if (e) { e.classList.toggle('on', l.includes(now.S[i])); m.setZIndexOffset(l.includes(now.S[i]) ? 1000 : 0); } });
  if (!map || !l.length) return; const v = map.getBounds().pad(-0.08), b = window.L.latLngBounds(l.map(s => [s.lat, s.lon]));
  const px = l.length > 1 ? map.latLngToContainerPoint(b.getNorthWest()).distanceTo(map.latLngToContainerPoint(b.getSouthEast())) : 99;
  const at = l.length === 1 && map.latLngToContainerPoint(b.getCenter()), crowd = at && now.S.some(s => s !== l[0] && map.latLngToContainerPoint([s.lat, s.lon]).distanceTo(at) < 24);
  if (!v.contains(b) || px < 40 || (crowd && map.getZoom() < 9)) fits(l, true, crowd ? 10 : 8);
}

/* ---------- reading: the map and the timeline follow the paragraph in front of you ---------- */
let tick = 0;
function follow() {
  if (tick) return; tick = requestAnimationFrame(() => {
    tick = 0; const sc = $('.st-scroll'); if (!sc || !now || el.hidden) return;
    $('.st-prog').style.transform = `scaleX(${sc.scrollTop / Math.max(1, sc.scrollHeight - sc.clientHeight)})`;
    el.classList.toggle('past', sc.scrollTop > 170);
    const y = sc.getBoundingClientRect().top + sc.clientHeight * 0.42; let at = null;
    el.querySelectorAll('.st-b[data-b]').forEach(d => { if (d.getBoundingClientRect().top <= y) at = +d.dataset.b; });
    if (sc.scrollTop < 40) at = null; if (at === active) return; active = at;
    let b = at == null ? null : now.blocks[at]; while (b && b.i && !now.line.some(e => e.b === b)) b = now.blocks[b.i - 1]; // nothing dated here: keep the last
    let seen = null; el.querySelectorAll('.st-line li').forEach((li, i) => { const on = !!b && now.line[i].b === b; li.classList.toggle('on', on); if (on && !seen) seen = li; });
    const ol = $('.st-line'); if (seen && ol) ol.scrollTo(narrow() ? { left: seen.offsetLeft - 30, behavior: still() ? 'auto' : 'smooth' } : { top: seen.offsetTop - ol.clientHeight * 0.3, behavior: still() ? 'auto' : 'smooth' });
    if (!b) { if (map) { light([]); whole(true); } } else if (b.stops.length) light(b.stops);
  });
}
function jump(b) { const d = el.querySelector(`.st-b[data-b="${b.i}"]`), sc = $('.st-scroll'); if (d) sc.scrollTo({ top: sc.scrollTop + d.getBoundingClientRect().top - sc.getBoundingClientRect().top - sc.clientHeight * 0.22, behavior: still() ? 'auto' : 'smooth' }); }

el.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !now) return; const q = b.dataset;
  if (q.f) RC.read(q.f, now.shown.some(r => r.f === q.f) ? now.shown : RC.byPerson[now.id]);
  else if (q.story) RC.story(q.story); else if (q.p) RC.toPerson(q.p);
  else if (q.stop) light([now.S[+q.stop]]);
  else if (q.e) { const v = now.line[+q.e]; if (v.b) jump(v.b); if (v.stop) light([v.stop]); }
  else if (q.s === 'close') RC.close(); else if (q.s === 'tree') RC.toPerson(now.id);
  else if (q.s === 'records') RC.open({ label: P[now.id].name, set: new Set([now.id]) });
  else if (q.s === 'link') RC.copyLink('it opens this story.');
});

/* ---------- ways in ---------- */
window.__stories = {
  el, has, locate, lib, tiles, build: id => { build(id); return now; }, get now() { return now; },
  open(id) { const again = now && now.id === id && el.firstChild; if (!again) { if (now) this.shut(); build(id); } const s = $('.st-scroll'); if (!again && at[id]) s.scrollTop = at[id]; if (!el.contains(document.activeElement)) s.focus({ preventScroll: true }); if (map) setTimeout(() => map && map.invalidateSize(), 60); },
  fresh(id) { delete at[id]; },
  again() { const s = $('.st-scroll'); if (now && s && s.scrollTop < 60) { const id = now.id; this.shut(); delete at[id]; this.open(id); } }, // the typed wording has come: the captions can say what each record is
  shut() { keep(); if (map) map.remove(); map = null; marks = []; now = null; el.innerHTML = ''; },
};
T.on('panel', id => {
  if (!has(id)) return; const row = document.querySelector('#panelBody .ptools'); if (!row) return;
  const n = (RC.byPerson[id] || []).filter(r => !r.ruled).length, b = document.createElement('button');
  b.className = 'st-open'; b.textContent = 'Read the story'; b.title = 'The life sketch as a page, with its records, map and timeline (S)'; b.onclick = () => RC.story(id); row.prepend(b);
});
addEventListener('keydown', e => {
  if ((e.key !== 's' && e.key !== 'S') || e.ctrlKey || e.metaKey || e.altKey || RC.state || !T.focusId || !has(T.focusId) || (e.target.closest && e.target.closest('input, textarea, select'))) return;
  e.preventDefault(); RC.story(T.focusId);
});
})();
