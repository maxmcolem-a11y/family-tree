/* Moore Family Tree — interactive 3D viewer.
   Data comes from data.js (built by tools/build_viewer_data.ps1). */
(function () {
'use strict';
const D = window.TREE_DATA;
// a missing or broken data.js: stop here; the error handler in index.html replaces the loading screen with a message
if (!D || !D.people || !D.families) throw new Error('data.js did not load');
const P = D.people, F = D.families;
const arr = x => x == null ? [] : (Array.isArray(x) ? x : [x]);
const ids = Object.keys(P);
const media = f => window.TreeMediaSrc(f); // locked copy: pictures are decrypted by the loader
// extras.js (map, fly-along, family chart, lifelines, picture export) listens for these
const hooks = {};
const emit = (name, ...a) => arr(hooks[name]).forEach(fn => { try { fn(...a); } catch (err) { console.error(err); } });

/* ---------- relationships ---------- */
function famc(id) { return arr(P[id] && P[id].famc).filter(f => F[f]); }
function fams(id) { return arr(P[id] && P[id].fams).filter(f => F[f]); }
function parents(id) { const o = []; famc(id).forEach(f => { if (F[f].husb && P[F[f].husb]) o.push(F[f].husb); if (F[f].wife && P[F[f].wife]) o.push(F[f].wife); }); return o; }
function fatherMother(id) { const f = famc(id)[0]; return f ? [F[f].husb, F[f].wife].map(x => P[x] ? x : null) : [null, null]; }
function children(id) { const o = []; fams(id).forEach(f => arr(F[f].children).forEach(c => { if (P[c]) o.push(c); })); return o; }
function spouses(id) { const o = []; fams(id).forEach(f => { const s = F[f].husb === id ? F[f].wife : F[f].husb; if (s && P[s]) o.push(s); }); return o; }
function siblings(id) { const s = new Set(); famc(id).forEach(f => arr(F[f].children).forEach(c => { if (c !== id && P[c]) s.add(c); })); return [...s]; }
// Pedigree of a parent link, from the GEDCOM's PEDI under FAMC (data.js keeps only non-birth ones: pedi = {famId: 'adopted'}).
// pediOf(child, parent) is null for a birth link, else 'adopted' (or 'foster', ...), when every family joining the two says so.
function pediOf(c, p) {
  const pd = P[c] && P[c].pedi; if (!pd) return null;
  const fs = famc(c).filter(f => F[f].husb === p || F[f].wife === p);
  return fs.length && fs.every(f => pd[f]) ? pd[fs[0]] : null;
}
const pediTag = (c, p) => { const v = pediOf(c, p); return v ? ` <small class="pedi">${v}</small>` : ''; };

/* ---------- generation, line, direct ancestry ---------- */
// Whose tree is this? Anyone can be the centre ("This is me" on a person's page). Order: ?root=ID in the
// address, then the choice remembered in this browser, then the tree's own root (Maxwell). Changing it later
// recomputes everything below and morphs the tree into the new shape (see setRoot).
const HOME_ROOT = D.root || 'I1';
let savedRoot = null; try { savedRoot = localStorage.getItem('treeRoot'); } catch (err) { /* private window */ }
const urlRoot = new URLSearchParams(location.search).get('root');
let ROOT = [urlRoot, savedRoot, HOME_ROOT].find(x => x && P[x]);
const gen = {}, line = {}, direct = new Set(), frac = {}, from = {}, hop = {}; // hop: steps from the direct line (0 on it)
const GP = {}, SIDE = {}, LINE_NAME = {};
const DEFAULT_LINE_NAME = { moore: "Father's father's line", lasher: "Father's mother's line", mee: "Mother's father's line", nichols: "Mother's mother's line" };
// viewed from the front: father's lines on the left (Lasher behind Moore), mother's on the right (Mee in front of Nichols)
const Q0 = { moore: 135, lasher: 225, mee: 45, nichols: 315, pat: 180, mat: 0, root: 90 }, Q = {};
const SPREAD = 84, SP = {};
const kinCache = {};
let rootUp = new Map();
// Shared ancestors (reached through more than one line): drawn once ("Once"), or once per line ("Per line"), where
// every extra line ends at its own copy (GH) instead of crossing the cone to the main sphere
let REPEAT = false; try { REPEAT = localStorage.getItem('treeRepeat') === '1'; } catch (err) { /* ignore */ }
// a link to a view (see syncURL) may say which: ?shared=line or ?shared=once (not saved in the browser)
const URLQ = new URLSearchParams(location.search);
if (URLQ.get('shared') === 'line') REPEAT = true; else if (URLQ.get('shared') === 'once') REPEAT = false;
const GH = [], ghostLink = {}; // GH: {gid, base, child, gen, line, f}; ghostLink['child>parent'] = gid
const baseOf = x => (x && x.includes('~')) ? x.split('~')[0] : x;
const surnameOf = id => P[id].sur || String(P[id].name || '').replace(/,?\s+(Jr\.?|Sr\.?|II|III|IV)$/i, '').split(' ').pop();
function computeRelations() {
  [gen, line, frac, from, hop, GP, SIDE, SP, kinCache, ghostLink].forEach(o => Object.keys(o).forEach(k => delete o[k]));
  GH.length = 0;
  direct.clear(); Object.assign(LINE_NAME, DEFAULT_LINE_NAME); Object.assign(Q, Q0);
// The four lines used for the layout. Start from the centre person's four grandparents; where a grandparent is
// unknown, split the biggest remaining line one generation further back, until there are four. (Colours do not
// come from these: see BRANCH below, which keeps every family's colour the same whoever is at the centre.)
(function founders() {
  const fm = id => fatherMother(id).filter(Boolean);
  const nAnc = id => { const s = new Set(), q = [id]; while (q.length) { const x = q.pop(); parents(x).forEach(p => { if (!s.has(p)) { s.add(p); q.push(p); } }); } return s.size; };
  const [fa, mo] = fatherMother(ROOT);
  let list = [];
  [[fa, 'pat'], [mo, 'mat']].forEach(([p, side]) => { if (!p) return; const pp = fm(p); if (pp.length) pp.forEach(g => list.push({ id: g, side })); else list.push({ id: p, side }); });
  while (list.length < 4) {
    let best = -1, bc = -1;
    list.forEach((o, i) => { if (fm(o.id).length) { const c = nAnc(o.id); if (c > bc) { bc = c; best = i; } } });
    if (best < 0) break;
    const o = list[best]; list.splice(best, 1, ...fm(o.id).map(g => ({ id: g, side: o.side })));
  }
  ['moore', 'lasher', 'mee', 'nichols'].forEach((slot, i) => {
    const o = list[i]; if (!o) return;
    GP[o.id] = slot; SIDE[slot] = o.side; LINE_NAME[slot] = surnameOf(o.id);
  });
})();

(function walkUp() {
  gen[ROOT] = 0; line[ROOT] = 'root'; direct.add(ROOT);
  const q = [ROOT];
  while (q.length) {
    const id = q.shift();
    const [fa, mo] = fatherMother(id);
    [fa, mo].forEach((pid, i) => {
      if (!pid) return;
      if (direct.has(pid)) {
        // a second (or later) line into someone already placed: in "per line" mode this line gets its own copy
        if (REPEAT && frac[id]) {
          const gid = pid + '~' + (GH.filter(g => g.base === pid).length + 2);
          GH.push({ gid, base: pid, child: id, gen: gen[id] + 1, line: line[id], f: frac[id].f + (i === 0 ? -1 : 1) * frac[id].w / 4 });
          ghostLink[id + '>' + pid] = gid;
        }
        return;
      }
      direct.add(pid); gen[pid] = gen[id] + 1;
      if (GP[pid]) { line[pid] = GP[pid]; frac[pid] = { f: 0.5, w: 1 }; }
      else if (line[id] === 'root') { line[pid] = i === 0 ? 'pat' : 'mat'; }
      else { line[pid] = line[id]; }
      if (frac[id] && !GP[pid]) { const w = frac[id].w / 2; frac[pid] = { f: frac[id].f + (i === 0 ? -w / 2 : w / 2), w }; }
      q.push(pid);
    });
  }
})();

// Cousin marriages (common among the New Paltz Huguenot families) make some people ancestors through several
// lines, at different depths. Each is drawn once, so: put them on the deepest ring they reach and keep every
// couple on one ring (lines then only ever run downward, never sideways or up), and centre them above all their
// descendant lines rather than the first one found (far fewer lines cutting across the cone).
if (!REPEAT) (function sharedAncestors() {
  const dl = [...direct];
  for (let it = 0; it < 80; it++) {
    let changed = false;
    dl.forEach(id => {
      const ps = parents(id).filter(p => direct.has(p));
      ps.forEach(p => { if (gen[p] < gen[id] + 1) { gen[p] = gen[id] + 1; changed = true; } });
      if (ps.length === 2 && gen[ps[0]] !== gen[ps[1]]) { const m = Math.max(gen[ps[0]], gen[ps[1]]); gen[ps[0]] = gen[ps[1]] = m; changed = true; }
    });
    if (!changed) break;
  }
  dl.filter(id => frac[id] && !GP[id]).sort((a, b) => gen[a] - gen[b]).forEach(p => {
    const cand = [];
    children(p).forEach(c => {
      if (!direct.has(c) || !frac[c] || line[c] !== line[p]) return;
      cand.push(frac[c].f + (fatherMother(c)[0] === p ? -1 : 1) * frac[c].w / 4);
    });
    if (cand.length) frac[p].f = cand.reduce((a, b) => a + b, 0) / cand.length; // recompute all, so moves carry up the line
  });
})();

// Each line gets a slice of the circle in proportion to how many ancestors it holds, so a tree that is mostly
// one line (common when you view it as someone else) still spreads out. With four even lines the slices are the
// old fixed quarters: Mee front-right, Moore front-left, Lasher back-left, Nichols back-right.
(function slotArcs() {
  const slots = ['moore', 'lasher', 'mee', 'nichols'].filter(s => SIDE[s]);
  if (!slots.length) return;
  const cnt = {}; slots.forEach(s => { cnt[s] = 0; }); direct.forEach(id => { if (cnt[line[id]] !== undefined) cnt[line[id]]++; });
  const w = s => cnt[s] + 6;
  const tot = slots.reduce((a, s) => a + w(s), 0);
  // the father's lines as one block centred at the back (180°), the mother's lines continuing round to the front (0°)
  const pats = slots.filter(s => SIDE[s] === 'pat'), mats = slots.filter(s => SIDE[s] === 'mat').reverse();
  let a0 = 180 - 180 * pats.reduce((a, s) => a + w(s), 0) / tot;
  [...pats, ...mats].forEach(s => { const span = 360 * w(s) / tot; Q[s] = (a0 + span / 2) % 360; SP[s] = span * 0.93; a0 += span; });
  Q.pat = 180; Q.mat = 0;
})();

(function spreadOut() {
  const q = [...direct].sort((a, b) => gen[a] - gen[b]);
  direct.forEach(d => { hop[d] = 0; });
  while (q.length) {
    const id = q.shift();
    const g = gen[id], ln = line[id];
    const step = (n, dg) => { if (n && P[n] && gen[n] === undefined) { gen[n] = g + dg; line[n] = ln; from[n] = id; hop[n] = hop[id] + 1; q.push(n); } };
    spouses(id).forEach(s => step(s, 0));
    parents(id).forEach(p => step(p, 1));
    children(id).forEach(c => step(c, -1));
  }
  ids.forEach(id => { if (gen[id] === undefined) { gen[id] = 0; line[id] = 'root'; hop[id] = 99; } }); // not connected to this person
})();
  rootUp = upTree(ROOT);
  // Meeting points of cousin marriages: how many lines lead from each ancestor down to the centre person (more than
  // one = an ancestor several times over; drawn with a double outline in Shared: Once)
  MULTI.clear();
  const down = new Map([[ROOT, 1]]);
  const nDown = x => { if (down.has(x)) return down.get(x); down.set(x, 0); let n = 0; children(x).forEach(c => { if (c === ROOT || rootUp.has(c)) n += nDown(c); }); down.set(x, n); return n; };
  rootUp.forEach((v, a) => { if (a !== ROOT) { const n = nDown(a); if (n > 1) MULTI.set(a, n); } });
}
const MULTI = new Map(); // ancestor -> number of lines down to the centre person (only those with two or more)
computeRelations();

/* ---------- how anyone is related to you ---------- */
// ancestors of a person with their distance and the child each was reached through (for drawing the path)
function upTree(id) {
  const m = new Map([[id, { d: 0, via: null }]]), q = [id];
  while (q.length) { const x = q.shift(), d = m.get(x).d; parents(x).forEach(p => { if (!m.has(p)) { m.set(p, { d: d + 1, via: x }); q.push(p); } }); }
  return m;
}
// sex from the file, or else from being listed as husband or wife in a family
function sexOf(id) {
  if (P[id].sex === 'M' || P[id].sex === 'F') return P[id].sex;
  for (const f of fams(id)) { if (F[f].husb === id) return 'M'; if (F[f].wife === id) return 'F'; }
  return '';
}
const ordn = n => n + ((n % 100 >= 11 && n % 100 <= 13) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'));
const greats = n => n <= 0 ? '' : n === 1 ? 'great-' : `${n}× great-`;
function kinName(d1, d2, sx) {
  const w = (m, f, n) => sx === 'M' ? m : sx === 'F' ? f : n;
  if (d2 === 0) return d1 === 1 ? w('father', 'mother', 'parent') : greats(d1 - 2) + 'grand' + w('father', 'mother', 'parent');
  if (d1 === 0) return d2 === 1 ? w('son', 'daughter', 'child') : greats(d2 - 2) + 'grand' + w('son', 'daughter', 'child');
  if (d1 === 1 && d2 === 1) return w('brother', 'sister', 'sibling');
  if (d1 === 1) return greats(d2 - 2) + w('nephew', 'niece', 'nephew or niece');
  if (d2 === 1) return greats(d1 - 2) + w('uncle', 'aunt', 'uncle or aunt');
  const c = Math.min(d1, d2) - 1, r = Math.abs(d1 - d2);
  return `${ordn(c)} cousin` + (r === 0 ? '' : r === 1 ? ' once removed' : r === 2 ? ' twice removed' : ` ${r}× removed`);
}
// Every line by which an ancestor descends to the centre person (cousin marriages give several, at different
// depths): [{depth, via, count}] grouped by depth and by the ancestor's child the line runs through.
function ancestorLines(id) {
  if (id === ROOT || !rootUp.has(id)) return [];
  const out = {}; let n = 0;
  (function walk(x, depth, via) {
    if (n > 500) return;
    if (x === ROOT) { const k = depth + '|' + via; out[k] = out[k] || { depth, via, count: 0 }; out[k].count++; n++; return; }
    children(x).forEach(c => { if (c === ROOT || rootUp.has(c)) walk(c, depth + 1, via || c); });
  })(id, 0, null);
  return Object.values(out).sort((a, b) => a.depth - b.depth || b.count - a.count);
}
// one line of descent from an ancestor to the centre person: through their child `via`, `depth` generations long
// ([id, via, ..., ROOT]), for "Fly this line" on a shared ancestor's page
function linePath(id, via, depth) {
  const walk = (x, left) => {
    if (x === ROOT) return left === 0 ? [ROOT] : null;
    if (left <= 0) return null;
    for (const c of children(x)) { if (c !== ROOT && !rootUp.has(c)) continue; const r = walk(c, left - 1); if (r) return [x, ...r]; }
    return null;
  };
  const rest = walk(via, depth - 1);
  return rest ? [id, ...rest] : null;
}
// {name, a: common ancestor, d1, d2, path:[ROOT ... a ... id], spouseOf}
function kin(id) {
  if (kinCache[id] !== undefined) return kinCache[id];
  kinCache[id] = null; // guard: two in-laws married to each other must not ask each other forever
  let res = null;
  if (id === ROOT) res = { name: 'you', path: [ROOT] };
  else {
    const up = upTree(id); let best = null;
    up.forEach((v, a) => { if (rootUp.has(a)) { const d1 = rootUp.get(a).d, d2 = v.d; if (!best || d1 + d2 < best.d1 + best.d2) best = { a, d1, d2 }; } });
    if (best) {
      const down = []; let x = best.a; while (x && x !== ROOT) { down.push(x); x = rootUp.get(x).via; } // a .. child-of-root
      const mine = []; x = best.a; while (x && x !== id) { x = up.get(x).via; if (x) mine.push(x); }     // .. id
      const downR = down.slice().reverse(); // child-of-root .. a (reverse() would change down in place)
      const path = best.a === id ? [ROOT, ...downR] : [ROOT, ...downR, ...mine];
      // the chain runs parent to child at every step; one adoptive step makes the whole relationship one by adoption
      const adopted = path.some((x, i) => i > 0 && (pediOf(path[i - 1], x) || pediOf(x, path[i - 1])));
      res = { name: kinName(best.d1, best.d2, sexOf(id)) + (adopted ? ' (by adoption)' : ''), a: best.a, d1: best.d1, d2: best.d2, path, adopted };
    } else {
      // not a blood relative: show the nearest blood relative they married
      const sp = spouses(id).map(s => ({ s, k: kin(s) })).filter(o => o.k && o.k.name !== 'you').sort((a, b) => a.k.path.length - b.k.path.length)[0];
      if (sp) res = { name: `${{ M: 'husband', F: 'wife' }[sexOf(id)] || 'spouse'} of your ${sp.k.name}`, spouseOf: sp.s, path: [...sp.k.path, id] };
      else if (spouses(id).includes(ROOT)) res = { name: 'your spouse', path: [ROOT, id] };
      else {
        // a stepchild: their parent married a blood relative (e.g. children of an earlier marriage)
        for (const p of parents(id)) {
          const st = spouses(p).map(s => ({ s, k: kin(s) })).find(o => o.k && !o.k.spouseOf && o.k.name !== 'you');
          if (st) { res = { name: `${{ M: 'stepson', F: 'stepdaughter' }[sexOf(id)] || 'stepchild'} of your ${st.k.name}`, spouseOf: st.s, path: [...st.k.path, p, id] }; break; }
        }
      }
    }
  }
  return (kinCache[id] = res);
}

/* ---------- eras ---------- */
const ERAS = [
  { to: 1700, c: 'e1', label: '1600s' }, { to: 1790, c: 'e2', label: '1700s' }, { to: 1850, c: 'e3', label: 'early 1800s' },
  { to: 1900, c: 'e4', label: 'late 1800s' }, { to: 1930, c: 'e5', label: 'early 1900s' }, { to: 1960, c: 'e6', label: 'mid 1900s' },
  { to: 1990, c: 'e7', label: 'late 1900s' }, { to: 99999, c: 'e8', label: 'today' }];
function estYear(id) { const p = P[id]; return p.by || (p.dy ? p.dy - 60 : 1991 - 29 * gen[id]); }
function era(id) { const y = estYear(id); return ERAS.find(e => y < e.to); }
// the end of "1855–" when no death year is recorded: "?" if they are known to be dead or were born over 110 years ago
const THIS_YEAR = new Date().getFullYear();
function deathMark(p) { return p.dead || (p.by && p.by < THIS_YEAR - 110) ? '?' : ''; }

/* ---------- readable dates and places: one formatter each (format.js), used everywhere ---------- */
const { fmtDate, fmtPlace, placeShort } = window.TreeFormat;
const yearsText = id => window.TreeFormat.years(P[id]); // "c. 1748–1801", "1855–?", "1991–"

/* ---------- arrivals from places ---------- */
const placesBy = {};
arr(D.places).forEach(pl => arr(pl.people).forEach(pid => (placesBy[pid] = placesBy[pid] || []).push(pl)));
const arrival = {};
Object.keys(placesBy).forEach(pid => {
  const list = placesBy[pid];
  const o = list.find(p => p.type === 'origin');
  if (!o) return;
  arrival[pid] = { origin: o, port: list.find(p => p.type === 'port'), settle: list.find(p => p.type === 'settlement') };
});

/* ---------- layout ---------- */
const LAYER = 10;
const Y2D = 2.6; // vertical stretch of the flat view
// your generation and the ones below fan out around the centre; ancestors widen layer by layer above
const radius = g => g > 0 ? 5 + g * 6.6 : 8 + (-g) * 3;
const deg = d => d * Math.PI / 180;
// the inner edge of a relative's band: just outside the direct ring, one step further out per step from the line
const relR = id => radius(gen[id]) * 1.14 + 2.2 * Math.min(Math.max((hop[id] || 1) - 1, 0), 6) + 1.5;
const pos = {}, target = {}, theta = {}, pos3 = {}, pos2 = {};
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function computeLayout() {
  [pos, target, theta].forEach(o => Object.keys(o).forEach(k => delete o[k])); seed = 7;
ids.forEach(id => {
  const g = gen[id], ln = line[id];
  let t = Q[ln] !== undefined ? Q[ln] : 90;
  if (frac[id]) t += (frac[id].f - 0.5) * (SP[ln] || SPREAD);
  if (direct.has(id) && (ln === 'pat' || ln === 'mat' || ln === 'root')) t = Q[ln];
  if (id === ROOT) { pos[id] = { x: 0, z: 0 }; target[id] = pos[id]; theta[id] = 0; return; }
  const r = radius(g) * (direct.has(id) ? 1 : 1.18); // relatives sit just outside the direct line
  const tt = direct.has(id) ? t : t + (rnd() - 0.5) * 30;
  pos[id] = { x: Math.cos(deg(tt)) * r, z: Math.sin(deg(tt)) * r };
  if (direct.has(id)) target[id] = { x: pos[id].x, z: pos[id].z };
});
// Relatives always sit outside the cone of the direct line. They start at the angle of the person they hang
// from, and each step further from the direct line (an ancestor's sibling, then that sibling's children, ...)
// puts them one band further out, so a family fans outward from its ancestor instead of piling up.
ids.filter(id => !direct.has(id) && from[id]).sort((a, b) => hop[a] - hop[b]).forEach(id => {
  const a = pos[from[id]]; if (!a) return;
  const t = Math.atan2(a.z, a.x) + (rnd() - 0.5) * 0.25, r = relR(id) * (1 + rnd() * 0.06);
  pos[id] = { x: Math.cos(t) * r, z: Math.sin(t) * r };
});

(function relax() {
  const byLayer = {};
  ids.forEach(id => (byLayer[gen[id]] = byLayer[gen[id]] || []).push(id));
  const links = [];
  Object.values(F).forEach(f => {
    const ps = [f.husb, f.wife].filter(x => P[x]);
    if (ps.length === 2) links.push([ps[0], ps[1], 2.6]);
    arr(f.children).forEach(c => { if (P[c]) ps.forEach(p => links.push([p, c, 0.8])); });
  });
  for (let it = 0; it < 320; it++) {
    const cool = 1 - it / 340;
    Object.values(byLayer).forEach(L => {
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
        const a = pos[L[i]], b = pos[L[j]];
        let dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz) || 0.01;
        const min = 4.4;
        if (d < min) { const push = (min - d) / 2 * 0.6; dx /= d; dz /= d;
          const wa = direct.has(L[i]) ? 0.25 : 1, wb = direct.has(L[j]) ? 0.25 : 1;
          a.x += dx * push * wa; a.z += dz * push * wa; b.x -= dx * push * wb; b.z -= dz * push * wb; }
      }
    });
    links.forEach(([u, v, rest]) => {
      if (u === ROOT || v === ROOT) return;
      const a = pos[u], b = pos[v]; let dx = b.x - a.x, dz = b.z - a.z; const d = Math.hypot(dx, dz) || 0.01;
      if (d <= rest) return;
      const k = 0.04 * cool * (d - rest) / d;
      const wa = direct.has(u) ? 0.15 : 1, wb = direct.has(v) ? 0.15 : 1;
      a.x += dx * k * wa; a.z += dz * k * wa; b.x -= dx * k * wb; b.z -= dz * k * wb;
    });
    ids.forEach(id => {
      if (id === ROOT) return;
      const p = pos[id];
      if (target[id]) { p.x += (target[id].x - p.x) * 0.08; p.z += (target[id].z - p.z) * 0.08; }
      // the hard rule: relatives never come inside their band; the direct line keeps to its own ring
      const r = Math.hypot(p.x, p.z), rmin = direct.has(id) ? radius(gen[id]) * 0.55 : relR(id);
      if (r < rmin && r > 0) { p.x *= rmin / r; p.z *= rmin / r; }
    });
  }
  ids.forEach(id => { theta[id] = Math.atan2(pos[id].z, pos[id].x); });
})();

ids.forEach(id => {
  const y = gen[id] * LAYER;
  pos3[id] = new THREE.Vector3(pos[id].x, y, pos[id].z);
  let t = theta[id]; // unwrap so paternal is left, maternal right
  let u = (Math.PI / 2 - t); while (u > Math.PI) u -= 2 * Math.PI; while (u < -Math.PI) u += 2 * Math.PI;
  const r = Math.hypot(pos[id].x, pos[id].z);
  pos2[id] = new THREE.Vector3(u * (r * 0.75 + 6), y * Y2D, 0);
});
// per-line copies of shared ancestors sit exactly where their own line would put them
GH.forEach(g => {
  const t = deg((Q[g.line] !== undefined ? Q[g.line] : 90) + (g.f - 0.5) * (SP[g.line] || SPREAD));
  const r = radius(g.gen), y = g.gen * LAYER;
  pos3[g.gid] = new THREE.Vector3(Math.cos(t) * r, y, Math.sin(t) * r);
  let u = Math.PI / 2 - t; while (u > Math.PI) u -= 2 * Math.PI; while (u < -Math.PI) u += 2 * Math.PI;
  pos2[g.gid] = new THREE.Vector3(u * (r * 0.75 + 6), y * Y2D, 0);
});
}
computeLayout();

/* ---------- three.js scene ---------- */
const stage = document.getElementById('stage');
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x151719, 420, 1400);
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 2000); // near plane follows the zoom (see frame)
let renderer;
// ?nogl in the address pretends the computer cannot draw 3D, to check the list-view fallback (listview.js)
if (new URLSearchParams(location.search).has('nogl')) throw new Error('3D turned off with ?nogl');
try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
catch (err) { throw new Error('WebGL is not available: ' + err.message); } // shown by the load-error handler in index.html
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
stage.appendChild(renderer.domElement);
// A lost drawing context (phones drop it when the browser goes to the background; a graphics driver can reset):
// say so instead of leaving a blank screen, and offer to bring it back. three.js rebuilds its own state when the
// context returns; the tree is then drawn again. If it does not come back, the list view opens instead, with the
// open page left as it was.
const loseExt = renderer.getContext().getExtension('WEBGL_lose_context');
let glLost = false;
renderer.domElement.addEventListener('webglcontextlost', e => {
  e.preventDefault(); glLost = true; // preventDefault: the browser may give the context back
  const m = document.getElementById('gllost');
  m.innerHTML = 'The 3D view paused. <b>Tap to bring it back</b>'; m.hidden = false;
});
renderer.domElement.addEventListener('webglcontextrestored', () => {
  glLost = false; document.getElementById('gllost').hidden = true;
  nodesDirty = true; tubesDirty = true; invalidate(600);
});
document.getElementById('gllost').addEventListener('click', () => {
  const m = document.getElementById('gllost');
  if (!glLost) { m.hidden = true; return; }
  m.textContent = 'Bringing the 3D view back…';
  try { if (loseExt && renderer.getContext().isContextLost()) loseExt.restoreContext(); } catch (err) { /* not allowed here: wait for the browser */ }
  setTimeout(() => {
    if (!glLost) return;
    m.innerHTML = 'The 3D view could not be brought back on this device. The list and the person’s page still work; reload the page to try the 3D view again.';
    showLeft('list');
  }, 2500);
});
const labelRenderer = new THREE.CSS2DRenderer();
labelRenderer.setSize(innerWidth, innerHeight);
Object.assign(labelRenderer.domElement.style, { position: 'absolute', top: '0', left: '0', pointerEvents: 'none' });
stage.appendChild(labelRenderer.domElement);
const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08;
// Drawing on demand: a frame is drawn only while the camera moves, a camera move, morph or glow runs, or just
// after something changed (invalidate); otherwise the loop idles and the picture stays as it is. The short tail
// after each change lets the names settle (they are placed a few times a second).
let dirty = true, dirtyUntil = 0, nodesDirty = true, tubesDirty = true, pulseUntil = 0, framesDrawn = 0;
function invalidate(tail = 350) { dirty = true; dirtyUntil = Math.max(dirtyUntil, performance.now() + tail); }
controls.addEventListener('change', () => invalidate());
const GL = window.TreeGL;
const midY = (Math.max(...ids.map(i => gen[i])) + Math.min(...ids.map(i => gen[i]))) / 2 * LAYER;
const HOME = { pos: new THREE.Vector3(0, midY + 30, 150), tgt: new THREE.Vector3(0, midY, 0) };
camera.position.copy(HOME.pos); controls.target.copy(HOME.tgt);
// soft studio lighting: warm sky, dark ground bounce, a key light and a cool rim from behind
const amb = new THREE.AmbientLight(0xffffff, 0.32); scene.add(amb);
const hemi = new THREE.HemisphereLight(0xfff1d8, 0x241b12, 0.62); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d6, 0.85); sun.position.set(40, 120, 80); scene.add(sun);
const rim = new THREE.DirectionalLight(0xa9c1ff, 0.38); rim.position.set(-70, 30, -110); scene.add(rim);

