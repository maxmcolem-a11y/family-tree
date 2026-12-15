/* Moore Family Tree — the list view: the whole tree as a plain outline that works with the keyboard and screen
   readers. The direct line generation by generation (Parents, Grandparents, ...), and under each ancestor, folded
   away, the relatives who hang from them (their brothers and sisters, those people's children, and so on), all as
   buttons that open the person's page and select them in the 3D tree.
   Opened with the List button or O (app.js docks it on the left). When the computer cannot draw 3D (no WebGL, or
   ?nogl in the address), it is shown on its own, full screen, with a simple page for each person. */
(function () {
'use strict';
const D = window.TREE_DATA; if (!D || !D.people || !D.families) return; // data.js missing: index.html says so
const T = window.__tree || null, P = D.people, F = D.families, Fm = window.TreeFormat;
const box = document.getElementById('listview'); if (!box) return;
const arr = x => x == null ? [] : (Array.isArray(x) ? x : [x]);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const famc = id => arr(P[id] && P[id].famc).filter(f => F[f]);
const fams = id => arr(P[id] && P[id].fams).filter(f => F[f]);
const parents = id => { const o = []; famc(id).forEach(f => [F[f].husb, F[f].wife].forEach(x => { if (x && P[x] && !o.includes(x)) o.push(x); })); return o; };
const children = id => { const o = []; fams(id).forEach(f => arr(F[f].children).forEach(c => { if (P[c] && !o.includes(c)) o.push(c); })); return o; };
const spouses = id => { const o = []; fams(id).forEach(f => { const s = F[f].husb === id ? F[f].wife : F[f].husb; if (s && P[s] && !o.includes(s)) o.push(s); }); return o; };
const siblings = id => { const s = []; famc(id).forEach(f => arr(F[f].children).forEach(c => { if (c !== id && P[c] && !s.includes(c)) s.push(c); })); return s; };
const sexOf = id => P[id].sex === 'M' || P[id].sex === 'F' ? P[id].sex : '';

function rootId() {
  if (T) return T.ROOT;
  let saved = null; try { saved = localStorage.getItem('treeRoot'); } catch (err) { /* private window */ }
  return [new URLSearchParams(location.search).get('root'), saved, D.root, 'I1'].find(x => x && P[x]);
}
// direct line by nearest depth from the centre person; everyone else hangs from the person they are first reached
// from, stepping through spouses, parents and children (as the 3D layout does)
function compute(root) {
  const depth = new Map([[root, 0]]), q = [root];
  while (q.length) { const x = q.shift(); parents(x).forEach(p => { if (!depth.has(p)) { depth.set(p, depth.get(x) + 1); q.push(p); } }); }
  const hop = {}, from = {}, kids = {}, qq = [...depth.keys()];
  qq.forEach(d => { hop[d] = 0; });
  while (qq.length) {
    const id = qq.shift();
    const step = n => { if (n && P[n] && hop[n] === undefined) { hop[n] = hop[id] + 1; from[n] = id; (kids[id] = kids[id] || []).push(n); qq.push(n); } };
    spouses(id).forEach(step); parents(id).forEach(step); children(id).forEach(step);
  }
  const loose = Object.keys(P).filter(id => hop[id] === undefined);
  // every ancestor at each depth by any line (cousin marriages put some people at several depths): for "N known of M"
  const ped = [new Map([[root, 1]])];
  for (let d = 1; d < 40; d++) { const m = new Map(); ped[d - 1].forEach((n, x) => parents(x).forEach(p => m.set(p, (m.get(p) || 0) + n))); if (!m.size) break; ped.push(m); }
  return { root, depth, hop, from, kids, loose, ped };
}
const by = id => P[id].by || (P[id].dy ? P[id].dy - 60 : 9999);
const genName = g => g === 0 ? 'Your generation' : g === 1 ? 'Parents' : g === 2 ? 'Grandparents' : g === 3 ? 'Great-grandparents' : `${g - 2}× great-grandparents`;
// the relationship: the 3D viewer's own words when it is running, else a plain one for the direct line
function rel(S, id) {
  if (T) return T.relLabel(id);
  if (id === S.root) return 'you';
  const d = S.depth.get(id); if (d == null) return '';
  const w = (m, f, n) => sexOf(id) === 'M' ? m : sexOf(id) === 'F' ? f : n;
  return 'your ' + (d === 1 ? w('father', 'mother', 'parent') : (d === 2 ? '' : d === 3 ? 'great-' : `${d - 2}× great-`) + 'grand' + w('father', 'mother', 'parent'));
}
const count = (S, id) => arr(S.kids[id]).reduce((n, k) => n + 1 + count(S, k), 0);
function personBtn(S, id) {
  const y = Fm.years(P[id]), r = rel(S, id);
  return `<button type="button" class="lv-p" data-id="${id}" aria-label="${esc(P[id].name)}${y ? ', ' + esc(y) : ''}${r ? ', ' + esc(r) : ''}">`
    + `<span class="lv-name">${esc(P[id].name)}</span>${y ? ` <span class="lv-y">${esc(y)}</span>` : ''}${r ? `<span class="lv-r">${esc(r)}</span>` : ''}</button>`;
}
// relatives hanging from someone, folded away until opened (filled in only then, so a big tree opens quickly)
function famBlock(S, id) {
  const n = count(S, id); if (!n) return '';
  return `<details class="lv-fam" data-for="${id}"><summary>Family of ${esc(P[id].name)}: ${n} ${n === 1 ? 'person' : 'people'}</summary></details>`;
}
function famList(S, id) {
  const ks = arr(S.kids[id]).slice().sort((a, b) => by(a) - by(b));
  return `<ul class="lv-sub">${ks.map(k => `<li>${personBtn(S, k)}${arr(S.kids[k]).length ? famList(S, k) : ''}</li>`).join('')}</ul>`;
}
let S = null, lastBtn = null, stale = true;
function build() {
  S = compute(rootId()); stale = false;
  const gens = {}; S.depth.forEach((d, id) => (gens[d] = gens[d] || []).push(id));
  const who = S.root === (D.root || 'I1') ? 'you' : P[S.root].name;
  let h = `<div class="lv-top"><h2 id="lvTitle" tabindex="-1">Family list</h2>${T ? '<button type="button" class="lv-x" aria-label="Close the list">×</button>' : ''}</div>`;
  if (!T) h += `<p class="lv-note" role="status">This computer cannot draw the 3D tree, so the family is shown as a list. Everything is here: choose anyone to read their page.</p>`;
  h += `<p class="lv-intro">The direct line of ${esc(who)}, one generation at a time, oldest at the end. Under each person, “Family of …” opens the relatives who hang from them. ${T ? 'Choosing a name opens their page and selects them in the tree.' : 'Choosing a name opens their page.'}</p>`;
  h += `<div id="lvPerson" hidden></div><div id="lvBody">`;
  Object.keys(gens).map(Number).sort((a, b) => a - b).forEach(g => {
    const list = gens[g].sort((a, b) => by(a) - by(b) || String(P[a].name).localeCompare(String(P[b].name)));
    // ancestors: how many are known of the possible number; people who are also ancestors by a shorter line are
    // listed in the nearer generation, which the heading says
    const known = g > 0 && S.ped[g] ? S.ped[g].size : 0, nearer = known - list.length;
    const cnt = g > 0 ? `${known.toLocaleString('en-US')} known of ${Math.pow(2, g).toLocaleString('en-US')}${nearer > 0 ? `; ${nearer} of them listed in a nearer generation` : ''}` : `${list.length} ${list.length === 1 ? 'person' : 'people'}`;
    h += `<section aria-labelledby="lvg${g}"><h3 id="lvg${g}">${genName(g)} <span class="lv-n">${cnt}</span></h3><ul class="lv-gen">`;
    list.forEach(id => { h += `<li>${personBtn(S, id)}${famBlock(S, id)}</li>`; });
    h += `</ul></section>`;
  });
  if (S.loose.length) {
    h += `<section aria-labelledby="lvloose"><h3 id="lvloose">Not connected to ${esc(who)} <span class="lv-n">${S.loose.length} ${S.loose.length === 1 ? 'person' : 'people'}</span></h3>`
      + `<details class="lv-fam"><summary>People in the file with no link by blood or marriage</summary><ul class="lv-sub">${S.loose.sort((a, b) => by(a) - by(b)).map(id => `<li>${personBtn(S, id)}</li>`).join('')}</ul></details></section>`;
  }
  h += `</div>`;
  box.innerHTML = h;
  if (T && T.focusId) mark(T.focusId);
}
box.addEventListener('toggle', e => {
  const d = e.target; if (!d.matches || !d.matches('details.lv-fam[data-for]') || !d.open || d.dataset.done) return;
  d.dataset.done = '1'; d.insertAdjacentHTML('beforeend', famList(S, d.dataset.for));
  if (T && T.focusId) mark(T.focusId);
}, true);
function mark(id) { box.querySelectorAll('.lv-p[aria-current]').forEach(b => b.removeAttribute('aria-current')); box.querySelectorAll(`.lv-p[data-id="${id}"]`).forEach(b => b.setAttribute('aria-current', 'true')); }
box.addEventListener('click', e => {
  if (e.target.closest('.lv-x')) { T.showLeft(null); return; }
  if (e.target.closest('.lv-back')) { showList(); return; }
  const b = e.target.closest('button.lv-p, button.lv-link'); if (!b) return;
  lastBtn = b.classList.contains('lv-p') && b.closest('#lvBody') ? b : lastBtn;
  open(b.dataset.id);
});
function open(id) {
  if (T) {
    T.focusPerson(id); mark(id);
    // move to the page's heading, so a screen reader reads it next; closing the page comes back here
    const h1 = document.querySelector('#panel h1'); if (h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
  } else showPerson(id);
}

/* ---------- "Read this ring": one generation ring of the 3D tree as a list ----------
   Opened from a ring's caption. In the order round the ring (the four lines in turn), then the relatives on it by
   steps out; for an ancestor ring the heading says how many are known of the possible number ("96 known of 512"),
   and when cousin marriages make some people ancestors more than once, how many places they fill. */
function renderRoster(g) {
  const R = T.ringRoster(g), fmt = n => n.toLocaleString('en-US');
  let h = `<button type="button" class="lv-whole">‹ The whole list</button>`;
  h += `<h3 id="lvRosterTitle" tabindex="-1">${esc(R.label)}${R.possible ? `: ${fmt(R.known)} known of ${fmt(R.possible)}` : `: ${fmt(R.directs.length + R.rels.length)} ${R.directs.length + R.rels.length === 1 ? 'person' : 'people'}`}</h3>`;
  if (R.possible) {
    h += `<p class="lv-intro">Of the ${fmt(R.possible)} possible ${esc(R.label.toLowerCase())}, ${fmt(R.known)} ${R.known === 1 ? 'is' : 'are'} known.`;
    if (R.multi) h += ` ${fmt(R.multi)} of them ${R.multi === 1 ? 'is an ancestor' : 'are ancestors'} through more than one line at this depth (cousin marriages), so these ${fmt(R.known)} people fill ${fmt(R.places)} of the places.`;
    h += `</p>`;
  }
  const lineHead = (ids, title) => {
    let out = '', last = null;
    ids.forEach(id => { const ln = R.lineName(id); if (ln !== last) { if (last !== null) out += `</ul>`; out += `<h4>${esc(ln || title)}</h4><ul class="lv-gen">`; last = ln; } out += `<li>${personBtn(S, id)}</li>`; });
    return out ? out + `</ul>` : '';
  };
  if (R.directs.length) h += `<section aria-label="Direct line on this ring"><h3 class="lv-sec">Direct line <span class="lv-n">${fmt(R.directs.length)}, round the ring</span></h3>${lineHead(R.directs, 'Direct line')}</section>`;
  if (R.rels.length) h += `<section aria-label="Relatives on this ring"><h3 class="lv-sec">Relatives on this ring <span class="lv-n">${fmt(R.rels.length)}, by family and steps out</span></h3>${lineHead(R.rels, 'Relatives')}</section>`;
  if (R.elsewhere && R.elsewhere.length) h += `<section aria-label="Drawn on another ring"><h3 class="lv-sec">Of this generation too, drawn on another ring <span class="lv-n">${fmt(R.elsewhere.length)}</span></h3>`
    + `<p class="lv-intro">They are also ancestors by a longer line, so the tree draws them once, further out (Shared: Once), or ends this line at a copy (Per line).</p><ul class="lv-gen">${R.elsewhere.map(id => `<li>${personBtn(S, id)}</li>`).join('')}</ul></section>`;
  let rv = document.getElementById('lvRoster');
  if (!rv) { rv = document.createElement('div'); rv.id = 'lvRoster'; document.getElementById('lvBody').before(rv); }
  rv.innerHTML = h; rv.hidden = false; rv.dataset.g = g;
  document.getElementById('lvBody').hidden = true; box.scrollTop = 0;
  if (T.focusId) mark(T.focusId);
  document.getElementById('lvRosterTitle').focus({ preventScroll: true });
}
function hideRoster() {
  const rv = document.getElementById('lvRoster'); if (rv) rv.hidden = true;
  document.getElementById('lvBody').hidden = false; box.scrollTop = 0;
  const t = document.getElementById('lvTitle'); if (t) t.focus({ preventScroll: true });
}
box.addEventListener('click', e => { if (e.target.closest('.lv-whole')) hideRoster(); });
// hovering a name lights the person in the tree
box.addEventListener('pointerover', e => { if (!T || e.pointerType === 'touch') return; const b = e.target.closest('button.lv-p'), id = b ? b.dataset.id : null; if (id !== T.hoverId) T.setHover2(id); });
box.addEventListener('pointerleave', () => { if (T && T.hoverId) T.setHover2(null); });

/* ---------- with the 3D viewer: follow it ---------- */
if (T) {
  T.on('list', show => { if (show) { if (stale || !S || S.root !== T.ROOT) build(); const t = document.getElementById('lvTitle'); if (t) t.focus({ preventScroll: true }); } });
  T.on('roster', g => { if (stale || !S || S.root !== T.ROOT) build(); renderRoster(g); });
  T.on('relayout', () => { stale = true; if (!box.hidden) build(); });
  T.on('focus', id => mark(id));
  T.on('clear', () => { mark(null); if (!box.hidden && lastBtn && document.body.contains(lastBtn)) lastBtn.focus({ preventScroll: false }); });
  return;
}

/* ---------- no 3D: the list stands on its own, with a simple page for each person ---------- */
const EV = { BIRT: 'Born', CHR: 'Christened', BAPM: 'Baptised', DEAT: 'Died', BURI: 'Buried', MARR: 'Married', DIV: 'Divorced', RESI: 'Lived', OCCU: 'Occupation', EMIG: 'Emigrated', IMMI: 'Arrived', NATU: 'Naturalised', MILI: 'Military service', EVEN: 'Event', PROB: 'Probate', WILL: 'Will', CENS: 'Census', EDUC: 'Education', GRAD: 'Graduated', RELI: 'Religion', ADOP: 'Adopted', CREM: 'Cremated', RETI: 'Retired', PROP: 'Property' };
const plain = s => esc(String(s || '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*\n]+)\*/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/`([^`]+)`/g, '$1'));
const link = id => `<button type="button" class="lv-link" data-id="${id}">${esc(P[id].name)}</button>`;
let listScroll = 0;
function showPerson(id) {
  const p = P[id], pv = document.getElementById('lvPerson'), body = document.getElementById('lvBody');
  if (pv.hidden) listScroll = box.scrollTop; // leaving the list: remember where it was
  let short = p.summary || '';
  const m = p.narrative && String(p.narrative).match(/##\s*Short version\s*\n+([\s\S]*?)(?=\n##\s|$)/i); if (m) short = m[1].trim();
  let h = `<button type="button" class="lv-back">‹ Back to the list</button><h2 id="lvPname" tabindex="-1">${esc(p.name)}</h2>`;
  const r = rel(S, id); h += `<p class="lv-dates">${esc(Fm.lifeLine(p))}${r ? `<br>${esc(r)}` : ''}</p>`;
  if (short) h += `<p>${plain(short)}</p>`;
  // the assembled life story (viewer/stories.js), folded where a researched sketch exists; nothing if that file is missing
  const story = window.TREE_STORIES && window.TREE_STORIES[id];
  if (story) {
    const sb = String(story).split(/\n\n+/).map(t => `<p>${esc(t)}</p>`).join('') + `<p class="storycap">Assembled automatically from the tree's records.</p>`;
    h += p.narrative ? `<details class="lifestory"><summary>The short version from the records</summary>${sb}</details>` : `<h3>Life story</h3><div class="lifestory">${sb}</div>`;
  }
  const evs = arr(p.events).slice(); fams(id).forEach(f => arr(F[f].events).forEach(ev => evs.push(Object.assign({ spouse: F[f].husb === id ? F[f].wife : F[f].husb }, ev))));
  if (evs.length) {
    h += `<h3>Facts</h3><dl class="lv-facts">`;
    evs.forEach(ev => {
      const val = ev.val && ev.val !== 'Y' ? `<b>${esc(ev.val)}</b> ` : '';
      const when = [Fm.fmtDate(ev.date), Fm.fmtPlace(ev.place)].filter(Boolean).map(esc).join(', ');
      const src = arr(ev.sources).filter(x => x && String(x).trim());
      h += `<dt>${EV[ev.tag] || esc(ev.tag)}</dt><dd>${val}${when}${ev.spouse && P[ev.spouse] ? ' to ' + link(ev.spouse) : ''}`
        + (src.length ? `<details class="lv-src"><summary>${src.length === 1 ? 'Source' : src.length + ' sources'}</summary><ul>${src.map(x => `<li>${plain(x)}</li>`).join('')}</ul></details>` : '') + `</dd>`;
    });
    h += `</dl>`;
  }
  const rows = [['Parents', parents(id)], ['Spouses', spouses(id)], ['Children', children(id)], ['Brothers and sisters', siblings(id)]].filter(x => x[1].length);
  if (rows.length) h += `<h3>Family</h3><ul class="lv-famlist">${rows.map(([k, l]) => `<li>${k}: ${l.map(link).join(', ')}</li>`).join('')}</ul>`;
  pv.innerHTML = h; pv.hidden = false; body.hidden = true; box.scrollTop = 0;
  document.getElementById('lvPname').focus();
}
function showList() {
  document.getElementById('lvPerson').hidden = true; document.getElementById('lvBody').hidden = false;
  box.scrollTop = listScroll;
  if (lastBtn && document.body.contains(lastBtn)) lastBtn.focus(); else document.getElementById('lvTitle').focus();
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !document.getElementById('lvPerson').hidden) showList(); });
// take over the page: the loading screen and the 3D controls go, the list fills the window
document.body.classList.add('nogl');
const l = document.getElementById('loading'); if (l) l.remove();
build(); box.hidden = false;
document.getElementById('lvTitle').focus();
})();