// Two themes (the toggle in the top bar): light = Swiss museum glass, night = night glass. Each line keeps the same hue
// family in both (Moore slate blue, Lasher olive, Mee clay, Nichols ochre), brighter at night.
const PAL = {
  light: { bg: 0xf7f7f5, line: { moore: 0x4a6b8a, lasher: 0x6b7f5a, mee: 0x9a6a5a, nichols: 0x8a7a4a, pat: 0x8c8a84, mat: 0x8c8a84, root: 0x1a1a1a },
    extra: [0x7e6e9a, 0x5e9a90, 0xb0805a, 0xa0708a, 0x8a9a5a, 0x6a80a8, 0xa89070, 0x6a9ab0],
    // relatives a little darker than before (review finding 15), and faded people a little less faint (fadeA), so
    // the dimmed part of a line spotlight or a timeline year still reads on the white background
    mute: 0xb9b9b4, muteK: 0.4, fadeA: 0.16, outlineA: 0.42, unbornA: 0.3, edgeMute: 0xb4b4b0, ring: 0x111111, ringOp: 0.13, lift: 0x000000, liftK: 0.15, tubeLiftK: 0.1, tubeEm: 0.1,
    nodeEm: [0.1, 0.02], mfHalo: 0xc9a227, haloAdd: false, haloOp: 0.22, amb: 0.42, hemiSky: 0xffffff, hemiGround: 0xc8c8c4, disputed: 0xb04040, adopt: 0x9a5a8e },
  night: { bg: 0x151a22, line: { moore: 0x7fa6d6, lasher: 0x9fb57e, mee: 0xd49a86, nichols: 0xd9be6e, pat: 0xc9ced6, mat: 0xc9ced6, root: 0xeef1f5 },
    extra: [0xa48fd0, 0x6fc4b4, 0xe0a070, 0xd890b0, 0xa8bf6a, 0x8aa6e0, 0xd0b48a, 0x7fc0e0],
    mute: 0x4a5566, muteK: 0.6, fadeA: 0.1, outlineA: 0.5, unbornA: 0.32, edgeMute: 0x5a6676, ring: 0xc9d2de, ringOp: 0.14, lift: 0xffffff, liftK: 0.2, tubeLiftK: 0.12, tubeEm: 0.38,
    nodeEm: [0.3, 0.06], mfHalo: 0xffd98a, haloAdd: true, haloOp: 0.5, amb: 0.32, hemiSky: 0xe8eefc, hemiGround: 0x1a2030, disputed: 0xd06060, adopt: 0xd49ac8 },
};
let THEME = 'light'; try { THEME = localStorage.getItem('treeTheme') === 'night' ? 'night' : 'light'; } catch (err) { /* private window */ }
let TP = PAL[THEME];
let LINE_COL = TP.line;

// Family branch colours stay the same whoever is at the centre. They are worked out once from Maxwell's own four
// grandparents: everyone in a grandparent's ancestry, or descended from that grandparent alone, takes that line's
// colour (Moore red, Lasher green, Mee blue, Nichols gold); descendants of both of a parent's parents take the
// side's cream; everyone else (families that married in, or other people's lines such as Hamilton or Peaden) gets
// a colour of their own from their surname, so a family keeps one colour in every view.
let EXTRA_COL = TP.extra;
const BRANCH = {}, HOME_LINE_NAME = Object.assign({}, DEFAULT_LINE_NAME);
(function homeBranches() {
  const [fa, mo] = fatherMother(HOME_ROOT);
  const gps = [...(fa ? fatherMother(fa) : [null, null]), ...(mo ? fatherMother(mo) : [null, null])];
  const slots = ['moore', 'lasher', 'mee', 'nichols'];
  const walk = (id, next) => { const s = new Set(), q = [id]; while (q.length) { const x = q.pop(); next(x).forEach(p => { if (!s.has(p)) { s.add(p); q.push(p); } }); } return s; };
  const down = {};
  gps.forEach((g, i) => {
    if (!g) return; const s = slots[i]; HOME_LINE_NAME[s] = surnameOf(g);
    [g, ...walk(g, parents)].forEach(a => { if (!BRANCH[a]) BRANCH[a] = s; });
    walk(g, children).forEach(d => (down[d] = down[d] || new Set()).add(s));
  });
  Object.entries(down).forEach(([id, set]) => {
    if (BRANCH[id]) return; const a = [...set];
    BRANCH[id] = a.length === 1 ? a[0] : a.every(x => x === 'moore' || x === 'lasher') ? 'pat' : a.every(x => x === 'mee' || x === 'nichols') ? 'mat' : 'root';
  });
})();
function colorOf(id) {
  if (BRANCH[id]) return LINE_COL[BRANCH[id]];
  let h = 0; for (const ch of String(surnameOf(id) || '').toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return EXTRA_COL[h % EXTRA_COL.length];
}

// generation names, as on the rings' captions
function genLabel(g) {
  return g === 0 ? 'Your generation' : g === 1 ? 'Parents' : g === 2 ? 'Grandparents' : g === -1 ? 'Children, nieces & nephews' : g === -2 ? 'Grandchildren, grand-nieces & nephews' : g < 0 ? `${-g - 2}× great-grandchildren` : (g - 2 === 1 ? 'Great-grandparents' : `${g - 2}× great-grandparents`);
}
// The pedigree by depth, counting every line: pedigreeAt(g) maps each ancestor g generations back to the number of
// lines by which they are that far back (cousin marriages give some people several, at one depth or at several).
let _ped = null, _pedRoot = null;
function pedigreeAt(g) {
  if (_pedRoot !== ROOT || !_ped) {
    _pedRoot = ROOT; _ped = [new Map([[ROOT, 1]])];
    for (let d = 1; d < 40; d++) {
      const m = new Map();
      _ped[d - 1].forEach((n, x) => parents(x).forEach(p => m.set(p, (m.get(p) || 0) + n)));
      if (!m.size) break; _ped.push(m);
    }
  }
  return _ped[g] || new Map();
}
// "Read this ring": everyone on one generation ring, in the order round the ring (the four lines in turn, father's
// side first), then the relatives on it by steps out; for an ancestor ring, how many are known of the possible
// number, and who of that generation is drawn on another ring (cousin marriages)
const SLOT_ORDER = { pat: 0, moore: 1, lasher: 2, mat: 3, mee: 4, nichols: 5, root: 6 };
function ringRoster(g) {
  const on = new Set(ids.filter(id => gen[id] === g)); GH.forEach(x => { if (x.gen === g) on.add(x.base); });
  const ring = id => SLOT_ORDER[line[id]] ?? 7, f = id => (frac[id] ? frac[id].f : 0.5);
  const directs = [...on].filter(id => direct.has(id)).sort((a, b) => ring(a) - ring(b) || f(a) - f(b));
  const rels = [...on].filter(id => !direct.has(id)).sort((a, b) => ring(a) - ring(b) || (hop[a] ?? 99) - (hop[b] ?? 99) || String(P[a].name).localeCompare(String(P[b].name)));
  const out = { g, label: genLabel(g), directs, rels, lineName: id => LINE_NAME[line[id]] || ({ pat: 'father’s side', mat: 'mother’s side' })[line[id]] || '' };
  if (g > 0) {
    const pd = pedigreeAt(g);
    out.known = pd.size; out.possible = Math.pow(2, g);
    out.places = [...pd.values()].reduce((a, n) => a + n, 0);
    out.multi = [...pd.values()].filter(n => n > 1).length;
    out.elsewhere = [...pd.keys()].filter(x => !on.has(x)).sort((a, b) => (gen[a] - gen[b]) || ring(a) - ring(b));
  }
  return out;
}
// layer rings and captions (rebuilt when the centre person changes); all the rings are one set of line segments
const layerObjs = [];
const ringObj = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.13 }));
ringObj.frustumCulled = false; scene.add(ringObj);
function buildRings() {
  layerObjs.forEach(o => { o.el.remove(); });
  layerObjs.length = 0; _rw = 0;
  const segs = [];
  const gs = ids.map(i => gen[i]), minGen = Math.min(...gs), maxGen = Math.max(...gs);
  for (let g = minGen; g <= maxGen; g++) {
    const people = ids.filter(i => gen[i] === g);
    if (!people.length) continue;
    const yrs = people.map(i => P[i].by).filter(Boolean).sort((a, b) => a - b);
    const med = yrs.length ? yrs[Math.floor(yrs.length / 2)] : null;
    const r = Math.max(radius(g) * 1.0, 3);
    for (let k = 0; k < 96; k++) {
      const a = k / 96 * Math.PI * 2, b = (k + 1) / 96 * Math.PI * 2;
      segs.push(new THREE.Vector3(Math.cos(a) * r, g * LAYER, Math.sin(a) * r), new THREE.Vector3(Math.cos(b) * r, g * LAYER, Math.sin(b) * r));
    }
    const div = document.createElement('div');
    const gname = genLabel(g);
    // ancestor rings say how many of the possible ancestors are known ("96 of 512"), so gaps are stated, not just absent
    const pd = g > 0 ? pedigreeAt(g) : null;
    const cnt = pd ? `${pd.size.toLocaleString('en-US')} of ${Math.pow(2, g).toLocaleString('en-US')}` : '';
    div.innerHTML = `<b>${gname}</b>${cnt || med ? `<span>${[cnt, med ? `born ~${Math.floor(med / 10) * 10}s` : ''].filter(Boolean).join(' · ')}</span>` : ''}`;
    // each caption opens "Read this ring": the people of this generation as a list (listview.js)
    div.className = 'rcap'; div.dataset.g = g; div.tabIndex = 0; div.setAttribute('role', 'button');
    div.title = `Read this ring: everyone in it as a list${pd ? `; ${pd.size} of the ${Math.pow(2, g).toLocaleString('en-US')} possible ${gname.toLowerCase()} are known` : ''}`;
    document.getElementById('ruler').appendChild(div);
    layerObjs.push({ el: div, g, r });
  }
  ringObj.geometry.dispose(); ringObj.geometry = new THREE.BufferGeometry().setFromPoints(segs);
  ringObj.material.color.setHex(TP.ring); ringObj.material.opacity = TP.ringOp; ringObj.visible = mode3;
  invalidate();
}
// Mayflower passengers: the SUMMARY note says so
const MF = new Set(ids.filter(id => arr(P[id].notes).some(n => /^SUMMARY:[^\n]*passenger on the Mayflower/i.test(n))));
// Noteworthy people: a "NOTABLE: why" note in the tree file (Mayflower passengers count too). Shown with a gold star.
const NOTABLE = {};
ids.forEach(id => {
  const n = arr(P[id].notes).find(x => /^NOTABLE:/i.test(x));
  if (n) NOTABLE[id] = n.replace(/^NOTABLE:\s*/i, '').trim();
  else if (MF.has(id)) NOTABLE[id] = 'Passenger on the Mayflower, 1620';
});

// nodes: each person is an empty anchor (position, size, visibility, name label); the spheres and glows
// themselves are drawn in batches from look[] (see syncNodes)
const nodes = {}, labels = {}, look = {};
// two levels of detail: a light sphere far away, a smooth one when a person fills more of the screen
const sphereLo = new THREE.SphereGeometry(1, 24, 16), sphereHi = new THREE.SphereGeometry(1, 72, 48);
const nodeR = id => id === ROOT ? 1.3 : direct.has(id) ? 0.85 : 0.5;
// a soft glow behind direct ancestors, Mayflower passengers and you
const haloTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
})();
// lit people are solid (correct depth against lines and tubes), a smooth sphere close up; faded people are see-through
const sphMat = GL.instMat({ roughness: 0.42, metalness: 0.06 });
const sphFadeMat = GL.instMat({ roughness: 0.42, metalness: 0.06, transparent: true, depthWrite: false });
const haloMat = GL.haloMat(haloTex);
const nCap = ids.length + 64;
const BS = { lo: new GL.InstBatch(scene, sphereLo, sphMat, nCap, 0), hi: new GL.InstBatch(scene, sphereHi, sphMat, nCap, 0), fade: new GL.InstBatch(scene, sphereLo, sphFadeMat, nCap, 2) };
const BH = new GL.InstBatch(scene, new THREE.PlaneGeometry(1, 1), haloMat, nCap, 3);
// thin outlines that always face the camera, in one batch each: a double ring round each meeting point of cousin
// marriages (an ancestor through several lines, Shared: Once), and a single faint ring for someone not yet born in
// the timeline's year (the outline alone, no sphere). The texture is drawn so the rings sit just outside the sphere.
const OUTLINE = 3.2; // the outline's square, in sphere radii
function ringTex(radii) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); g.strokeStyle = '#fff'; g.lineWidth = 5;
  radii.forEach(r => { g.beginPath(); g.arc(64, 64, r * 64, 0, Math.PI * 2); g.stroke(); });
  return new THREE.CanvasTexture(c);
}
const outlineMat = GL.haloMat(ringTex([1.3 / (OUTLINE / 2), 1.5 / (OUTLINE / 2)])), unbornMat = GL.haloMat(ringTex([1 / (OUTLINE / 2)]));
const BO = new GL.InstBatch(scene, new THREE.PlaneGeometry(1, 1), outlineMat, 128, 3), BU = new GL.InstBatch(scene, new THREE.PlaneGeometry(1, 1), unbornMat, 128, 3);
const _oc = new THREE.Color();
const newLook = () => ({ col: new THREE.Color(), em: 0, on: true, hi: false, halo: null });
// write every visible person's sphere and glow into the batches (cheap: a few thousand numbers)
function syncNodes() {
  nodesDirty = false;
  const all = ids.length + ghostIds.length;
  BS.lo.begin(all); BS.hi.begin(all); BS.fade.begin(all); BH.begin(all); BO.begin(MULTI.size + 1); BU.begin(all);
  const ringCol = _oc.setHex(TP.ring), muteC = _mc.setHex(TP.mute);
  const put = id => {
    const m = nodes[id]; if (!m.visible) return;
    const L = look[id], p = m.position, s = m.scale.x;
    // the timeline's year: not yet born = a faint outline only; died = a muted solid sphere (see applyHighlight)
    if (L.state === 'unborn') { BU.put(p.x, p.y, p.z, s * OUTLINE, ringCol, 0, TP.unbornA); return; }
    if (L.state === 'dead') { BS.lo.put(p.x, p.y, p.z, s, _dc.copy(L.col).lerp(muteC, 0.7), 0, 1); return; }
    (L.on ? (L.hi ? BS.hi : BS.lo) : BS.fade).put(p.x, p.y, p.z, s, L.col, L.em, L.on ? 1 : TP.fadeA);
    const h = L.halo; if (h && h.op > 0.001) BH.put(p.x, p.y, p.z, h.s * s, h.col, 0, h.op);
    // a meeting point of cousin marriages (drawn once, where its lines meet): a thin double outline
    if (!REPEAT && MULTI.has(id)) BO.put(p.x, p.y, p.z, s * OUTLINE, ringCol, 0, L.on ? TP.outlineA : TP.outlineA * 0.12);
  };
  ids.forEach(put); ghostIds.forEach(put);
  BS.lo.end(); BS.hi.end(); BS.fade.end(); BH.end(); BO.end(); BU.end();
}
const _mc = new THREE.Color(), _dc = new THREE.Color();
function markNodes() { nodesDirty = true; invalidate(); }
ids.forEach(id => {
  const m = new THREE.Object3D();
  m.scale.setScalar(nodeR(id));
  m.position.copy(pos3[id]); m.userData.id = id; scene.add(m); nodes[id] = m; look[id] = newLook();
  // the label hangs just above the sphere: an empty anchor at the top of the ball, the name box sits above it
  const div = document.createElement('div');
  const p = P[id];
  const yrs = yearsText(id);
  const inner = document.createElement('div'); inner.className = 'in';
  inner.innerHTML = `${esc(shortName(p.name))}${yrs ? `<span class="yrs">${yrs}</span>` : ''}`;
  div.appendChild(inner); m.userData.nameHTML = inner.innerHTML;
  const lab = new THREE.CSS2DObject(div); lab.position.set(0, 1.0, 0); m.add(lab); labels[id] = lab;
  if (arrival[id]) {
    const a = arrival[id], ad = document.createElement('div'); ad.className = 'arr mini'; ad.textContent = '⚓';
    const ao = new THREE.CSS2DObject(ad); ao.position.set(0, -1.25, 0); m.add(ao); m.userData.arr = ao; m.userData.arrDiv = ad;
    ad.dataset.full = `⚓ ${a.origin.y1 || ''} ${placeShort(a.origin.name)}${a.settle ? ' → ' + placeShort(a.settle.name) : ''}`.replace(/\s+/g, ' ');
  }
});
// colour, glow and label style for the current centre person (the branch hue never changes; your own direct
// line is bright, everyone else is muted)
function styleNodes() {
  ids.forEach(id => {
    const L = look[id], isD = direct.has(id), hue = colorOf(id);
    L.col.setHex(hue); if (!isD) L.col.lerp(new THREE.Color(TP.mute), TP.muteK);
    L.em = isD ? TP.nodeEm[0] : TP.nodeEm[1];
    const wantHalo = isD || MF.has(id);
    if (wantHalo && !L.halo) L.halo = { col: new THREE.Color(), op: TP.haloOp, s: 4.2 };
    if (!wantHalo) L.halo = null;
    if (L.halo) L.halo.col.setHex(MF.has(id) ? TP.mfHalo : hue);
    labels[id].element.className = 'lbl ' + era(id).c + (isD ? ' direct' : '') + (MF.has(id) ? ' mf' : '') + (NOTABLE[id] ? ' star' : '');
    delete labelSize[id];
  });
  const bl = TP.haloAdd ? THREE.AdditiveBlending : THREE.NormalBlending;
  if (haloMat.blending !== bl) { haloMat.blending = bl; haloMat.needsUpdate = true; }
  markNodes();
}
// per-line copies of shared ancestors ("Shared: per line"): a sphere and a name marked ↺ at the end of each extra
// line; clicking one opens the person. Rebuilt on every relayout; new copies start on the main sphere and glide out.
const ghostIds = [];
function buildGhosts(targetMap) { // targetMap: place copies there at once (start-up), or null to start on the main sphere
  ghostIds.forEach(gid => {
    const m = nodes[gid]; scene.remove(m); labels[gid].element.remove();
    delete nodes[gid]; delete labels[gid]; delete look[gid]; if (typeof labelSize !== 'undefined') delete labelSize[gid];
  });
  ghostIds.length = 0;
  GH.forEach(g => {
    const m = new THREE.Object3D();
    look[g.gid] = Object.assign(newLook(), { em: TP.nodeEm[0] * 0.7 }); look[g.gid].col.setHex(colorOf(g.base));
    m.scale.setScalar(nodeR(g.base) * 0.8);
    m.position.copy(targetMap ? targetMap[g.gid] : nodes[g.base].position);
    m.userData = { id: g.gid, base: g.base, ghost: true };
    scene.add(m); nodes[g.gid] = m;
    const div = document.createElement('div'); div.className = 'lbl ghost ' + era(g.base).c;
    const inner = document.createElement('div'); inner.className = 'in';
    inner.innerHTML = `${esc(shortName(P[g.base].name))}<span class="yrs">↺ also above</span>`;
    div.appendChild(inner); m.userData.nameHTML = inner.innerHTML;
    const lab = new THREE.CSS2DObject(div); lab.position.set(0, 1.0, 0); m.add(lab); labels[g.gid] = lab;
    ghostIds.push(g.gid);
  });
  markNodes();
}

// edges
// One link per parent: a straight line from each parent's own sphere to the child's sphere. Following a line
// up or down the tree therefore runs node to node through every generation ring, with no sideways jump at the
// couple. Your direct line is drawn over these as solid tubes that run from sphere centre to sphere centre, so
// the joins are hidden inside the spheres and the line reads as one continuous path.
// Drawing: the thin links are merged into four sets of line segments (solid; probable dashes; possible / weak /
// online-tree dots; adopted plum dashes), each link with its own colour and opacity; the tubes are one instanced
// mesh for lit tubes and one for faded ones.
const edges = [];
let lastTubeFit = 0; // tubes are re-thickened for the camera distance a few times a second (see frame)
const tubeGeo = new THREE.CylinderGeometry(1, 1, 1, 20, 1, false);
const _Y = new THREE.Vector3(0, 1, 0);
const tubeMatS = GL.instMat({ roughness: 0.34, metalness: 0.05, fog: false });
const tubeMatF = GL.instMat({ roughness: 0.34, metalness: 0.05, fog: false, transparent: true, depthWrite: false });
const BT = { solid: new GL.InstBatch(scene, tubeGeo, tubeMatS, 512, 0), fade: new GL.InstBatch(scene, tubeGeo, tubeMatF, 512, 2) };
const LINE_CLS = ['solid', 'dashP', 'dashW', 'adopt'];
const BL = {
  solid: new GL.LineBatch(scene, new THREE.LineBasicMaterial(), 1),
  dashP: new GL.LineBatch(scene, new THREE.LineDashedMaterial({ dashSize: 0.9, gapSize: 0.5 }), 1),
  dashW: new GL.LineBatch(scene, new THREE.LineDashedMaterial({ dashSize: 0.25, gapSize: 0.45 }), 1),
  adopt: new GL.LineBatch(scene, new THREE.LineDashedMaterial({ dashSize: 1.1, gapSize: 0.4 }), 1),
};
const _tm = new THREE.Matrix4(), _tq = new THREE.Quaternion(), _ts = new THREE.Vector3(), _tp = new THREE.Vector3(), _td = new THREE.Vector3();
// the grade the child's EVIDENCE GRADE note gives its link to one parent: where the note grades father and mother
// apart, the build adds pg = { f, m } for the birth family's husband and wife; otherwise the one grade for both
function noteGrade(id, par) {
  const p = P[id]; if (!p.pg || !par) return p.grade;
  const pd = p.pedi || {}, fs = famc(id), f = fs.find(x => !pd[x]) || fs[0];
  return f && F[f].husb === par ? p.pg.f : f && F[f].wife === par ? p.pg.m : p.grade;
}
// a DISPUTED LINK note may be about an older line that is not in the tree, so a grade given for the link itself wins
function gradeOf(id, par) { return noteGrade(id, par) || (P[id].disputed ? 'DISPUTED' : direct.has(id) ? 'STRONG' : 'TREE'); }
// evidence grades in plain words, weakest first in GRADE_RANK; a link's grade is the child's grade for that parent
const GRADE_WORD = { PROVEN: 'proven', STRONG: 'strong', PROBABLE: 'probable', POSSIBLE: 'possible', WEAK: 'weak', TREE: 'from the shared online tree only', DISPUTED: 'disputed' };
const GRADE_RANK = { DISPUTED: 0, TREE: 1, WEAK: 2, POSSIBLE: 3, PROBABLE: 4, STRONG: 5, PROVEN: 6 };
function linkGrade(a, b) { // a and b: parent and child, either way round
  const child = parents(a).includes(b) ? a : b, parent = child === a ? b : a, grade = gradeOf(child, parent);
  return { child, parent, grade, word: GRADE_WORD[grade] || String(grade).toLowerCase() };
}
// the weakest parent link along a chain of people (the nearest to the centre person when several are equally weak)
function weakestLink(path) {
  let w = null;
  for (let i = 1; i < path.length; i++) { const g = linkGrade(path[i - 1], path[i]); if (!w || (GRADE_RANK[g.grade] ?? 3) < (GRADE_RANK[w.grade] ?? 3)) w = g; }
  return w;
}
// a thin link's look by evidence grade: proven and strong solid, probable in dashes, weaker in dots; fainter as it weakens
function lineStyle(color, grade) {
  const op = { PROVEN: 0.8, STRONG: 0.6, PROBABLE: 0.5, POSSIBLE: 0.42, WEAK: 0.4, DISPUTED: 0.45, TREE: 0.2 }[grade] || 0.4;
  if (grade === 'PROVEN' || grade === 'STRONG') return { cls: 'solid', col: color, op };
  return { cls: grade === 'PROBABLE' ? 'dashP' : 'dashW', col: grade === 'DISPUTED' ? new THREE.Color(TP.disputed) : color, op };
}
// tube radius and opacity by evidence grade: the weaker the link, the thinner and fainter (never broken up)
const TUBE_W = { PROVEN: [0.16, 1], STRONG: [0.13, 0.92], PROBABLE: [0.095, 0.74], POSSIBLE: [0.075, 0.6], WEAK: [0.065, 0.52], DISPUTED: [0.065, 0.52] };
function buildEdges() {
  edges.length = 0;
  const n = { solid: 0, dashP: 0, dashW: 0, adopt: 0 };
  const add = e => { e.li = n[e.cls]++; e.shown = true; e.on = true; edges.push(e); };
Object.entries(F).forEach(([fid, f]) => {
  const ps = [f.husb, f.wife].filter(x => P[x]);
  if (ps.length === 2) add({ kind: 'couple', a: ps[0], b: ps[1], fam: fid, base: 0.4, cls: 'solid', col: new THREE.Color(colorOf(ps[0])) });
  arr(f.children).forEach(c => {
    if (!P[c]) return;
    ps.forEach(p => {
      const gr = gradeOf(c, p); // each parent link carries its own grade
      const pn = ghostLink[c + '>' + p] || p; // in "per line" mode an extra line ends at that line's own copy
      const isDirect = direct.has(c) && direct.has(p);
      const ad = pediOf(c, p); // adopted (or foster) link: its own plum colour in long dashes, never a direct-line tube
      const col = new THREE.Color(colorOf(p));
      const cc = direct.has(c) ? col : col.clone().lerp(new THREE.Color(TP.edgeMute), 0.4);
      // on the direct line the thin core stays solid and bright (the tube carries the grade); elsewhere dashes show it
      const st = ad ? { cls: 'adopt', col: new THREE.Color(TP.adopt), op: isDirect ? 0.95 : 0.7 }
        : isDirect ? { cls: 'solid', col: cc.clone().lerp(new THREE.Color(TP.lift), TP.liftK), op: 0.9 } : lineStyle(cc, gr);
      const e = { kind: 'child', ps: [pn], c, fam: fid, base: st.op, cls: st.cls, col: st.col, pedi: ad };
      if (isDirect && !ad) {
        const w = TUBE_W[gr] || [0.08, 0.6];
        const tc = new THREE.Color(colorOf(p)).lerp(new THREE.Color(TP.lift), TP.tubeLiftK);
        e.tube = { col: tc.multiplyScalar(0.45 + 0.55 * w[1]), a: new THREE.Vector3(), b: new THREE.Vector3(), mid: new THREE.Vector3() };
        e.tubeR = w[0]; e.tubeBase = w[1];
      }
      add(e);
    });
  });
});
  LINE_CLS.forEach(k => BL[k].alloc(n[k]));
  edges.forEach(e => BL[e.cls].col(e.li, e.col, e.base));
  LINE_CLS.forEach(k => BL[k].flushCol());
  tubesDirty = true; invalidate();
}
// every link follows the spheres it joins (each frame of a morph)
function updateEdges() {
  edges.forEach(e => {
    const a = nodes[e.kind === 'couple' ? e.a : e.ps[0]].position, b = nodes[e.kind === 'couple' ? e.b : e.c].position;
    BL[e.cls].seg(e.li, a, b);
    if (e.tube) { e.tube.a.copy(a); e.tube.b.copy(b); e.tube.mid.copy(a).add(b).multiplyScalar(0.5); }
  });
  LINE_CLS.forEach(k => BL[k].flushPos());
  tubesDirty = true; invalidate();
}
// write the tubes into their two batches: lit (solid) and faded (see-through)
function syncTubes() {
  tubesDirty = false;
  BT.solid.begin(edges.length); BT.fade.begin(edges.length);
  edges.forEach(e => {
    if (!e.tube || !e.shown) return;
    const t = e.tube, len = _td.copy(t.b).sub(t.a).length() || 0.001, r = e.rNow || e.tubeR;
    _tq.setFromUnitVectors(_Y, _td.divideScalar(len));
    _tm.compose(t.mid, _tq, _ts.set(r, len, r));
    (e.on ? BT.solid : BT.fade).putMatrix(_tm, t.col, TP.tubeEm, e.on ? 1 : 0.05);
  });
  BT.solid.end(); BT.fade.end();
}
const cur = id => [nodes[id].position.x, nodes[id].position.y, nodes[id].position.z];buildGhosts(pos3);
buildEdges();
updateEdges(cur);

/* ---------- focus, filters, label visibility ---------- */
let focusSet = null, focusId = null, hoverId = null, mode3 = true, arrivalsOn = false, yearOn = false, yearVal = 1776;
function ancestorsOf(id, acc = new Set()) { parents(id).forEach(p => { if (!acc.has(p)) { acc.add(p); ancestorsOf(p, acc); } }); return acc; }
function descendantsOf(id, acc = new Set()) { children(id).forEach(c => { if (!acc.has(c)) { acc.add(c); descendantsOf(c, acc); } }); return acc; }
function relevant(id) {
  const s = new Set([id]);
  ancestorsOf(id).forEach(x => s.add(x)); descendantsOf(id).forEach(x => s.add(x));
  spouses(id).forEach(x => s.add(x)); siblings(id).forEach(x => s.add(x));
  return s;
}
function aliveIn(id, y) { const p = P[id]; const b = p.by || null; if (!b) return false; const d = p.dy || (p.dead ? b + 70 : b + 100); return b <= y && y <= d; }
// the timeline's year, for someone not alive in it: 'unborn' (born later, or no birth year: an estimate must not
// look like a fact) or 'dead' (died before it)
function yearState(id) { const b = P[id].by; return !b || yearVal < b ? 'unborn' : 'dead'; }
function activeSet(withYear = true) {
  let s = null;
  if (focusSet) s = new Set(focusSet);
  if (arrivalsOn) { const a = new Set(Object.keys(arrival)); s = s ? new Set([...s].filter(x => a.has(x))) : a; }
  if (yearOn && withYear) {
    const a = new Set(ids.filter(i => aliveIn(i, yearVal)));
    // the selected person and the chain from you to them stay lit whatever the year
    if (focusId) { a.add(focusId); const k = kin(focusId); if (k) k.path.forEach(x => a.add(x)); }
    s = s ? new Set([...s].filter(x => a.has(x))) : a;
  }
  if (s && stageHide.size) stageHide.forEach(x => s.delete(x)); // the chain to the opened person, still being lit
  return s;
}
// Relatives: All / Close (within two steps of the direct line) / None (the direct line only)
let relLimit = 99;
try { const v = parseInt(localStorage.getItem('treeRel'), 10); if (v >= 0) relLimit = v >= 7 ? 99 : v; } catch (err) { /* ignore */ } // 0-6 or 99; anything else = everyone
let userRel = relLimit; // the setting in Maxwell's own view (the one saved), put back when the view returns to him
const hiddenRel = x => { const id = baseOf(x); return !direct.has(id) && (hop[id] == null ? 99 : hop[id]) > relLimit; };
function applyHighlight() {
  const s = activeSet(), base = yearOn ? activeSet(false) : null;
  ids.forEach(id => {
    const hid = hiddenRel(id);
    nodes[id].visible = !hid; if (nodes[id].userData.arr) nodes[id].userData.arr.visible = !hid;
    const on = !s || s.has(id), L = look[id];
    L.on = on; // lit people are solid (correct depth against lines and tubes); only faded people are see-through
    // timeline: three looks instead of two: alive = lit; not yet born = a faint outline only; died = muted solid
    L.state = yearOn && !on && (!base || base.has(id)) ? yearState(id) : null;
    if (L.halo) { L.halo.op = (!on ? 0.02 : (id === focusId || id === hoverId) ? 0.95 : 0.5) * TP.haloOp / 0.5; if (id !== focusId) L.halo.s = 4.2; }
    labels[id].element.classList.toggle('dim', !on);
    labels[id].element.classList.toggle('hot', id === focusId || id === hoverId);
    const ad = nodes[id].userData.arrDiv;
    if (ad) ad.style.opacity = on ? '' : '0.1';
    if (ad) { const big = arrivalsOn && (id === hoverId || id === focusId); ad.classList.toggle('mini', !big); ad.classList.toggle('lit', arrivalsOn); ad.textContent = big ? ad.dataset.full : '⚓'; }
  });
  ghostIds.forEach(gid => { // per-line copies follow their person
    const b = baseOf(gid), on = !s || s.has(b);
    look[gid].on = on; look[gid].state = look[b].state;
    labels[gid].element.classList.toggle('dim', !on);
    labels[gid].element.classList.toggle('hot', b === focusId || b === hoverId);
  });
  edges.forEach(e => {
    const shown = e.kind === 'couple' ? !hiddenRel(e.a) && !hiddenRel(e.b) : !hiddenRel(e.c) && !hiddenRel(e.ps[0]);
    let on = true;
    // a couple's bar stays lit whenever a lit child line hangs from it, so no line ever starts in mid-air
    if (s) on = e.kind === 'couple' ? ((s.has(e.a) && s.has(e.b)) || ((s.has(e.a) || s.has(e.b)) && arr(F[e.fam].children).some(c => s.has(c))))
      : (s.has(e.c) && e.ps.some(p => s.has(baseOf(p))));
    e.shown = shown; e.on = on;
    BL[e.cls].col(e.li, e.col, !shown ? 0 : on ? Math.min(1, e.base * (s ? 1.35 : 1)) : 0.03);
  });
  LINE_CLS.forEach(k => BL[k].flushCol());
  tubesDirty = true; markNodes();
}// Names never overlap: candidates are ranked (focus, you, Mayflower passengers, near direct ancestors,
// other direct ancestors, relatives; nearer first) and a name is shown only where it has room on screen.
const labelSize = {};
function prio(id) { if (id === focusId || id === hoverId) return 0; if (id === ROOT) return 1; if (MF.has(id) || NOTABLE[id]) return 2; if (direct.has(id)) return gen[id] <= 3 ? 3 : 4; return gen[id] <= 0 ? 5 : 6; }
function updateLabelVisibility() {
  const s = activeSet();
  const W = innerWidth, H = innerHeight, L = dockLeft(), R = W - dockRight(), T = topH();
  const cand = [], layerY = {}, pts = [];
  const pxPerUnit = H / (2 * Math.tan(deg(camera.fov) / 2)); // screen pixels per world unit at distance 1
  // for the "Lost?" chip (plan.js): how many people are in the free area, how many of the direct line, how far out the tree reaches
  const vs = { n: 0, nDirect: 0, focusOn: false, outR: 0, minY: Infinity, maxY: -Infinity };
  const Bv = H - dockBottom();
  ids.forEach(id => {
    if (!nodes[id].visible) { labels[id].visible = false; setCard(id, false); return; } // hidden by the Relatives switch
    const wp = nodes[id].getWorldPosition(tmpV);
    vs.outR = Math.max(vs.outR, Math.hypot(wp.x, wp.z)); vs.minY = Math.min(vs.minY, wp.y); vs.maxY = Math.max(vs.maxY, wp.y);
    const d = camera.position.distanceTo(wp);
    const v = tmpV.project(camera);
    const onScreen = v.z < 1 && Math.abs(v.x) <= 1.05 && Math.abs(v.y) <= 1.05;
    const sx = (v.x + 1) / 2 * W, sy = (1 - v.y) / 2 * H;
    if (onScreen && sx > L && sx < R && sy > T && sy < Bv) { vs.n++; if (direct.has(id)) vs.nDirect++; if (id === focusId) vs.focusOn = true; }
    const rpx = nodeR(id) * pxPerUnit / Math.max(d, 0.01); // the sphere's radius on screen
    const hi = onScreen && rpx > 12; if (look[id].hi !== hi) { look[id].hi = hi; nodesDirty = true; }
    if (onScreen && (!s || s.has(id)) && sx > L && sx < R) { (layerY[gen[id]] = layerY[gen[id]] || []).push(sy); pts.push(sx, sy); }
    const big = direct.has(id) || MF.has(id) || gen[id] <= 0;
    let vis = s ? s.has(id) && (big || s.size < 80 ? true : d < 140) : (big ? true : d < 80);
    if (id === focusId || id === hoverId || id === ROOT) vis = true;
    if (!vis || !onScreen) { labels[id].visible = false; setCard(id, false); return; }
    cand.push({ id, d, x: sx, y: sy - rpx, p: prio(id), rpx }); // y: the top of the sphere, where the name hangs
  });
  // per-line copies: named like a distant direct ancestor, below the main people in priority
  ghostIds.forEach(gid => {
    const m = nodes[gid], b = baseOf(gid), wp = m.getWorldPosition(tmpV), d = camera.position.distanceTo(wp), v = tmpV.project(camera);
    const onScreen = v.z < 1 && Math.abs(v.x) <= 1.05 && Math.abs(v.y) <= 1.05, sx = (v.x + 1) / 2 * W, sy = (1 - v.y) / 2 * H;
    const rpx = nodeR(b) * 0.8 * pxPerUnit / Math.max(d, 0.01);
    const hi = onScreen && rpx > 12; if (look[gid].hi !== hi) { look[gid].hi = hi; nodesDirty = true; }
    if (!onScreen || (s && !s.has(b)) || (!s && d > 160 && b !== hoverId)) { labels[gid].visible = false; return; }
    cand.push({ id: gid, d, x: sx, y: sy - rpx, p: b === hoverId || b === focusId ? 0 : 4.5, rpx, ghost: true });
  });
  cand.sort((a, b) => a.p - b.p || a.d - b.d);
  // close up, the nearest few people show a small card (picture, dates, how they are related) instead of a bare name
  let nCard = 0;
  cand.forEach(c => { if (c.ghost) return; const want = c.rpx > 34 && nCard < 6; if (want) nCard++; setCard(c.id, want); });
  const placed = updateRuler(layerY, pts); // captions first; names keep clear of them
  const boxOf = c => {
    const el = labels[c.id].element.firstChild;
    let sz = labelSize[c.id];
    if (!sz && el.offsetWidth) sz = labelSize[c.id] = [el.offsetWidth, el.offsetHeight];
    const w = sz ? sz[0] : el.textContent.length * 6.6 + 12, h = sz ? sz[1] : 17;
    return [c.x - w / 2 - 3, c.y - 7 - h, c.x + w / 2 + 3, c.y - 4]; // the box sits just above its anchor
  };
  const B = H - dockBottom();
  const fits = b => b[0] > L && b[2] < R && b[1] > T && b[3] < B && !placed.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
  cand.forEach(c => {
    let b = boxOf(c);
    let ok = c.p <= 1 || fits(b);
    // a card with no room falls back to the plain name, which may still fit
    if (!ok && labels[c.id].element.firstChild.classList.contains('card')) { setCard(c.id, false); b = boxOf(c); ok = fits(b); }
    labels[c.id].visible = ok;
    if (ok) placed.push(b);
  });
  const cp = camera.position;
  vs.inside = mode3 && Math.hypot(cp.x, cp.z) < vs.outR * 0.95 && cp.y > vs.minY - 5 && cp.y < vs.maxY + 5;
  emit('view', vs);
}
function setCard(id, on) {
  const inner = labels[id].element.firstChild;
  if (inner.classList.contains('card') === on) return;
  inner.classList.toggle('card', on);
  inner.innerHTML = on ? cardHTML(id) : nodes[id].userData.nameHTML;
  delete labelSize[id];
}
function cardHTML(id) {
  const p = P[id], ph = portraitOf(id);
  return `${ph ? `<img src="${media(ph.file)}" alt="">` : ''}<div><b>${esc(p.name)}</b><small>${esc(lifeLine(id))}</small><i>${esc(relLabel(id))}</i></div>`;
}
// a real likeness only: skip envelopes, cards, certificates, clippings, gravestones and other documents
function portraitOf(id) {
  const docRe = /envelope|telegram|card|certificate|sticky|note|cover|title|clipping|obituary|letter|deed|will|register|census|record|book|page|map|grave|stone|marker|plaque|document|draft|form/i;
  const txt = m => m.file.split('/').pop() + ' ' + (m.title || '');
  const photos = arr(P[id].media).filter(m => /media\/photos\//.test(m.file));
  return photos.find(m => /portrait|carte|cdv|headshot/i.test(txt(m))) || photos.find(m => !docRe.test(txt(m))) || null;
}
// generation captions sit in a ruler at the left edge of the free area, level with the people of their layer on screen
// Each generation caption hangs off its own ring: from the ring's left-most point round the ring, the first spot
// where the caption covers nobody and no other caption. In 2D it sits at the left of its row.
function updateRuler(layerY, pts) {
  const W = innerWidth, H = innerHeight, T = topH(), Lmin = dockLeft(false) + 6, R = W - dockRight(), v = new THREE.Vector3();
  const placed = [];
  const clear = b => {
    if (b[0] < Lmin || b[2] > R || b[1] < T + 4 || b[3] > H - dockBottom() - 4) return false;
    if (placed.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] + 2 && b[3] > q[1] - 2)) return false;
    for (let i = 0; i < pts.length; i += 2) if (pts[i] > b[0] - 6 && pts[i] < b[2] + 6 && pts[i + 1] > b[1] - 6 && pts[i + 1] < b[3] + 6) return false;
    return true;
  };
  layerObjs.slice().sort((a, b) => b.g - a.g).forEach(o => {
    const el = o.el, w = el.offsetWidth || 180;
    let at = null;
    if (layerY[o.g]) {
      if (mode3) {
        const cands = [];
        for (let k = 0; k < 72; k++) {
          const a = k / 72 * Math.PI * 2;
          v.set(Math.cos(a) * o.r, o.g * LAYER, Math.sin(a) * o.r).project(camera);
          if (v.z < 1) cands.push({ x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H });
        }
        cands.sort((a, b) => a.x - b.x);
        // left half of the ring only, so the captions read as one column down the left side
        const mid = (cands[0].x + cands[cands.length - 1].x) / 2;
        for (const c of cands) {
          if (c.x > mid) break;
          const left = [c.x - w - 10, c.y - 11, c.x - 10, c.y + 11];
          if (clear(left)) { at = left; break; }
        }
      } else {
        v.set(0, o.g * LAYER * Y2D, 0).project(camera);
        const y = (1 - v.y) / 2 * H, b = [Lmin, y - 11, Lmin + w, y + 11];
        if (clear(b)) at = b;
      }
    }
    el.style.display = at ? '' : 'none';
    if (at) { el.style.transform = `translate(${Math.round(at[0])}px, ${Math.round(at[1] + 11)}px)`; placed.push(at); }
  });
  return placed;
}
const tmpV = new THREE.Vector3();
const $ = s => document.querySelector(s);
function topH() { return $('#topbar').offsetHeight; }
function dockLeft(withRuler = true) {
  if (innerWidth <= 700) return 0;
  const a = ['#legend', '#arrlist', '#listview'].map(s => $(s)).find(x => !x.hidden);
  return (a ? a.offsetWidth : 0) + (withRuler ? rulerW() : 0);
}
let _rw = 0;
function rulerW() { if (!_rw) { const w = Math.max(0, ...layerObjs.map(o => o.el.offsetWidth)); if (!w) return 200; _rw = w + 18; } return _rw; }
function dockRight() { return innerWidth > 700 && !$('#panel').hidden ? $('#panel').offsetWidth : 0; }
// Phone layout (700px wide or less): the person's page is a bottom sheet (half open, or full height; drag or tap its
// grip) and Fit, You, Relatives and Shared sit in a strip at the bottom, so the tree is framed in the space above them.
const narrow = () => innerWidth <= 700;
let sheetFull = false, sheetDrag = null;
function sheetH(full) { return full ? innerHeight - topH() - 20 : Math.round(Math.max(200, innerHeight * 0.42)); }
function curSheet() { return sheetDrag != null ? sheetDrag : sheetH(sheetFull); }
function dockBottom() {
  if (!narrow()) return 0;
  const v = $('#views'), vh = v.offsetHeight ? v.offsetHeight + 8 : 0;
  return vh + ($('#panel').hidden ? 0 : curSheet());
}

/* ---------- camera tweens ---------- */
let tween = null;
// "reduce motion" in the operating system: camera moves and morphs jump straight to the end, and the glow does not pulse
const calmMQ = matchMedia('(prefers-reduced-motion: reduce)'), calm = () => calmMQ.matches;
function flyTo(tgt, camPos, ms = 700) { if (calm()) ms = 1; tween = { t0: performance.now(), ms, fromT: controls.target.clone(), toT: tgt.clone(), fromC: camera.position.clone(), toC: camPos.clone() }; }
// people you have opened, for Back / Forward (Alt+Left / Alt+Right, or the arrows at the top of a person's page)
let hist = [], hpos = -1;
function focusPerson(id, fly = true, fromHist = false) {
  if (!fromHist && hist[hpos] !== id) { hist = hist.slice(0, hpos + 1); hist.push(id); hpos = hist.length - 1; }
  if (hiddenRel(id)) setRel(99); // opening someone the Relatives switch hides shows everyone again
  endSpot();
  focusId = id; focusSet = relevant(id); pulseUntil = performance.now() + 6000; // the glow breathes for a few seconds, then holds still
  const k = kin(id); if (k) k.path.forEach(x => focusSet.add(x)); // light the way from you to them
  const staged = k && k.path.length > 2 ? startStage(k.path) : (stopStage(), false); // ... one step at a time
  applyHighlight(); openPanel(id);
  if (staged) document.querySelectorAll('#panel .kinpath li').forEach((li, i, all) => { if (i < all.length - 1 && stageHide.has(k.path[i])) li.classList.add('pending'); }); $('#btnMayflower').classList.remove('on'); $('#btnNotable').classList.remove('on');
  emit('focus', id);
  // on a phone the page covers the lower part: frame the lit chain from you to them in the space above it
  if (fly && narrow() && k && k.path.length > 1) fitPoints(k.path.map(x => nodes[x].position.clone()), null, 700);
  else if (fly) {
    const p = nodes[id].position.clone();
    const dir = camera.position.clone().sub(controls.target).normalize();
    flyTo(p, p.clone().add(dir.multiplyScalar(mode3 ? 48 : 60)));
  }
}
function goHist(step) { const n = hpos + step; if (n < 0 || n >= hist.length) return; hpos = n; focusPerson(hist[n], true, true); }
function clearFocus() { endSpot(); stopStage(); focusId = null; focusSet = null; applyHighlight(); closePanel(); $('#btnMayflower').classList.remove('on'); $('#btnNotable').classList.remove('on'); emit('clear'); }

/* ---------- spotlight: light one family line, one person's descendants, or all of someone's lines; dim the rest ----------
   Nobody is hidden: the rest of the tree is only dimmed. Press the same control again, Esc, Reset or open someone
   else to end it. Uses the same lighting as a selection (focusSet). */
let spot = null; // {key, slot}
// Opening a person lights the chain from you to them one person at a time over about a second (the numbered steps
// on their page tick in step); the page itself opens at once. Instant with "reduce motion". Frames are asked for
// only by each step's change, so nothing runs once it is done.
const stageHide = new Set(); let stageT = null;
function stopStage() {
  clearTimeout(stageT); stageT = null;
  if (stageHide.size) { stageHide.clear(); document.querySelectorAll('#panel .kinpath li.pending').forEach(li => li.classList.remove('pending')); }
}
function startStage(path) {
  stopStage();
  if (calm() || path.length < 3) return false;
  path.slice(0, -1).forEach(x => stageHide.add(x));
  const ms = Math.max(50, Math.min(170, 1000 / (path.length - 1)));
  let i = 0;
  const step = () => {
    stageHide.delete(path[i]);
    const li = document.querySelectorAll('#panel .kinpath li')[i]; if (li) li.classList.remove('pending');
    applyHighlight(); i++;
    stageT = i < path.length - 1 ? setTimeout(step, ms) : null;
  };
  stageT = setTimeout(step, 60);
  return true;
}
function endSpot() {
  if (!spot) return; spot = null;
  document.querySelectorAll('.lineBtn.on, [data-spot].on').forEach(b => { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); });
  emit('spot', null);
}
function lightSet(set, key, keepFocus) {
  if (spot && spot.key === key) { // pressed again: back to how it was
    if (keepFocus && focusId) { const id = focusId; endSpot(); focusPerson(id, false, true); } else clearFocus();
    return false;
  }
  endSpot(); stopStage();
  if (!keepFocus) { focusId = null; closePanel(); }
  focusSet = new Set(set); spot = { key };
  $('#btnMayflower').classList.remove('on'); $('#btnNotable').classList.remove('on');
  applyHighlight();
  fitView(new Set([...focusSet].filter(id => P[id] && !hiddenRel(id))));
  return true;
}
// a family line: 'layout' = the slice of the ring plan (this view's four grandparent lines); 'family' = the colour
// family of the Legend (Maxwell's four grandparents' lines, as the colours are)
function lightLine(slot, kind) {
  const set = kind === 'layout' ? ids.filter(id => line[id] === slot) : ids.filter(id => BRANCH[id] === slot || (ROOT === HOME_ROOT && line[id] === slot));
  if (lightSet(set, kind + ':' + slot)) {
    spot.slot = kind === 'layout' ? slot : null;
    document.querySelectorAll(`.lineBtn[data-line="${slot}"]`).forEach(b => { if (kind === 'family') { b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); } });
    emit('spot', spot.slot);
    const name = kind === 'layout' ? LINE_NAME[slot] : HOME_LINE_NAME[slot];
    toast(`The ${esc(name)} line is lit (${set.filter(id => !hiddenRel(id)).length} people); the rest is dimmed, not hidden. Press it again or Esc to clear.`, 4500);
  }
}
// a person and everyone below them
function lightDescendants(id) {
  const on = lightSet([id, ...descendantsOf(id)], 'desc:' + id, true);
  document.querySelectorAll('[data-spot="desc"]').forEach(b => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
}
// every line by which an ancestor comes down to the centre person (cousin marriages), all at once
function lightAllLines(id) {
  const set = [id, ROOT, ...[...descendantsOf(id)].filter(x => rootUp.has(x))];
  const on = lightSet(set, 'lines:' + id, true);
  document.querySelectorAll('[data-spot="lines"]').forEach(b => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
}
document.addEventListener('click', e => { const b = e.target.closest('.lineBtn[data-line]'); if (b) lightLine(b.dataset.line, 'family'); });

/* ---------- 2D / 3D morph ---------- */
let morph = null;
function setMode(three) {
  mode3 = three;
  morph = { t0: performance.now(), ms: calm() ? 1 : 900, from: {}, to: three ? pos3 : pos2 };
  ids.forEach(id => morph.from[id] = nodes[id].position.clone());
  // per-line copies of shared ancestors morph with everyone else
  morph.extra = ghostIds.map(gid => ({ m: nodes[gid], from: nodes[gid].position.clone(), to: (three ? pos3 : pos2)[gid] }));
  ringObj.visible = three; invalidate();
  controls.enableRotate = three; applyScheme();
  document.body.classList.toggle('flat', !three);
  const fb = $('#btnFlat'); if (fb) { fb.textContent = three ? 'Flat' : '3D'; fb.setAttribute('aria-pressed', !three); fb.classList.toggle('on', !three);
    fb.title = three ? 'Open the cone out flat: one generation per row, no turning, pan and zoom only (D)' : 'Back to the 3D tree (D)'; }
  if (three) goHome(900);
  else fitPoints(ids.map(i => pos2[i]), new THREE.Vector3(0, 0, 1), 900);
  emit('mode', three);
}

/* ---------- views: fit and the standard orientations (Solid Edge style) ---------- */
function fitPoints(pts, dir, ms = 700) {
  const box = new THREE.Box3(); pts.forEach(p => box.expandByPoint(p));
  const c = box.getCenter(new THREE.Vector3());
  const d = (dir || camera.position.clone().sub(controls.target)).clone().normalize();
  // fit the box as seen along d: project its corners onto the camera's right and up axes
  const up = Math.abs(d.y) > 0.98 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(up, d).normalize(), upv = new THREE.Vector3().crossVectors(d, right);
  const freeW = Math.max(200, innerWidth - dockLeft() - dockRight()), freeH = Math.max(160, innerHeight - topH() - dockBottom());
  const tv = Math.tan(deg(camera.fov) / 2) * freeH / innerHeight * 0.9, th = Math.tan(deg(camera.fov) / 2) * freeW / innerHeight * 0.82;
  // smallest distance at which every point is inside the free area: D >= depth + offset / tan(half-angle)
  let dist = 12; const q = new THREE.Vector3();
  pts.forEach(p => { q.copy(p).sub(c); dist = Math.max(dist, q.dot(d) + Math.max(Math.abs(q.dot(right)) / th, Math.abs(q.dot(upv)) / tv)); });
  flyTo(c, c.clone().add(d.multiplyScalar(dist)), ms);
}
function fitView(set, dir, ms) { fitPoints((set ? [...set] : ids).map(id => (mode3 ? pos3 : pos2)[id]), dir, ms); }
// the opening view frames the direct line and close relatives (the outer bands of distant cousins would
// otherwise shrink the tree into a corner); Fit still frames everything shown
function goHome(ms = 700) {
  const core = ids.filter(id => !hiddenRel(id) && (hop[id] == null ? 99 : hop[id]) <= 2);
  if (!mode3) { fitPoints((core.length ? core : ids).map(id => pos2[id]), new THREE.Vector3(0, 0, 1), ms); return; } // the flat view: straight on
  fitPoints((core.length ? core : ids).map(id => pos3[id]), HOME.pos.clone().sub(HOME.tgt), ms);
}
const VIEWS = { front: [0, 0, 1], back: [0, 0, -1], right: [1, 0, 0], left: [-1, 0, 0], top: [0.001, 1, 0.003], bottom: [0.001, -1, 0.003], iso: [1, 0.82, 1], dimetric: [0.42, 0.34, 1], trimetric: [0.62, 0.42, 1] };
function setView(v) {
  if (v === 'me') return focusPerson(ROOT);
  if (v === 'fit') return fitView(activeSet());
  if (v === 'flat') return setMode(!mode3); // the flat view and back (the Flat / 3D button, or D)
  if (!mode3) return;
  fitView(activeSet(), new THREE.Vector3(...VIEWS[v]));
}

/* ---------- picking ---------- */
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
const tip = document.getElementById('tip');
function pick(ev) {
  const r = renderer.domElement.getBoundingClientRect();
  mouse.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  // the spheres are drawn in batches, so the ray is tested against each visible lit sphere directly (nearest wins)
  const s = activeSet(), o = ray.ray.origin, d = ray.ray.direction;
  let best = null, bt = Infinity;
  const test = x => {
    const m = nodes[x]; if (!m.visible) return;
    const b = baseOf(x); if (s && !s.has(b)) return;
    const r = m.scale.x, ox = m.position.x - o.x, oy = m.position.y - o.y, oz = m.position.z - o.z;
    const tc = ox * d.x + oy * d.y + oz * d.z; if (tc < 0) return;
    const d2 = ox * ox + oy * oy + oz * oz - tc * tc; if (d2 > r * r) return;
    const th = tc - Math.sqrt(r * r - d2); if (th < bt) { bt = th; best = b; }
  };
  ids.forEach(test); ghostIds.forEach(test);
  if (!best && ev.pointerType === 'touch') best = pickNear(ev.clientX - r.left, ev.clientY - r.top, r.width, r.height, s);
  return best; // a per-line copy opens the person themself
}
// a finger is wider than a sphere: on touch, a tap that hits nobody opens the nearest person shown within about
// 22 pixels; when two are about as near, someone on the direct line wins
function pickNear(x, y, w, h, s) {
  let best = null, bd = 22 * 22, bDirect = false;
  const v = new THREE.Vector3();
  const test = id => {
    const m = nodes[id]; if (!m.visible) return;
    const b = baseOf(id); if (s && !s.has(b)) return;
    v.copy(m.position).project(camera); if (v.z > 1) return;
    const dx = (v.x + 1) / 2 * w - x, dy = (1 - v.y) / 2 * h - y, d2 = dx * dx + dy * dy;
    if (d2 > 22 * 22) return;
    const isD = direct.has(b);
    // nearer wins, but within about 4 pixels of each other the direct line is preferred
    const near = Math.sqrt(d2), cur = Math.sqrt(bd);
    if (!best || (isD && !bDirect ? near < cur + 4 : !isD && bDirect ? near < cur - 4 : near < cur)) { best = b; bd = d2; bDirect = isD; }
  };
  ids.forEach(test); ghostIds.forEach(test);
  return best;
}
let downAt = null;
renderer.domElement.addEventListener('pointerdown', e => { downAt = e.button === 0 ? [e.clientX, e.clientY] : null; });
// Solid Edge controls turn with the middle button, so a left-drag does nothing. After two such drags, offer the
// standard controls once per visit (the choice stays the visitor's; nothing switches by itself).
let leftDrags = 0, stdOffered = false;
renderer.domElement.addEventListener('pointerup', e => {
  if (e.button !== 0 || !downAt || e.pointerType !== 'mouse' || scheme !== 'se' || stdOffered) return;
  if (Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 30 && ++leftDrags >= 2) {
    stdOffered = true;
    toast('Dragging with the left button does nothing with Solid Edge controls (the middle button turns the tree). <button type="button" data-std>Switch to standard mouse controls</button>', 9000);
  }
});
document.addEventListener('click', e => { if (e.target.closest('#toast [data-std]')) { setScheme('std'); toast('Standard mouse controls: left-drag turns, right-drag pans, the wheel zooms. Press <b>?</b> to switch back.', 5000); } });
renderer.domElement.addEventListener('pointerup', e => {
  if (e.button !== 0 || !downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
  const id = pick(e); if (id) focusPerson(id);
});
renderer.domElement.addEventListener('dblclick', e => { if (!pick(e)) clearFocus(); });

/* ---------- Solid Edge navigation ----------
   middle-drag rotate · Shift+middle-drag pan · Ctrl+middle-drag zoom · Alt+middle-drag zoom to area
   wheel zoom about the cursor (forward = out) · double-click middle = fit · left click selects
   arrows rotate · Ctrl+arrows zoom · Ctrl+Shift+arrows pan · Ctrl+F/T/R/L/K/B/I/J/M standard views */
controls.enableZoom = false;
controls.rotateSpeed = 0.9;
// Mouse scheme: Solid Edge (default) or Standard (left-drag rotate, right-drag pan, wheel forward zooms in),
// for family members who don't use CAD. The choice is remembered in this browser.
let scheme = 'se';
try { scheme = localStorage.getItem('treeMouse') || 'se'; } catch (err) { /* private window: keep the default */ }
function applyScheme() {
  const std = scheme === 'std';
  controls.mouseButtons = std ? { LEFT: mode3 ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN }
    : { LEFT: -1, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: -1 };
  controls.touches = { ONE: mode3 ? THREE.TOUCH.ROTATE : THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
  // the legend's controls table and the Fit button's tooltip follow the scheme (the help screen is built from the same rows)
  $('#keysHead').textContent = std ? 'Controls (standard mouse)' : 'Controls (as in Solid Edge)';
  $('#keysTable').innerHTML = schemeRows(!std).concat([['Click', 'Open a person'], ['Esc', 'Clear the selection'], ['T', 'Top view: the rings seen from above' + (std ? '' : ' (the browser keeps Ctrl+T for a new tab)')], ['D', 'Flat view and back (also the Flat button)']])
    .map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
  $('#keysHint').innerHTML = `Press <b>?</b> for all shortcuts, or to switch to ${std ? 'Solid Edge mouse controls (middle-drag rotates)' : 'standard mouse controls (left-drag rotates)'}.`;
  $('#views [data-v="fit"]').title = std ? 'Fit (F or Home)' : 'Fit (F, or double-click the middle button)';
}
// mouse and keyboard rows for a scheme; the Ctrl + letter views are Solid Edge only (in Standard the browser keeps Ctrl+F, Ctrl+R and the rest)
function schemeRows(se) {
  return se
    ? [['Middle-drag', 'Rotate'], ['Shift + middle-drag', 'Pan'], ['Ctrl + middle-drag', 'Zoom (drag up = in)'], ['Alt + middle-drag', 'Zoom to an area'],
      ['Wheel', 'Zoom at the cursor (forward = out)'], ['Double-click middle', 'Fit everything'], ['Arrow keys', 'Rotate 15°'], ['Ctrl + arrows', 'Zoom'], ['Ctrl + Shift + arrows', 'Pan'],
      ['Ctrl + F / R / L / K / B', 'Front, right, left, back and bottom views'], ['Ctrl + I / J / M', 'Iso, dimetric and trimetric views']]
    : [['Left-drag', 'Rotate'], ['Right-drag or middle-drag', 'Pan'], ['Wheel', 'Zoom at the cursor (forward = in)'], ['Arrow keys', 'Rotate 15°'], ['Ctrl + arrows', 'Zoom']];
}
function setScheme(s) { scheme = s; try { localStorage.setItem('treeMouse', s); } catch (err) { /* ignore */ } applyScheme(); }
applyScheme();
// touch: pinch zoom goes through OrbitControls; mouse wheels keep using zoomAt (so the two never double up)
renderer.domElement.addEventListener('pointerdown', e => { controls.enableZoom = e.pointerType === 'touch'; }, true);
stage.addEventListener('wheel', () => { controls.enableZoom = false; }, { capture: true, passive: true });
renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
function screenToPlane(cx, cy) {
  const r = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), controls.target);
  const p = new THREE.Vector3();
  return ray.ray.intersectPlane(plane, p) ? p : controls.target.clone();
}
function zoomAt(f, cx, cy) {
  const dist = camera.position.distanceTo(controls.target);
  const nd = THREE.MathUtils.clamp(dist * f, 1.2, 1200); f = nd / dist;
  const c = cx == null ? controls.target.clone() : screenToPlane(cx, cy);
  tween = null;
  controls.target.sub(c).multiplyScalar(f).add(c);
  camera.position.sub(c).multiplyScalar(f).add(c);
}
function panBy(dx, dy) {
  const dist = camera.position.distanceTo(controls.target) * 0.12;
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0), up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
  const m = right.multiplyScalar(dx * dist).add(up.multiplyScalar(-dy * dist));
  flyTo(controls.target.clone().add(m), camera.position.clone().add(m), 200);
}
function rotateBy(dx, dy, step) {
  const off = camera.position.clone().sub(controls.target), s = new THREE.Spherical().setFromVector3(off);
  s.theta -= deg(dx * step); s.phi = THREE.MathUtils.clamp(s.phi + deg(dy * step), 0.02, Math.PI - 0.02);
  flyTo(controls.target.clone(), new THREE.Vector3().setFromSpherical(s).add(controls.target), 220);
}
renderer.domElement.addEventListener('wheel', e => {
  e.preventDefault();
  const dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
  zoomAt(Math.exp((scheme === 'std' ? 1 : -1) * dy * 0.0012), e.clientX, e.clientY); // Solid Edge: wheel forward zooms out; Standard: in
}, { passive: false });
let mmbLast = 0, mmbAt = null;
const zbox = document.getElementById('zoombox');
stage.addEventListener('pointerdown', e => {
  if (scheme !== 'se' || e.pointerType !== 'mouse' || e.button !== 1) return;
  e.preventDefault();
  const now = performance.now();
  if (now - mmbLast < 350 && mmbAt && Math.hypot(e.clientX - mmbAt[0], e.clientY - mmbAt[1]) < 6 && !e.ctrlKey && !e.altKey && !e.shiftKey) {
    mmbLast = 0; e.stopImmediatePropagation(); setView('fit'); return;
  }
  mmbLast = now; mmbAt = [e.clientX, e.clientY];
  if (e.altKey) { e.stopImmediatePropagation(); dragTool(e, 'box'); return; }
  if (e.ctrlKey) { e.stopImmediatePropagation(); dragTool(e, 'zoom'); return; }
  // OrbitControls: ROTATE turns into pan when Shift is held; in 2D a plain middle-drag pans
  controls.mouseButtons.MIDDLE = mode3 || e.shiftKey ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN;
}, true);
function dragTool(e0, kind) {
  let last = e0.clientY;
  const move = e => {
    if (kind === 'zoom') { zoomAt(Math.exp((e.clientY - last) * 0.006)); last = e.clientY; } // drag up = zoom in
    else {
      const x = Math.min(e.clientX, e0.clientX), y = Math.min(e.clientY, e0.clientY);
      Object.assign(zbox.style, { left: x + 'px', top: y + 'px', width: Math.abs(e.clientX - e0.clientX) + 'px', height: Math.abs(e.clientY - e0.clientY) + 'px' });
      zbox.hidden = false;
    }
  };
  const up = e => {
    removeEventListener('pointermove', move, true); removeEventListener('pointerup', up, true);
    if (kind !== 'box') return;
    zbox.hidden = true;
    const w = Math.abs(e.clientX - e0.clientX), h = Math.abs(e.clientY - e0.clientY);
    if (w < 8 || h < 8) return;
    const c = screenToPlane((e.clientX + e0.clientX) / 2, (e.clientY + e0.clientY) / 2);
    const freeW = innerWidth - dockLeft() - dockRight(), freeH = innerHeight - topH() - dockBottom();
    const f = Math.max(w / freeW, h / freeH);
    const off = camera.position.clone().sub(controls.target).multiplyScalar(Math.max(f, 0.02));
    flyTo(c, c.clone().add(off), 450);
  };
  addEventListener('pointermove', move, true); addEventListener('pointerup', up, true);
}
document.addEventListener('keydown', e => {
  if (e.target.closest && e.target.closest('input, textarea, select')) return;
  // with the help screen open only ? and Esc act; in a page or list, plain arrows scroll it instead of turning the tree
  if (!$('#help').hidden && e.key !== 'Escape' && e.key !== '?') return;
  if (e.target.closest && e.target.closest('#panel, #legend, #arrlist, #listview, #chart, #help, #timeline') && e.key.startsWith('Arrow') && !e.ctrlKey && !e.altKey) return;
  // Ctrl + letter views in Solid Edge mode only; in Standard the browser keeps Ctrl+F (find), Ctrl+R (reload) and the rest
  if (scheme === 'se' && e.ctrlKey && !e.altKey && !e.shiftKey) {
    const v = { f: 'front', t: 'top', b: 'bottom', r: 'right', l: 'left', k: 'back', i: 'iso', j: 'dimetric', m: 'trimetric' }[e.key.toLowerCase()];
    if (v) { e.preventDefault(); setView(v); return; }
  }
  if (!e.ctrlKey && !e.metaKey) {
    if (e.key === '/') { e.preventDefault(); sIn.focus(); sIn.select(); return; }
    if (e.key === '?') { toggleHelp(); return; }
    if (e.key === 'y' || e.key === 'Y') { focusPerson(ROOT); return; }
    if ((e.key === 'o' || e.key === 'O') && !e.altKey) { showLeft($('#listview').hidden ? 'list' : null); return; }
    if ((e.key === 'f' || e.key === 'Home') && !e.altKey) { setView('fit'); return; }
    if ((e.key === 't' || e.key === 'T') && !e.altKey) { setView('top'); return; }
    if ((e.key === 'd' || e.key === 'D') && !e.altKey) { setView('flat'); return; }
    if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); goHist(e.key === 'ArrowLeft' ? -1 : 1); return; }
  }
  if (!e.key.startsWith('Arrow')) return;
  e.preventDefault();
  const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
  if (e.ctrlKey && e.shiftKey) panBy(dx, dy);
  else if (e.ctrlKey) { if (dy) zoomAt(dy < 0 ? 0.8 : 1.25); }
  else if (mode3) rotateBy(dx, dy, 15);
  else panBy(dx, dy);
});

renderer.domElement.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') return; // no hover on touch: a drag would leave a tooltip under the finger
  const id = pick(e);
  if (id !== hoverId) { hoverId = id; applyHighlight(); renderer.domElement.style.cursor = id ? 'pointer' : 'default'; }
  if (id) {
    const p = P[id]; tip.hidden = false;
    const at = ageText(id);
    tip.innerHTML = `<b>${esc(p.name)}</b><br>${esc(lifeLine(id))}${at ? `<br>${esc(at)}` : ''}<br><small>${esc(relLabel(id))}</small>`;
    // kept inside the window near the right and bottom edges
    tip.style.left = Math.max(4, Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8)) + 'px';
    tip.style.top = Math.max(4, Math.min(e.clientY + 12, innerHeight - tip.offsetHeight - 8)) + 'px';
  } else tip.hidden = true;
});
// leaving the tree (onto a page, a list or out of the window) drops the tooltip and the hover highlight
renderer.domElement.addEventListener('pointerleave', () => {
  tip.hidden = true;
  if (hoverId && !document.body.classList.contains('flying')) { hoverId = null; applyHighlight(); renderer.domElement.style.cursor = 'default'; }
});

/* ---------- UI wiring ---------- */
// the Relatives slider: 0 = the direct line only, 1-6 = that many steps out from it, 7 = everyone
function setRel(n, save = true) {
  // only Maxwell's own view saves the setting; seen as someone else it lasts until the view changes (so do the
  // lighter drawing's level and a level from a link: save = false)
  relLimit = n; if (save && ROOT === HOME_ROOT) { try { localStorage.setItem('treeRel', String(n)); } catch (err) { /* ignore */ } }
  const v = n >= 99 ? 7 : n; $('#relRange').value = v;
  applyHighlight();
  const shown = ids.filter(id => !hiddenRel(id)).length;
  // the count stays on the readout ("37 of 2,365 people"), so it is always visible that nobody is gone for good
  const all = ids.length.toLocaleString('en-US');
  $('#relLabel').innerHTML = `<b>${v === 7 ? 'Everyone' : v === 0 ? 'Direct line' : `${v} step${v > 1 ? 's' : ''} out`}</b>${shown === ids.length ? `${all}<span class="pp"> people</span>` : `${shown.toLocaleString('en-US')} of ${all}<span class="pp"> people</span>`}`;
  emit('rel', relLimit);
}
$('#relRange').oninput = e => { const v = +e.target.value; setRel(v >= 7 ? 99 : v); };
if (ROOT !== HOME_ROOT) relLimit = autoRelLevel(); // opened as someone else (?root= or remembered): their own level
// a link to a view may give the Relatives level (?rel=0 to 6, or all); it is used, not saved
const urlRel = URLQ.get('rel');
if (urlRel != null && (urlRel === 'all' || /^[0-6]$/.test(urlRel))) setRel(urlRel === 'all' ? 99 : +urlRel, false);
else setRel(relLimit);
$('#btnReset').onclick = () => { playYear(false); clearFocus(); arrivalsOn = false; yearOn = false; $('#btnArrivals').classList.remove('on'); $('#btnTimeline').classList.remove('on'); $('#btnMayflower').classList.remove('on'); $('#timeline').hidden = true; $('#arrlist').hidden = true; setOffset(); applyHighlight(); emit('year', false, yearVal); emit('arrivals', false); emit('reset'); if (!mode3) setMode(true); else goHome(); };
// "This is me": rebuild the whole tree around another person and morph into the new shape. A spinner shows while
// the new layout is worked out; then every person glides from where they were to where they now belong, the
// spheres grow or shrink as people join or leave the direct line, and the camera refits. Colours never change.
function spinner(on, text) {
  const s = $('#spinner');
  // no requestAnimationFrame here: a late frame callback could re-show the overlay after it was hidden and block every click
  clearTimeout(spinner.t);
  if (on) { s.querySelector('.cap').textContent = text || ''; s.hidden = false; void s.offsetWidth; s.classList.add('on'); }
  else { s.classList.remove('on'); spinner.t = setTimeout(() => { s.hidden = true; }, 350); }
}
// recompute everything for the current settings (centre person, shared-ancestor mode) and morph into it
let relayoutBusy = false; // "This is me" and Shared are ignored until the layout in progress is worked out
// After "This is me" on someone else, the Relatives level is chosen for them so they are not buried in the crowd:
// aim for at most four times their direct line (never under 120 or over 400 people) and show the furthest level
// (1 to 6 steps out, or everyone) that stays within that, but never less than 1 step out. This is not saved;
// returning to Maxwell puts back the setting he had before (userRel).
function autoRelLevel() {
  const target = Math.min(400, Math.max(120, 4 * direct.size));
  const cnt = L => ids.reduce((n, id) => n + (direct.has(id) || (hop[id] == null ? 99 : hop[id]) <= L ? 1 : 0), 0);
  if (cnt(99) <= target) return 99;
  let best = 1; for (let L = 2; L <= 6; L++) if (cnt(L) <= target) best = L;
  return best;
}
const relWords = n => n >= 99 ? 'everyone' : n === 0 ? 'the direct line' : `${n} step${n > 1 ? 's' : ''} out`;
function toast(html, ms = 5000) {
  const t = $('#toast'); t.innerHTML = html; t.hidden = false; t.classList.remove('out');
  clearTimeout(toast.a); clearTimeout(toast.b);
  toast.a = setTimeout(() => t.classList.add('out'), ms); toast.b = setTimeout(() => { t.hidden = true; }, ms + 800);
}
function relayout(msg, newRoot) {
  relayoutBusy = true;
  spinner(true, msg);
  // let the spinner paint before the layout work (a few hundred milliseconds) blocks the page
  setTimeout(() => {
    const t0 = performance.now();
    clearFocus(); hist = []; hpos = -1;
    const fromPos = {}, fromScale = {};
    ids.forEach(x => { fromPos[x] = nodes[x].position.clone(); fromScale[x] = nodes[x].scale.x; });
    computeRelations(); computeLayout();
    buildRings(); styleNodes(); buildGhosts(null); buildEdges(); updateEdges(cur);
    ids.forEach(x => setCard(x, false));
    // a new centre person: their own Relatives level (see autoRelLevel); back to Maxwell: his previous setting
    if (newRoot) relLimit = ROOT === HOME_ROOT ? userRel : autoRelLevel();
    updateBanner(); setRel(relLimit);
    const toScale = {}; ids.forEach(x => { toScale[x] = nodeR(x); });
    const extra = ghostIds.map(gid => ({ m: nodes[gid], from: nodes[gid].position.clone(), to: (mode3 ? pos3 : pos2)[gid] }));
    const wait = Math.max(0, 450 - (performance.now() - t0)); // keep the spinner up long enough to read
    setTimeout(() => {
      spinner(false); relayoutBusy = false;
      morph = { t0: performance.now(), ms: calm() ? 1 : 1800, from: fromPos, to: mode3 ? pos3 : pos2, s0: fromScale, s1: toScale, extra };
      emit('relayout');
      // reopen the centre person's page ("This is you"), so the view frames the tree beside it
      if (newRoot) focusPerson(ROOT, false);
      if (mode3) goHome(1800); else fitPoints(ids.map(i => pos2[i]), new THREE.Vector3(0, 0, 1), 1800);
      if (newRoot && ROOT !== HOME_ROOT && relLimit < 99) {
        const shown = ids.filter(id => !hiddenRel(id)).length;
        toast(`Showing ${esc(P[ROOT].name)}’s close family: relatives up to ${relWords(relLimit)} (${shown} of ${ids.length} people). Drag <b>Relatives</b> up to see everyone.`, 7000);
      }
    }, wait);
  }, 60);
}
function setRoot(id) {
  if (!P[id] || id === ROOT || relayoutBusy) return;
  const home = id === HOME_ROOT;
  try { if (home) localStorage.removeItem('treeRoot'); else localStorage.setItem('treeRoot', id); } catch (err) { /* ignore */ }
  const u = new URL(location.href); if (home) u.searchParams.delete('root'); else u.searchParams.set('root', id);
  history.replaceState(null, '', u.toString());
  if (ROOT === HOME_ROOT) userRel = relLimit; // leaving Maxwell's own view: remember his Relatives setting
  ROOT = id;
  relayout(`Rearranging the tree around ${P[id].name}`, true);
}
// Shared ancestors: Once / Per line
function setRepeat(on) {
  if (relayoutBusy) return;
  REPEAT = on; try { localStorage.setItem('treeRepeat', on ? '1' : '0'); } catch (err) { /* ignore */ }
  $('#btnRepeat').textContent = on ? 'Per line' : 'Once'; $('#btnRepeat').classList.toggle('on', on);
  relayout(on ? 'Drawing shared ancestors once per line' : 'Drawing each shared ancestor once');
}
$('#btnRepeat').textContent = REPEAT ? 'Per line' : 'Once'; $('#btnRepeat').classList.toggle('on', REPEAT);
$('#btnRepeat').onclick = () => setRepeat(!REPEAT);
// the Legend's "Shared ancestors": how many people are ancestors of the centre person more than once, and who
function updateSharedLegend() {
  const list = [...MULTI.keys()].sort((a, b) => MULTI.get(b) - MULTI.get(a) || estYear(a) - estYear(b));
  const you = ROOT === HOME_ROOT ? 'your' : esc(P[ROOT].name) + '’s';
  $('#sharedText').innerHTML = list.length
    ? `Double outline: ${list.length} people are ${you} ancestors more than once (cousin marriages)${REPEAT ? '. Shown with Shared: Once; in Per line each extra line ends at a copy marked ↺.' : ', drawn once where their lines meet.'}`
    : `Double outline: an ancestor through more than one line (there are none in ${you} tree).`;
  $('#sharedList').hidden = !list.length;
  $('#sharedList summary').textContent = `The ${list.length} shared ancestors`;
  $('#sharedList .sl').innerHTML = list.map(id => `<div>${linkTo(id)} <small>${MULTI.get(id)} lines</small></div>`).join('');
}
$('#sharedList').addEventListener('click', e => { const b = e.target.closest('button.link'); if (b) focusPerson(b.dataset.id); });
function updateBanner() {
  updateSharedLegend();
  document.querySelectorAll('#legend [data-line]').forEach(s => { s.textContent = HOME_LINE_NAME[s.dataset.line]; });
  const b = $('#viewas');
  document.title = ROOT === HOME_ROOT ? 'Moore Family Tree' : `${P[ROOT].name} · Moore Family Tree`;
  if (ROOT === HOME_ROOT) { b.hidden = true; return; }
  b.innerHTML = `Viewing as <b>${esc(P[ROOT].name)}</b> <button class="back" title="Rearrange the tree around ${esc(P[HOME_ROOT].name)} again">Back to ${esc(shortName(P[HOME_ROOT].name).split(' ')[0])}</button>`
    + `<button class="copylink" data-copylink title="Copy a link that opens the tree as ${esc(P[ROOT].name)} sees it, as it is now (selected person, Relatives, Shared, year)">Copy link</button>`;
  b.hidden = false; b.querySelector('button.back').onclick = () => setRoot(HOME_ROOT);
}
updateBanner();
$('#axesLegend').innerHTML = axesHTML('l');
// What the three directions mean: a small line drawing of the cone with three arrows (top of the Legend and the help)
function axesHTML(k) {
  const a = `ax${k}`;
  return `<figure class="axes"><svg viewBox="0 0 250 132" role="img" aria-labelledby="${a}t"><title id="${a}t">The tree is a cone: up is further back in time, around is which grandparent's family, outward is more distant relatives</title>
    <defs><marker id="${a}m" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="var(--accent)"/></marker></defs>
    <g fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="1">
      <ellipse cx="118" cy="26" rx="66" ry="13"/><ellipse cx="118" cy="62" rx="42" ry="8.5"/><ellipse cx="118" cy="94" rx="20" ry="4"/>
      <line x1="52" y1="26" x2="118" y2="120"/><line x1="184" y1="26" x2="118" y2="120"/></g>
    <circle cx="118" cy="120" r="4" fill="currentColor"/><text x="128" y="124" class="ax-you">you</text>
    <g fill="none" stroke="var(--accent)" stroke-width="1.6">
      <path d="M22 118V18" marker-end="url(#${a}m)"/>
      <path d="M78 36.5Q118 47 158 36.5" marker-end="url(#${a}m)"/>
      <path d="M160 64H222" marker-end="url(#${a}m)"/></g>
    <text x="28" y="22" class="ax-l">up</text><text x="100" y="55" class="ax-l">around</text><text x="186" y="58" class="ax-l">outward</text></svg>
    <figcaption><b>Up:</b> further back in time, a generation per ring. <b>Around:</b> which grandparent’s family. <b>Outward:</b> more distant relatives. Every place has a reason; nothing is placed by chance.</figcaption></figure>`;
}
// "Tree as of 5 Dec 2026": when data.js was built (its own stamp), else the date the server gives for the file
let treeAsOf = '';
(function () {
  const fmt = d => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const m = String(D.built || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) { treeAsOf = fmt(new Date(+m[1], +m[2] - 1, +m[3])); return; }
  try { fetch('data.js', { method: 'HEAD' }).then(r => { const lm = r.headers.get('Last-Modified'); if (lm) treeAsOf = fmt(new Date(lm)); }).catch(() => {}); } catch (err) { /* opened from a file: no date */ }
})();
// help: controls for the chosen mouse scheme, the switch between schemes, and how to read the tree
function helpHTML() {
  const se = scheme === 'se';
  const rows = schemeRows(se);
  const common = [['Click a person', 'Open their page'], ['Double-click empty space, or Esc', 'Clear the selection'], ['/', 'Search for a person'],
    ['Y', 'Go to you'], ['F or Home', 'Fit the view'], ['T', 'Top view: the rings seen from above (a ring chart)'],
    ['D, or the Flat button', 'Open the cone out flat, one generation per row (pan and zoom only); again for 3D'],
    ['Relatives slider (right edge)', 'From the direct line only, through 1, 2, 3… steps out, to everyone'],
    ['Alt + ← / →', 'Back and forward through the people you opened'],
    ['✈ Fly … to you (on a person’s page)', 'The camera travels generation by generation from them to you; ‹ › or ← → step, Space pauses, Esc stops'],
    ['C', 'Family chart of the selected person: grandparents to grandchildren'], ['M', 'Map of where the family lived'],
    ['L', 'Timeline with lifespan bars; drag its year scale, or focus it and use the arrow keys'], ['O', 'The tree as a plain list (keyboard and screen reader friendly)'],
    ['P', 'Save a high-resolution picture of the view'], ['?', 'Show or hide this help'],
    ['On a phone or tablet', 'One finger rotates; pinch to zoom; two fingers drag to pan']];
  return `<button class="x" aria-label="Close">×</button><h2>Getting around</h2>${treeAsOf ? `<p class="asof">Tree as of ${esc(treeAsOf)}: what the family files held when this copy was made.</p>` : ''}
    ${axesHTML('h')}
    <div class="scheme">Mouse controls:
      <label><input type="radio" name="sch" value="se" ${se ? 'checked' : ''}> Solid Edge</label>
      <label><input type="radio" name="sch" value="std" ${se ? '' : 'checked'}> Standard (left-drag rotates)</label></div>
    <div class="scheme">Ring plan (bottom right: the tree seen from above, where you are and which way you look):
      <label><input type="checkbox" id="planPref" ${!window.__tree || !window.__tree.planPref || window.__tree.planPref.get() ? 'checked' : ''}> Show it</label></div>
    <table>${rows.concat(common).map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>
    <h3>Reading the tree</h3>
    <p>Each ring is a generation: you are at the bottom and your ancestors widen out above you. The bright tubes are your direct line, one from each parent down to the child; thicker and brighter means stronger evidence for that link. Zoom in close and the nearest people show a card with their picture, dates and how they are related to you. Click anyone to read their story; the top of their page shows the chain of people that connects you to them.</p>`;
}
function toggleHelp(force) {
  const h = $('#help'), show = force != null ? force : h.hidden;
  if (show) {
    h.querySelector('.box').innerHTML = helpHTML();
    h.querySelector('.x').onclick = () => toggleHelp(false);
    h.querySelectorAll('input[name=sch]').forEach(r => r.onchange = () => { setScheme(r.value); toggleHelp(true); });
    const pp = h.querySelector('#planPref'); if (pp) pp.onchange = () => { if (window.__tree.planPref) window.__tree.planPref.set(pp.checked); };
  }
  h.hidden = !show; $('#btnHelp').classList.toggle('on', show);
  try { localStorage.setItem('treeHelpSeen', '1'); } catch (err) { /* ignore */ }
}
$('#btnHelp').onclick = () => toggleHelp();
$('#help').onclick = e => { if (e.target.id === 'help') toggleHelp(false); };
(function firstVisitTip() {
  let seen = false; try { seen = !!localStorage.getItem('treeHelpSeen'); } catch (err) { /* ignore */ }
  if (seen) return;
  const t = $('#toast'); t.innerHTML = 'Press <b>?</b> for controls (Solid Edge or standard mouse) · <b>/</b> to search'; t.hidden = false;
  setTimeout(() => t.classList.add('out'), 7000); setTimeout(() => { t.hidden = true; }, 7800);
})();
// the legend, the arrivals list and the list view share the left dock; the tree recentres in the space left over
function showLeft(which) {
  const lg = which === 'legend', ar = which === 'arrivals', ls = which === 'list';
  const wasList = !$('#listview').hidden;
  $('#legend').hidden = !lg; $('#btnLegend').classList.toggle('on', lg); $('#btnLegend').setAttribute('aria-pressed', lg);
  $('#arrlist').hidden = !ar; arrivalsOn = ar; $('#btnArrivals').classList.toggle('on', ar); $('#btnArrivals').setAttribute('aria-pressed', ar);
  $('#listview').hidden = !ls; $('#btnList').classList.toggle('on', ls); $('#btnList').setAttribute('aria-pressed', ls);
  setOffset(); applyHighlight(); emit('arrivals', ar);
  if (ls !== wasList) emit('list', ls);
}
$('#btnLegend').onclick = () => showLeft($('#legend').hidden ? 'legend' : null);
$('#btnArrivals').onclick = () => showLeft(arrivalsOn ? null : 'arrivals');
$('#btnList').onclick = () => showLeft($('#listview').hidden ? 'list' : null);
$('#views').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (b) setView(b.dataset.v); });
// "Read this ring": a generation caption opens that ring as a list in the list view (listview.js draws it)
function openRoster(g) { if ($('#listview').hidden) showLeft('list'); emit('roster', g); }
$('#ruler').addEventListener('click', e => { const c = e.target.closest('.rcap[data-g]'); if (c) openRoster(+c.dataset.g); });
$('#ruler').addEventListener('keydown', e => { const c = e.target.closest('.rcap[data-g]'); if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openRoster(+c.dataset.g); } });
// Mayflower: every passenger in the tree and the line from each down to you
function lineDown(from) {
  const anc = ancestorsOf(ROOT), path = [from];
  let cur = from;
  while (cur !== ROOT) { const nx = children(cur).find(c => c === ROOT || anc.has(c)); if (!nx) break; path.push(nx); cur = nx; }
  return path;
}
// Noteworthy: everyone with a star, lit in the tree and listed with the reason (your direct ancestors first)
$('#btnNotable').onclick = () => {
  if ($('#btnNotable').classList.contains('on')) { clearFocus(); return; }
  endSpot();
  const list = Object.keys(NOTABLE);
  if (list.some(hiddenRel)) setRel(99);
  focusId = null; focusSet = new Set(list); applyHighlight();
  const row = id => `<li>${linkTo(id)} <small>${esc(relLabel(id))}</small><div class="why">${inline(NOTABLE[id])}</div></li>`;
  const byYear = (a, b) => (estYear(a) || 0) - (estYear(b) || 0);
  const anc = list.filter(id => direct.has(id)).sort(byYear), rel = list.filter(id => !direct.has(id)).sort(byYear);
  let h = `<div class="era">★ Noteworthy</div><h1>Noteworthy people</h1>`;
  h += `<p class="short">${list.length} people in the tree are marked noteworthy: Mayflower passengers, founders, officers, office-holders and people with a public career or a remarkable story.</p>`;
  if (anc.length) h += `<h2>Your ancestors</h2><ul class="notelist">${anc.map(row).join('')}</ul>`;
  if (rel.length) h += `<h2>Other relatives</h2><ul class="notelist">${rel.map(row).join('')}</ul>`;
  const panel = $('#panel'); panel.className = 'e4'; panel.hidden = false; panel.scrollTop = 0;
  $('#panelBody').innerHTML = h;
  $('#panelBody').querySelectorAll('button.link').forEach(b => b.onclick = () => focusPerson(b.dataset.id));
  $('#btnMayflower').classList.remove('on'); $('#btnNotable').classList.add('on');
  setOffset(); fitView(focusSet);
};
$('#btnMayflower').onclick = () => {
  if ($('#btnMayflower').classList.contains('on')) { clearFocus(); return; }
  endSpot();
  const chains = [...MF].map(lineDown).filter(c => c[c.length - 1] === ROOT).sort((a, b) => b.length - a.length);
  // both parents of every generation, so each line down leaves from a lit couple
  focusId = null; focusSet = new Set(chains.flat()); chains.forEach(c => c.slice(1).forEach(id => parents(id).forEach(p => focusSet.add(p)))); applyHighlight();
  const yrs = id => { const y = yearsText(id); return y ? ` <small>${y}</small>` : ''; };
  let h = `<div class="era">1620 · Plymouth Colony</div><h1>The Mayflower line</h1>`;
  h += chains.length
    ? `<p class="short">${chains.length} passenger${chains.length > 1 ? 's' : ''} on the Mayflower ${chains.length > 1 ? 'are' : 'is an'} ancestor${chains.length > 1 ? 's' : ''} of ${ROOT === HOME_ROOT ? 'yours' : esc(P[ROOT].name)} in this tree. Each list below runs from the passenger down, a generation per line; the badge is the evidence grade for that person's link to their parents.</p>`
    : `<p class="short">None of the ${MF.size} Mayflower passengers in this tree is an ancestor of ${esc(P[ROOT].name)}.</p>`;
  chains.forEach(c => {
    h += `<h2>${esc(P[c[0]].name)}</h2><ol class="chain">`;
    c.forEach((id, i) => { const g = noteGrade(id, i ? c[i - 1] : null); h += `<li>${linkTo(id)}${yrs(id)}${g ? `<span class="grade">${g}</span>` : ''}</li>`; });
    h += `</ol>`;
  });
  h += `<p class="note">The proof plan for the Henry Samson line, with what is held and what is still wanted, is in research/mayflower-proof-packet.md. The Mayflower Society has confirmed the Samson line.</p>`;
  const panel = $('#panel'); panel.className = 'e1'; panel.hidden = false; panel.scrollTop = 0;
  $('#panelBody').innerHTML = h;
  $('#panelBody').querySelectorAll('button.link').forEach(b => b.onclick = () => focusPerson(b.dataset.id));
  $('#btnMayflower').classList.add('on');
  setOffset(); fitView(focusSet);
  emit('mayflower', chains, focusSet);
};
// arrivals list: one row per immigrant, oldest first
(function buildArrivals() {
  const yr = a => +((a.port && a.port.y1) || (a.settle && a.settle.y1) || a.origin.y1 || 9999);
  const rows = Object.keys(arrival).map(id => ({ id, a: arrival[id], y: yr(arrival[id]) })).sort((x, y) => x.y - y.y);
  $('#arrlist').innerHTML = `<h3>Arrivals in America</h3><p class="hint">${rows.length} people with a known place of origin. Click one to focus.</p>` +
    rows.map(r => `<div class="arow" data-id="${r.id}"><b>${r.y < 9999 ? r.y : '?'}</b> ${esc(P[r.id].name)}<br><small>${esc(placeShort(r.a.origin.name))}${r.a.port ? ' → ' + esc(placeShort(r.a.port.name)) : ''}${r.a.settle ? ' → ' + esc(placeShort(r.a.settle.name)) : ''}</small></div>`).join('');
  $('#arrlist').addEventListener('click', e => { const r = e.target.closest('.arow'); if (r) focusPerson(r.dataset.id); });
})();
$('#btnTimeline').onclick = () => { yearOn = !yearOn; $('#btnTimeline').classList.toggle('on', yearOn); $('#timeline').hidden = !yearOn; setYear(yearVal); };
// The year control is the lifelines' scale itself (one control for the tree, the map and the lifelines): it runs
// from 1580 to this year, the lifespan bars above it are drawn on the same scale, and the thumb shows the year.
// Drag or click along it; when it has the focus, arrows move a year, Page Up / Page Down ten, Home / End the ends.
const YEAR_MIN = 1580, YEAR_MAX = THIS_YEAR;
const yAxis = $('#yearaxis'), yPct = y => (y - YEAR_MIN) / (YEAR_MAX - YEAR_MIN) * 100;
(function buildYearAxis() {
  let h = '<div class="ya-track"></div>';
  for (let t = Math.ceil(YEAR_MIN / 10) * 10; t <= YEAR_MAX; t += 10) h += t % 50 ? `<i style="left:${yPct(t)}%"></i>` : `<span style="left:${yPct(t)}%">${t}</span>`;
  yAxis.innerHTML = h + '<b class="ya-thumb"></b>';
  yAxis.setAttribute('aria-valuemin', YEAR_MIN); yAxis.setAttribute('aria-valuemax', YEAR_MAX);
  const at = e => { const q = yAxis.getBoundingClientRect(); return Math.round(YEAR_MIN + Math.min(1, Math.max(0, (e.clientX - q.left) / q.width)) * (YEAR_MAX - YEAR_MIN)); };
  yAxis.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault(); yAxis.focus(); yAxis.setPointerCapture(e.pointerId); yAxis.classList.add('drag'); playYear(false); setYear(at(e));
    const move = ev => setYear(at(ev));
    const up = () => { yAxis.classList.remove('drag'); yAxis.removeEventListener('pointermove', move); yAxis.removeEventListener('pointerup', up); yAxis.removeEventListener('pointercancel', up); };
    yAxis.addEventListener('pointermove', move); yAxis.addEventListener('pointerup', up); yAxis.addEventListener('pointercancel', up);
  });
  yAxis.addEventListener('keydown', e => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 }[e.key];
    let y = null;
    if (e.key === ' ') { e.preventDefault(); e.stopPropagation(); playYear(); return; }
    if (step) y = yearVal + step * (e.shiftKey ? 10 : 1); else if (e.key === 'Home') y = YEAR_MIN; else if (e.key === 'End') y = YEAR_MAX;
    if (y == null) return;
    playYear(false);
    e.preventDefault(); e.stopPropagation(); setYear(Math.min(YEAR_MAX, Math.max(YEAR_MIN, y)));
  });
})();
$('#btnTimeline').onclick = () => { yearOn = !yearOn; if (!yearOn) playYear(false); $('#btnTimeline').classList.toggle('on', yearOn); $('#btnTimeline').setAttribute('aria-pressed', yearOn); $('#timeline').hidden = !yearOn; setYear(yearVal); };
// Play: the years run forward about ten a second, so the tree fills in toward you (and marriages flash in the
// lifelines); it stops at this year, or when the scale is moved, the timeline closed or Reset pressed. With "reduce
// motion" set in the operating system it stays still (the button says why).
let playT = null;
function playYear(on) {
  if (on == null) on = !playT;
  clearInterval(playT); playT = null;
  if (on && !calm()) {
    if (yearVal >= YEAR_MAX) setYear(YEAR_MIN);
    playT = setInterval(() => { if (yearVal >= YEAR_MAX) playYear(false); else setYear(yearVal + 1); }, 100);
  }
  const b = $('#yearPlay'); b.textContent = playT ? '❚❚' : '▶'; b.setAttribute('aria-pressed', !!playT);
  b.setAttribute('aria-label', playT ? 'Pause' : 'Play');
}
$('#yearPlay').onclick = () => playYear();
(function () {
  const b = $('#yearPlay'), upd = () => { b.disabled = calm(); b.title = calm() ? 'Play is off because this computer is set to reduce motion; drag the scale instead' : 'Play: the years run forward, about ten a second (Space on the year scale)'; if (calm()) playYear(false); };
  upd(); if (calmMQ.addEventListener) calmMQ.addEventListener('change', upd);
})();
function setYear(y) {
  yearVal = y; $('#yearval').textContent = y;
  yAxis.setAttribute('aria-valuenow', y); yAxis.setAttribute('aria-valuetext', String(y));
  const th = yAxis.querySelector('.ya-thumb'); th.style.left = yPct(y) + '%'; th.textContent = y;
  const near = arr(D.context).filter(c => y >= c.year - 3 && y <= (c.end_year || c.year) + 3).slice(0, 6);
  $('#yearctx').innerHTML = near.map(c => `<div class="ev"><b>${c.year}${c.end_year && c.end_year !== c.year ? '–' + c.end_year : ''} · ${esc(c.title)}</b> — ${esc(c.text)}</div>`).join('');
  applyHighlight(); emit('year', yearOn, yearVal);
}$('#panelClose').onclick = () => clearFocus();
$('#lightbox').onclick = () => { $('#lightbox').hidden = true; };
document.addEventListener('keydown', e => { if (e.key === 'Escape') {
  if (document.body.classList.contains('menuopen')) { setMenu(false); $('#btnMenu').focus(); return; } // Esc closes the phone menu first
  if (e.target === sIn) { sOut.hidden = true; sIn.blur(); return; } // Esc in the search box closes the results only, never the open page
  if (!$('#help').hidden) toggleHelp(false); else if (!$('#lightbox').hidden) $('#lightbox').hidden = true; else if (!zbox.hidden) zbox.hidden = true; else clearFocus(); } });

// search
const sIn = $('#search'), sOut = $('#results'); let sSel = 0, sList = [];
const index = ids.map(id => ({ id, text: arr(P[id].names).join(' ').toLowerCase() }));
sIn.addEventListener('input', () => {
  const q = sIn.value.trim().toLowerCase();
  if (!q) { sOut.hidden = true; sList = []; return; } // an empty box: Enter must not reopen the last first hit
  const terms = q.split(/\s+/);
  // rank all matches before cutting the list to 30: direct line first, then names that start with what was typed, then
  // the nearest relatives (steps from the direct line), then by name
  const rank = id => (direct.has(id) ? 0 : 2) + (String(P[id].name || '').toLowerCase().startsWith(q) ? 0 : 1);
  const hits = index.filter(x => terms.every(t => x.text.includes(t))).map(x => x.id)
    .sort((a, b) => rank(a) - rank(b) || (hop[a] == null ? 99 : hop[a]) - (hop[b] == null ? 99 : hop[b]) || String(P[a].name).localeCompare(String(P[b].name)));
  sList = hits.slice(0, 30);
  sSel = 0;
  sOut.innerHTML = sList.map((id, i) => `<li data-id="${id}" class="${i === 0 ? 'sel' : ''}">${esc(P[id].name)}<small>${esc(lifeLine(id))}</small><small class="rel">${esc(relLabel(id))}</small></li>`).join('')
    + (hits.length > sList.length ? `<li class="more">${sList.length} of ${hits.length}: keep typing to narrow it down</li>` : '') || '<li>No match</li>';
  sOut.hidden = false;
});
sIn.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { sSel = Math.max(0, Math.min(sList.length - 1, sSel + (e.key === 'ArrowDown' ? 1 : -1))); [...sOut.children].forEach((li, i) => li.classList.toggle('sel', i === sSel)); const li = sOut.children[sSel]; if (li) li.scrollIntoView({ block: 'nearest' }); e.preventDefault(); }
  if (e.key === 'Enter' && sList[sSel]) { focusPerson(sList[sSel]); sOut.hidden = true; sIn.blur(); }
});
sOut.addEventListener('click', e => { const li = e.target.closest('li[data-id]'); if (li) { focusPerson(li.dataset.id); sOut.hidden = true; } });
document.addEventListener('click', e => { if (!e.target.closest('.search')) sOut.hidden = true; });

/* ---------- person page ---------- */
const EV = { BIRT: 'Born', CHR: 'Christened', BAPM: 'Baptised', DEAT: 'Died', BURI: 'Buried', MARR: 'Married', DIV: 'Divorced', RESI: 'Lived', OCCU: 'Occupation', EMIG: 'Emigrated', IMMI: 'Arrived', NATU: 'Naturalised', MILI: 'Military service', EVEN: 'Event', PROB: 'Probate', WILL: 'Will', MARB: 'Marriage bond', CENS: 'Census', EDUC: 'Education', GRAD: 'Graduated', RELI: 'Religion', ADOP: 'Adopted', CREM: 'Cremated', ORDN: 'Ordained', RETI: 'Retired', PROP: 'Property' };
function openPanel(id) {
  const p = P[id], e = era(id);
  const panel = $('#panel'); panel.className = e.c; panel.hidden = false; panel.scrollTop = 0;
  const photos = arr(p.media).filter(m => /media\/photos\//.test(m.file));
  const docs = arr(p.media).filter(m => !/media\/photos\//.test(m.file));
  const portrait = portraitOf(id); // a likeness only, never a document photographed
  const narrative = p.narrative ? splitNarrative(p.narrative) : null;
  let h = '';
  h += `<div class="pnav"><button data-nav="-1" ${hpos > 0 ? '' : 'disabled'} title="Back (Alt+Left)">‹ Back</button><button data-nav="me" title="Go to you (Y)">You</button><button data-nav="1" ${hpos < hist.length - 1 ? '' : 'disabled'} title="Forward (Alt+Right)">Forward ›</button>`
    + (id === ROOT ? `<span class="isme">This is you</span>` : `<button data-nav="root" class="meBtn" title="Rearrange the whole tree around this person: their parents, cousins and ancestors, and every relationship from their point of view">This is me</button>`) + `</div>`;
  h += `<div class="era">${esc(e.label)} · ${esc(relLabel(id))}</div>`;
  const ageNow = ageText(id);
  h += `<h1>${NOTABLE[id] ? '<span class="star" title="Noteworthy">★</span> ' : ''}${esc(p.name)}</h1><div class="dates">${esc(lifeLine(id))}${/^died/.test(ageNow) ? ' · ' + ageNow : ''}</div>`;
  if (NOTABLE[id]) h += `<div class="notable">★ ${inline(NOTABLE[id])}</div>`;
  if (portrait) h += `<div class="photo"><img src="${media(portrait.file)}" alt="" data-cap="${esc(portrait.title)}"></div>`;
  // how you are related: the chain of people from you to them
  const k = kin(id);
  if (k && id !== ROOT && k.path.length > 1) {
    h += `<div class="kin"><div class="kinname">Your ${esc(k.name.replace(/^your /, ''))}</div>`;
    // an ancestor through more than one line: say so, with each depth and the child each line runs through
    const lines = ancestorLines(id), total = lines.reduce((a, l) => a + l.count, 0);
    if (total > 1) {
      const rel = d => kinName(d, 0, sexOf(id));
      // with "Light all N lines" (every path down to you at once, so the meeting can be seen) and a flight per line
      h += `<div class="kinmulti">Your ancestor through ${total} lines: <button class="mini" data-spot="lines" aria-pressed="false" title="Light every line from ${esc(p.name)} down to you at once; the rest is dimmed (press again to go back)">Light all ${total} lines</button><ul>` + lines.map(l =>
        `<li><b>${esc(rel(l.depth))}</b> through ${l.via === ROOT ? 'you' : linkTo(l.via)}${l.count > 1 ? ` <small>(${l.count} lines)</small>` : ''}`
        + (l.via !== ROOT ? ` <button class="mini" data-flyline="${l.via}|${l.depth}" title="The camera travels down this line from ${esc(p.name)} to you">✈ Fly this line</button>` : '') + `</li>`).join('') + `</ul></div>`;
    }
    h += `<ol class="kinpath">`;
    k.path.forEach((x, i) => {
      const isCA = x === k.a && k.a !== id && k.a !== ROOT;
      const tag = isCA ? 'common ancestor' : '';
      h += `<li class="${isCA ? 'ca' : ''}${x === id ? ' me' : ''}">${x === ROOT ? 'You' : linkTo(x)}${tag ? ` <small>${tag}</small>` : ''}</li>`;
    });
    h += `</ol>`;
    // a blood relative: every step of the chain is a parent link, so name the weakest one
    if (k.a) {
      const w = weakestLink(k.path);
      if (w) h += `<div class="weakest">${w.grade === 'PROVEN' ? 'Every link between you and them is proven.'
        : `Weakest link between you and them: ${w.child === ROOT ? 'you' : linkTo(w.child)} to ${linkTo(w.parent)} <span class="grade">${esc(GRADE_WORD[w.grade])}</span>`}</div>`;
    }
    h += `</div>`;
  }
  if (narrative) {
    // the life sketches are written from Maxwell's point of view: say so when someone else is at the centre
    if (ROOT !== HOME_ROOT) { const hn = esc(shortName(P[HOME_ROOT].name).split(' ')[0]); h += `<p class="voice">Written for ${hn}: “your” in this story means ${{ M: 'him', F: 'her' }[sexOf(HOME_ROOT)] || hn}, not ${esc(P[ROOT].name)}.</p>`; }
    if (narrative.short) h += `<p class="short">${inline(narrative.short)}</p>`;
    h += md(narrative.rest);
  } else if (p.summary) {
    h += `<p class="short">${inline(p.summary)}</p>`;
  }
  h += lifeStoryHtml(id, !!narrative);
  // arrival
  const a = arrival[id];
  if (a) {
    h += `<h2>Arrival in America</h2><div class="arrival">`;
    h += `<div><b>From:</b> ${esc(fmtPlace(a.origin.name))}${a.origin.y1 ? ' (' + a.origin.y1 + ')' : ''}<br><small>${esc(a.origin.desc || '')}</small></div>`;
    if (a.port) h += `<div><b>Landed:</b> ${esc(fmtPlace(a.port.name))}${a.port.y1 ? ' (' + a.port.y1 + ')' : ''}<br><small>${esc(a.port.desc || '')}</small></div>`;
    if (a.settle) h += `<div><b>Settled:</b> ${esc(fmtPlace(a.settle.name))}${a.settle.y1 ? ' (' + a.settle.y1 + ')' : ''}<br><small>${esc(a.settle.desc || '')}</small></div>`;
    h += `</div>`;
  }
  // facts
  const evs = arr(p.events).slice();
  fams(id).forEach(f => arr(F[f].events).forEach(ev => evs.push(Object.assign({ spouse: F[f].husb === id ? F[f].wife : F[f].husb }, ev))));
  if (evs.length) {
    h += `<h2>Facts</h2><dl class="facts">`;
    evs.forEach(ev => {
      const sp = ev.spouse && P[ev.spouse] ? ` to ${linkTo(ev.spouse)}` : '';
      // the value (an occupation, a school, a unit) in bold, then when and where; "Y" only means "it happened"
      const val = ev.val && ev.val !== 'Y' ? esc(ev.val) : '';
      const when = [fmtDate(ev.date), fmtPlace(ev.place)].filter(Boolean).map(esc).join(', ');
      h += `<dt>${EV[ev.tag] || ev.tag}${ev.type ? ' (' + esc(ev.type) + ')' : ''}</dt><dd>${val ? `<b>${val}</b>${when ? '<br>' : ''}` : ''}${when}${sp}`;
      if (ev.cause) h += `<div class="sub">Cause: ${esc(ev.cause)}</div>`;
      arr(ev.notes).forEach(n => { h += `<div class="sub">${inline(n)}</div>`; });
      // the sources for this fact, folded away: the story first, the evidence one tap behind it
      const src = arr(ev.sources).filter(x => x && String(x).trim());
      if (src.length) h += `<details class="src"><summary>${src.length === 1 ? 'Source' : src.length + ' sources'}</summary><ul>${src.map(x => `<li>${inline(x)}</li>`).join('')}</ul></details>`;
      h += `</dd>`;
    });
    h += `</dl>`;
  }
  // family
  const [fa, mo] = fatherMother(id);
  h += `<h2>Family</h2><div class="fam"><ul>`;
  const pa = [fa, mo].filter(Boolean), paAd = pa.length && pa.every(x => pediOf(id, x));
  // ages in the family story (only from recorded dates; "about" when either date is approximate)
  const Fm = window.TreeFormat, bMe = Fm.birthOf(p), pron = { M: 'he', F: 'she' }[sexOf(id)] || 'they', was = pron === 'they' ? 'were' : 'was';
  const ageTag = a => a ? ` <small class="age">(${a.approx ? 'about ' : ''}${a.n})</small>` : '';
  const paAges = pa.map(x => Fm.ageBetween(Fm.birthOf(P[x]), bMe));
  // the evidence badge: one after both parents, or one after each where the note grades the two links differently
  const gBadge = g => g ? `<span class="grade" title="evidence for this parent link">${g}</span>` : '';
  const paSplit = p.pg && pa.length === 2 && noteGrade(id, pa[0]) !== noteGrade(id, pa[1]);
  if (pa.length) h += `<li>Parents: ${pa.map((x, i) => linkTo(x) + (paAd ? '' : pediTag(id, x)) + (paSplit ? gBadge(noteGrade(id, x)) : '') + (paAges[i] ? ` <small class="age">(aged ${Fm.ageWords(paAges[i])})</small>` : '')).join(' and ')}${paAges.some(Boolean) ? ` <small class="age">when ${pron} ${was} born</small>` : ''}${paAd ? pediTag(id, pa[0]) : ''}${paSplit ? '' : gBadge(noteGrade(id, pa[0]))}</li>`;
  const spAges = s => {
    const f = fams(id).find(x => F[x].husb === s || F[x].wife === s);
    const me = f && arr(F[f].events).find(e => e.tag === 'MARR' && e.date), md = me ? Fm.parseDate(me.date) : null, bs = Fm.birthOf(P[s]);
    const a1 = Fm.ageBetween(bMe, md), a2 = Fm.ageBetween(bs, md), sp2 = { M: 'he', F: 'she' }[sexOf(s)] || 'they', parts = [];
    if (md && (a1 || a2)) parts.push(`married ${md.approx ? 'about ' : ''}${md.y}: ` + [a1 ? `${pron} ${was} ${Fm.ageWords(a1)}` : '', a2 ? `${sp2} ${Fm.ageWords(a2)}` : ''].filter(Boolean).join(', '));
    const gap = bMe && bs ? bs.y - bMe.y : null; // more than about ten years apart: say so
    if (gap != null && Math.abs(gap) >= 10) parts.push(`${bMe.approx || bs.approx ? 'about ' : ''}${Math.abs(gap)} years ${gap > 0 ? 'younger' : 'older'}`);
    return parts.length ? ` <small class="age">(${parts.join('; ')})</small>` : '';
  };
  const sp = spouses(id); if (sp.length) h += `<li>${sp.length > 1 ? 'Spouses' : 'Spouse'}: ${sp.map(s => linkTo(s) + spAges(s)).join(', ')}</li>`;
  const ch = children(id), chAges = ch.map(c => Fm.ageBetween(bMe, Fm.birthOf(P[c])));
  if (ch.length) h += `<li>Children${chAges.some(Boolean) ? ` <small class="age">(${{ he: 'his', she: 'her' }[pron] || 'their'} age at each birth)</small>` : ''}: ${ch.map((c, i) => linkTo(c) + pediTag(c, id) + ageTag(chAges[i])).join(', ')}</li>`;
  const sb = siblings(id); if (sb.length) h += `<li>Siblings: ${sb.map(linkTo).join(', ')}</li>`;
  h += `</ul></div>`;
  if (p.gradeText && !narrative) h += `<h2>How we know</h2><p>${inline(p.gradeText.replace(/^EVIDENCE GRADE:\s*/, ''))}</p>`;
  // documents and other photos
  const gallery = docs.concat(photos.filter(m => m !== portrait));
  if (gallery.length) {
    h += `<h2>Documents and pictures</h2><div class="docs">`;
    gallery.forEach(m => { h += `<figure><img loading="lazy" src="${media(m.file)}" alt="" data-cap="${esc(m.title)}"><figcaption>${esc(m.title || m.file.split('/').pop())}</figcaption></figure>`; });
    h += `</div>`;
  }
  // places
  const pls = arr(placesBy[id]).filter(x => !['origin', 'port', 'settlement'].includes(x.type) || !a);
  if (pls.length) {
    h += `<h2>Places</h2><ul>`;
    pls.forEach(x => { h += `<li><b>${esc(fmtPlace(x.name))}</b>${x.y1 ? ' · ' + esc(x.y1) + (x.y2 && x.y2 !== x.y1 ? '–' + esc(x.y2) : '') : ''} <small>(${esc(x.type)})</small>${x.lat ? ` · <a href="https://www.openstreetmap.org/?mlat=${x.lat}&mlon=${x.lon}#map=14/${x.lat}/${x.lon}" target="_blank" rel="noopener">map</a>` : ''}<br><small>${esc(x.desc || '')}</small></li>`; });
    h += `</ul>`;
  }
  // historical context
  const ctx = arr(D.context).filter(c => arr(c.applies_to_person_ids).includes(id));
  if (ctx.length) {
    h += `<h2>The world around them</h2>`;
    ctx.forEach(c => { h += `<div class="ctx"><b>${c.year}${c.end_year && c.end_year !== c.year ? '–' + c.end_year : ''} · ${esc(c.title)}</b>${esc(c.text)} ${c.source_url ? `<a href="${esc(c.source_url)}" target="_blank" rel="noopener">source</a>` : ''}</div>`; });
  }
  // research notes
  const notes = arr(p.notes).filter(n => !/^(SUMMARY:|EVIDENCE GRADE:|Life sketch:|NOTABLE:)/.test(n));
  if (notes.length) {
    h += `<h2>Research notes</h2><details><summary>${notes.length} note${notes.length > 1 ? 's' : ''} from the tree file</summary>`;
    notes.forEach(n => { h += `<div class="note">${inline(n)}</div>`; });
    h += `</details>`;
  }
  h += `<div class="pfoot"><button class="copylink" data-copylink title="Copy a link that opens the tree on ${esc(p.name)}, as you see it now (whose view, Relatives, Shared, year)">Copy a link to this view</button></div>`;
  h += `<p style="opacity:.5;font-size:12px;margin-top:24px">${id}${p.sketch ? ' · life sketch ' + esc(p.sketch) : ''}</p>`;
  $('#panelBody').innerHTML = h;
  setOffset();
  $('#panelBody').querySelectorAll('button.link').forEach(b => b.onclick = () => focusPerson(b.dataset.id));
  $('#panelBody').querySelectorAll('[data-spot="lines"]').forEach(b => b.onclick = () => lightAllLines(id));
  $('#panelBody').querySelectorAll('[data-flyline]').forEach(b => b.onclick = () => {
    const [via, depth] = b.dataset.flyline.split('|'), path = linePath(id, via, +depth);
    if (path && window.__tree.startFly) window.__tree.startFly(path, id);
  });
  $('#panelBody').querySelectorAll('.pnav button').forEach(b => b.onclick = () => b.dataset.nav === 'me' ? focusPerson(ROOT) : b.dataset.nav === 'root' ? setRoot(id) : goHist(+b.dataset.nav));
  $('#panelBody').querySelectorAll('img[data-cap]').forEach(img => img.onclick = () => { const lb = $('#lightbox'); lb.querySelector('img').src = img.src; lb.querySelector('.cap').textContent = img.dataset.cap || ''; lb.hidden = false; });
  emit('panel', id);
}
function closePanel() { $('#panel').hidden = true; setOffset(); }
// centre the view in the space between the docks and below the top bar
function setOffset() {
  const L = dockLeft(), R = dockRight(), T = topH(), st = document.documentElement.style, pan = $('#panel');
  st.setProperty('--lw', dockLeft(false) + 'px'); st.setProperty('--rw', R + 'px'); st.setProperty('--top', T + 'px');
  // phone: the sheet's height, and how much of the bottom the sheet and the strip take
  if (pan.hidden) sheetFull = false;
  document.body.classList.toggle('sheetfull', narrow() && !pan.hidden && sheetFull);
  st.setProperty('--sheet', curSheet() + 'px'); st.setProperty('--sheet-open', (narrow() && !pan.hidden ? curSheet() : 0) + 'px');
  const B = dockBottom(); st.setProperty('--bot', B + 'px');
  $('#sheetGrip').setAttribute('aria-expanded', sheetFull);
  camera.setViewOffset(innerWidth, innerHeight, (R - L) / 2, (B - T) / 2, innerWidth, innerHeight);
  invalidate();
}
function linkTo(id) { return `<button class="link" data-id="${id}">${esc(P[id].name)}</button>`; }
// the sheet's grip: tap (or Enter / Space) to switch between half and full height; drag to any height, and it
// settles on the nearer of the two; dragged nearly to the bottom, the page closes
(function sheetGrip() {
  const g = $('#sheetGrip'), pan = $('#panel');
  const toggle = () => { sheetFull = !sheetFull; setOffset(); };
  g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
  g.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault(); try { g.setPointerCapture(e.pointerId); } catch (err) { /* synthetic event */ }
    const y0 = e.clientY, h0 = pan.offsetHeight; let moved = false;
    const move = ev => {
      const dy = ev.clientY - y0; if (Math.abs(dy) > 8) { moved = true; pan.classList.add('dragging'); }
      if (moved) { sheetDrag = Math.max(80, Math.min(sheetH(true), h0 - dy)); setOffset(); }
    };
    const up = () => {
      g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up);
      pan.classList.remove('dragging');
      const h = sheetDrag; sheetDrag = null;
      if (!moved) toggle();
      else if (h < 150) clearFocus();
      else { sheetFull = h > (sheetH(false) + sheetH(true)) / 2; setOffset(); }
    };
    g.addEventListener('pointermove', move); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
  });
})();
// the phone menu: the top bar's tool buttons fold into one Menu button; choosing one closes the menu again
function setMenu(on) {
  document.body.classList.toggle('menuopen', on); $('#btnMenu').setAttribute('aria-expanded', on);
  if (on) { const b = $('#tools button'); if (b) b.focus(); }
}
$('#btnMenu').onclick = () => setMenu(!document.body.classList.contains('menuopen'));
$('#tools').addEventListener('click', e => { if (e.target.closest('button') && document.body.classList.contains('menuopen')) setMenu(false); });
document.addEventListener('pointerdown', e => { if (document.body.classList.contains('menuopen') && !e.target.closest('#tools, #btnMenu')) setMenu(false); });
addEventListener('resize', () => { if (!narrow() && document.body.classList.contains('menuopen')) setMenu(false); });

/* ---------- text helpers ---------- */
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function shortName(n) { const parts = String(n || '').split(' '); return parts.length > 3 ? parts[0] + ' ' + parts[parts.length - 1] : n; }
// the life story assembled by tools/build_stories.ps1 (viewer/stories.js); nothing at all when that file is missing.
// Where a researched sketch exists it stays first, and the story sits folded beneath it.
function lifeStoryBody(id, folded) {
  const s = window.TREE_STORIES && window.TREE_STORIES[id];
  if (!s) return '';
  const body = String(s).split(/\n\n+/).map(t => `<p>${esc(t)}</p>`).join('') + `<p class="storycap">Assembled automatically from the tree's records.</p>`;
  return folded ? `<details class="lifestory"><summary>The short version from the records</summary>${body}</details>` : `<h2>Life story</h2><div class="lifestory">${body}</div>`;
}
function lifeStoryHtml(id, folded) {
  // stories.js loads after this file: if it has not arrived yet, leave a slot that is filled when it does
  return window.TREE_STORIES ? lifeStoryBody(id, folded) : `<div class="storyslot" data-sid="${esc(id)}" data-fold="${folded ? 1 : ''}"></div>`;
}
addEventListener('DOMContentLoaded', () => document.querySelectorAll('.storyslot').forEach(el => { el.outerHTML = lifeStoryBody(el.dataset.sid, !!el.dataset.fold); }));

function lifeLine(id) { return window.TreeFormat.lifeLine(P[id]); }
// "died aged 74" from the recorded birth and death; "aged 35" for someone living (nothing when a date is missing)
function ageText(id) {
  const Fm = window.TreeFormat, p = P[id], b = Fm.birthOf(p), d = Fm.deathOf(p);
  if (d) { const a = Fm.ageBetween(b, d); return a ? `died aged ${Fm.ageWords(a)}` : ''; }
  if (!p.dead && b && b.y > THIS_YEAR - 105) { const t = new Date(), a = Fm.ageBetween(b, { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate(), approx: false }); return a ? `aged ${Fm.ageWords(a)}` : ''; }
  return '';
}
function relLabel(id) {
  if (id === ROOT) return 'you';
  if (direct.has(id)) {
    // the same words as the box on their page ("your 10× great-grandfather"): kin() names the nearest line (a shared
    // ancestor can sit on a deeper ring than that) and adds "(by adoption)" where it applies
    const k = kin(id), ln = LINE_NAME[line[id]] ? LINE_NAME[line[id]] + ' line' : null;
    const g = k && k.d1 != null ? k.d1 : gen[id];
    const name = k && k.name ? 'your ' + k.name.replace(/^your /, '') : 'direct ancestor: ' + (g === 1 ? 'parent' : g === 2 ? 'grandparent' : g === 3 ? 'great-grandparent' : `${g - 2}× great-grandparent`);
    return name + (ln ? ' · ' + ln : '');
  }
  const ln = Object.assign({ pat: 'father’s', mat: 'mother’s' }, LINE_NAME)[line[id]];
  const k = kin(id);
  return (k ? 'your ' + k.name.replace(/^your /, '') : 'relative') + (ln ? ' · ' + ln + ' side' : '');
}
function splitNarrative(t) {
  const out = { short: '', rest: t };
  const m = t.match(/##\s*Short version\s*\n+([\s\S]*?)(?=\n##\s)/i);
  let rest = t.replace(/^#\s[^\n]*\n/, '').replace(/^\s*(Line|Relationship):[^\n]*\n/gim, '');
  if (m) { out.short = m[1].trim(); rest = rest.replace(m[0], ''); }
  out.rest = rest;
  return out;
}
function inline(s) {
  let t = esc(s);
  t = t.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  t = t.replace(/(^|[\s(])(https?:\/\/[^\s)<]+)/g, '$1<a href="$2" target="_blank" rel="noopener">link</a>');
  t = t.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>').replace(/`([^`]+)`/g, '<code>$1</code>');
  return t;
}
function md(src) {
  const L = String(src || '').replace(/\r/g, '').split('\n');
  let h = '', list = null, para = [], table = null;
  const flushP = () => { if (para.length) { h += `<p>${inline(para.join(' '))}</p>`; para = []; } };
  const flushL = () => { if (list) { h += `<ul>${list.map(x => `<li>${inline(x)}</li>`).join('')}</ul>`; list = null; } };
  const flushT = () => { if (table) { h += '<table>' + table.filter(r => !/^\s*\|?\s*:?-{3,}/.test(r)).map((r, i) => '<tr>' + r.replace(/^\s*\||\|\s*$/g, '').split('|').map(c => i === 0 ? `<th>${inline(c.trim())}</th>` : `<td>${inline(c.trim())}</td>`).join('') + '</tr>').join('') + '</table>'; table = null; } };
  L.forEach(raw => {
    const l = raw.trimEnd();
    if (/^\s*\|/.test(l)) { flushP(); flushL(); (table = table || []).push(l); return; } else flushT();
    let m;
    if ((m = l.match(/^(#{1,4})\s+(.*)/))) { flushP(); flushL(); const n = Math.min(3, m[1].length + 1); h += `<h${n}>${inline(m[2])}</h${n}>`; }
    else if ((m = l.match(/^\s*[-*]\s+(.*)/))) { flushP(); (list = list || []).push(m[1]); }
    else if ((m = l.match(/^\s*\d+\.\s+(.*)/))) { flushP(); (list = list || []).push(m[1]); }
    else if (!l.trim()) { flushP(); flushL(); }
    else if (list && /^\s{2,}/.test(raw)) { list[list.length - 1] += ' ' + l.trim(); }
    else { flushL(); para.push(l.trim()); }
  });
  flushP(); flushL(); flushT();
  return h;
}

/* ---------- loop ---------- */
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; setOffset(); camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); labelRenderer.setSize(innerWidth, innerHeight); invalidate(); });
let lastVis = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (tween) {
    const k = Math.min(1, (now - tween.t0) / tween.ms), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    controls.target.lerpVectors(tween.fromT, tween.toT, e); camera.position.lerpVectors(tween.fromC, tween.toC, e);
    if (k >= 1) tween = null;
    invalidate();
  }
  if (morph) {
    const k = Math.min(1, (now - morph.t0) / morph.ms), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    ids.forEach(id => nodes[id].position.lerpVectors(morph.from[id], morph.to[id], e));
    if (morph.s0) ids.forEach(id => nodes[id].scale.setScalar(morph.s0[id] + (morph.s1[id] - morph.s0[id]) * e));
    if (morph.extra) morph.extra.forEach(x => x.m.position.lerpVectors(x.from, x.to, e));
    updateEdges(); nodesDirty = true;
    if (k >= 1) morph = null;
  }
  controls.update(); // fires 'change' (and so invalidate) while the camera moves, damping included
  // the selected person's glow breathes gently for a few seconds after they are opened, then settles
  const fl = focusId && look[focusId] && look[focusId].halo, pulsing = fl && !calm() && now < pulseUntil + 100;
  if (pulsing) { const amp = Math.min(1, Math.max(0, (pulseUntil - now) / 1200)); fl.s = 4.2 + (0.5 + 0.5 * Math.sin(now / 420) * amp) * 1.2; nodesDirty = true; }
  else if (fl && fl.s !== 4.8) { fl.s = 4.8; markNodes(); }
  if (!dirty && !pulsing && now >= dirtyUntil) return; // nothing has changed: keep the picture as it is
  dirty = false;
  const dist = camera.position.distanceTo(controls.target);
  // the near plane follows the zoom, so nothing is clipped when you get very close
  const nn = THREE.MathUtils.clamp(dist * 0.004, 0.02, 0.5);
  if (Math.abs(nn - camera.near) > 0.004) { camera.near = nn; camera.updateProjectionMatrix(); }
  // direct-line tubes: true to scale close up (so they meet the spheres cleanly), but never thinner than about two
  // pixels on screen, measured from each tube's own distance (sub-pixel tubes shimmer and break up as you move)
  if (now - lastTubeFit > 90) {
    lastTubeFit = now;
    const ppu = innerHeight / (2 * Math.tan(deg(camera.fov) / 2));
    edges.forEach(x => { if (x.tube) x.rNow = Math.max(x.tubeR, 1.1 * camera.position.distanceTo(x.tube.mid) / ppu); });
    tubesDirty = true;
  }
  if (now - lastVis > 120) { updateLabelVisibility(); lastVis = now; }
  if (nodesDirty) syncNodes();
  if (tubesDirty) syncTubes();
  if (timing) { // the lighter-drawing check: how long the graphics card takes over one frame (reading one pixel waits for it)
    const t0 = performance.now(); renderer.render(scene, camera);
    try { const gl = renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, _px); } catch (err) { /* ignore */ }
    timing.push(performance.now() - t0);
  } else renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
  framesDrawn++;
  emit('drawn', now); // the ring plan (plan.js) follows the camera; it draws only after a frame was drawn
}// light / night theme: recolour the scene in place (positions, focus and the camera are kept)
function applyTheme(t, live) {
  THEME = t; TP = PAL[t]; LINE_COL = TP.line; EXTRA_COL = TP.extra;
  document.body.classList.add('glass'); document.body.classList.toggle('light', t === 'light'); document.body.classList.toggle('night', t === 'night');
  scene.fog.color.setHex(TP.bg); amb.intensity = TP.amb; hemi.color.setHex(TP.hemiSky); hemi.groundColor.setHex(TP.hemiGround);
  const b = $('#btnTheme'); if (b) { b.textContent = t === 'light' ? '◐ Night' : '◐ Light'; b.title = t === 'light' ? 'Switch to the night theme' : 'Switch to the light theme'; }
  try { localStorage.setItem('treeTheme', t); } catch (err) { /* ignore */ }
  if (!live) return;
  ringObj.material.color.setHex(TP.ring); ringObj.material.opacity = TP.ringOp;
  styleNodes();
  ghostIds.forEach(gid => { look[gid].col.setHex(colorOf(baseOf(gid))); look[gid].em = TP.nodeEm[0] * 0.7; });
  buildEdges(); updateEdges(); applyHighlight();
  emit('theme', t);
}
$('#btnTheme').addEventListener('click', () => applyTheme(THEME === 'light' ? 'night' : 'light', true));
applyTheme(THEME, false);
buildRings(); styleNodes();
applyHighlight();
document.getElementById('loading').remove();
setOffset(); goHome(1);
requestAnimationFrame(frame);
// Lighter drawing for weak graphics: about a second after the tree is up (and only while the page is visible, as
// frame timing means nothing in a hidden tab), draw for a moment and time the frames. If they are slow (under
// about 22 a second), cap the pixel ratio at 1.5, drop the glows and start Relatives one level lower, and say so.
// Nothing is hidden for good: the slider still reaches Everyone. ?light in the address forces it (for checking).
// (The threshold, 45 ms of graphics work per frame, is about 22 frames a second.)
let lightMode = false, frameMs = null, timing = null; const _px = new Uint8Array(4);
function lighter(why) {
  if (lightMode) return; lightMode = true;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(innerWidth, innerHeight);
  BH.mesh.visible = false; // no glows
  const lower = relLimit >= 99 ? 6 : Math.max(0, relLimit - 1);
  setRel(lower, false);
  toast(`${why} the tree is drawn more lightly: no glows, and relatives up to ${relWords(lower)} (${ids.filter(id => !hiddenRel(id)).length.toLocaleString('en-US')} of ${ids.length.toLocaleString('en-US')} people). Drag <b>Relatives</b> up to see everyone.`, 8000);
  invalidate();
}
(function timeFrames() {
  if (new URLSearchParams(location.search).has('light')) { setTimeout(() => lighter('As asked in the address,'), 400); return; }
  const start = () => {
    if (document.visibilityState !== 'visible') { document.addEventListener('visibilitychange', start, { once: true }); return; }
    // the time the graphics card itself takes per frame (not the gap between frames, which a background pane
    // stretches): the median of the frames drawn in about a second
    timing = []; const t0 = performance.now();
    (function wait() {
      if (timing.length < 8 && performance.now() - t0 < 6000) { invalidate(400); setTimeout(wait, 300); return; }
      const t = timing.slice(1).sort((a, b) => a - b); timing = null; // the first frame may also compile shaders: left out
      if (document.visibilityState !== 'visible' || t.length < 3) return;
      frameMs = t[Math.floor(t.length / 2)];
      if (frameMs > 45) lighter('This computer draws slowly, so');
    })();
  };
  setTimeout(start, 1000);
})();
// A link to this view: the address carries whose view it is (root), the selected person (p), the Relatives level
// (rel), Shared once / per line (shared) and the timeline's year (year, while the timeline is open), kept up to date
// as they change, so "Copy link" (in the "Viewing as" banner and at the foot of a person's page) hands on exactly
// this view, and reloading keeps it. Only the tree's own ids are in it, nothing personal. Other parts of the
// address (such as ?light) are kept.
let urlT = null;
function syncURL() {
  clearTimeout(urlT); urlT = null;
  const u = new URL(location.href), q = u.searchParams;
  if (ROOT === HOME_ROOT) q.delete('root'); else q.set('root', ROOT);
  if (focusId) q.set('p', focusId); else q.delete('p');
  q.set('rel', relLimit >= 99 ? 'all' : String(relLimit));
  q.set('shared', REPEAT ? 'line' : 'once');
  if (yearOn) q.set('year', String(yearVal)); else q.delete('year');
  const s = u.toString(); if (s !== location.href) history.replaceState(null, '', s);
  return s;
}
const syncSoon = () => { clearTimeout(urlT); urlT = setTimeout(syncURL, 300); };
function copyLink() {
  const url = syncURL(), who = focusId ? P[focusId].name : ROOT !== HOME_ROOT ? P[ROOT].name + '’s view' : 'this view';
  const done = ok => toast(ok ? `Link copied: it opens ${esc(who)} as you see it now (wherever this viewer can be reached, such as the same shared folder or site).`
    : `Copy this link: <input class="linkbox" value="${esc(url)}" readonly>`, ok ? 5000 : 12000);
  const fallback = () => {
    const ta = document.createElement('textarea'); ta.value = url; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (err) { /* ignore */ } ta.remove(); done(ok);
    if (!ok) { const i = document.querySelector('#toast .linkbox'); if (i) i.select(); }
  };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url).then(() => done(true), fallback); else fallback();
}
document.addEventListener('click', e => { if (e.target.closest('[data-copylink]')) copyLink(); });
// restore what a link asks for: the year (timeline open) and the selected person
(function restoreFromLink() {
  const y = parseInt(URLQ.get('year'), 10);
  if (y >= YEAR_MIN && y <= YEAR_MAX) { yearVal = y; $('#btnTimeline').click(); }
  const p = URLQ.get('p');
  if (p && P[baseOf(p)]) setTimeout(() => focusPerson(baseOf(p)), 60);
  ['focus', 'clear', 'rel', 'relayout', 'year'].forEach(n => (hooks[n] = hooks[n] || []).push(syncSoon));
})();
window.__tree = {
  P, F, D, ids, gen, line, direct, focusPerson, clearFocus, nodes, MF, setView, labels, camera, controls, edges, scene, kin,
  renderer, labelRenderer, layerObjs, placesBy, arrival, pos3, flyTo, applyHighlight, setOffset, colorOf, era, estYear,
  parents, children, spouses, siblings, fatherMother, pediOf, sexOf, lifeLine, relLabel, shortName, placeShort, fmtPlace, fmtDate, yrs: yearsText, esc, hiddenRel, kinName,
  dockLeft, dockRight, topH, applyTheme, get THEME() { return THEME; }, invalidate, get framesDrawn() { return framesDrawn; }, showLeft,
  on: (name, fn) => (hooks[name] = hooks[name] || []).push(fn),
  get ROOT() { return ROOT; }, get HOME_ROOT() { return HOME_ROOT; }, get mode3() { return mode3; },
  get focusId() { return focusId; }, get hoverId() { return hoverId; }, get yearOn() { return yearOn; }, get yearVal() { return yearVal; },
  get arrivalsOn() { return arrivalsOn; }, get tweening() { return !!tween; },
  setFocusSet(s) { focusSet = s; }, setHover(id) { hoverId = id; },
  setYear(y) { setYear(Math.min(YEAR_MAX, Math.max(YEAR_MIN, y))); }, showTimeline(on) { if (yearOn !== on) $('#btnTimeline').click(); }, YEAR_MIN, YEAR_MAX,
  // for plan.js (ring plan, "Lost?" chip) and the other improvements of 5 Dec 2026
  lightLine, lightDescendants, lightAllLines, get spot() { return spot; }, linkGrade, weakestLink, GRADE_WORD, ringRoster, pedigreeAt, openRoster, genLabel, setHover2(id) { hoverId = id; applyHighlight(); }, goHome, fitView, fitPoints, Q, SP, SIDE, GP, LINE_NAME, HOME_LINE_NAME, BRANCH, radius, hop, toast, calm,
  get morphing() { return !!morph; }, get frameMs() { return frameMs; }, get lightMode() { return lightMode; }, loseExt, get focusSet() { return focusSet; }, get scheme() { return scheme; },
};
})();
