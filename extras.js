/* Moore Family Tree — extras on top of app.js:
   1. Save image: a high-resolution picture of the current view, names included
   2. Fly the line: the camera travels generation by generation from a person to you
   3. Family chart: a flat hourglass chart of the selected person (grandparents to grandchildren)
   4. Lifelines: lifespan bars under the timeline slider
   5. Map: where the family lived, following the timeline and the selected person
   app.js exposes what these need on window.__tree and calls them through T.on(event, fn). */
(function () {
'use strict';
const T = window.__tree; if (!T) return;
const { P, F, D, ids, nodes, camera, renderer, scene, controls, esc } = T;
const $ = s => document.querySelector(s);
const arr = x => x == null ? [] : (Array.isArray(x) ? x : [x]);
const hex = n => '#' + (n >>> 0).toString(16).padStart(6, '0');
// years under a name, as in app.js: "c. 1748–1801"; "1855–?" when no death year is recorded but they are known to be
// dead or were born over 110 years ago
const yrs = id => T.yrs(id);
const nm = id => esc(T.shortName(P[id].name));
const inField = e => e.target.closest && e.target.closest('input, textarea, select');
function toast(html, ms = 3500) {
  const t = $('#toast'); t.innerHTML = html; t.hidden = false; t.classList.remove('out');
  clearTimeout(toast.a); clearTimeout(toast.b);
  toast.a = setTimeout(() => t.classList.add('out'), ms); toast.b = setTimeout(() => { t.hidden = true; }, ms + 800);
}

/* =====================================================================================================
   1. Save image
   The 3D scene is rendered again at two to four times the screen resolution, then the names, cards and
   generation captions (which are HTML laid over the scene) are drawn on top word by word, and the free area
   between the side panels is saved as a PNG with a caption line.
   ===================================================================================================== */
function savePicture() {
  if (!$('#map').hidden) { toast('Close the map to save a picture of the tree'); return; }
  const W = innerWidth, H = innerHeight, pr0 = renderer.getPixelRatio();
  const k = Math.min(4, Math.max(2, Math.round(pr0 * 2)));
  renderer.setPixelRatio(k); renderer.setSize(W, H, false);
  renderer.render(scene, camera);
  const full = document.createElement('canvas'); full.width = W * k; full.height = H * k;
  const g = full.getContext('2d');
  const bcs = getComputedStyle(document.body), cv = n => bcs.getPropertyValue(n).trim();
  g.fillStyle = bcs.backgroundColor || '#f7f7f5'; g.fillRect(0, 0, full.width, full.height);
  g.drawImage(renderer.domElement, 0, 0, full.width, full.height); // same task as the render, so the buffer is intact
  renderer.setPixelRatio(pr0); renderer.setSize(W, H, false);
  T.invalidate(); // resizing cleared the screen's canvas: draw the tree again (it is drawn only on demand)
  g.scale(k, k);
  document.querySelectorAll('.rcap').forEach(el => { if (el.style.display !== 'none') drawEl(g, el, 1); });
  document.querySelectorAll('.lbl').forEach(lbl => {
    if (lbl.style.display === 'none') return;
    const op = parseFloat(getComputedStyle(lbl).opacity); if (op < 0.2) return;
    const inner = lbl.firstChild; if (inner) drawEl(g, inner, op, lbl.classList.contains('star'));
  });
  // crop to the free area and add a caption line
  const L = T.dockLeft(false), R = W - T.dockRight(), top = T.topH(), capH = 30;
  const out = document.createElement('canvas'); out.width = (R - L) * k; out.height = (H - top + capH) * k;
  const o = out.getContext('2d');
  o.drawImage(full, L * k, top * k, (R - L) * k, (H - top) * k, 0, 0, (R - L) * k, (H - top) * k);
  o.scale(k, k);
  o.fillStyle = bcs.backgroundColor || '#f7f7f5'; o.fillRect(0, H - top, R - L, capH);
  o.fillStyle = cv('--accent') || '#d7261e'; o.fillRect(0, H - top, R - L, 1);
  const who = T.ROOT === T.HOME_ROOT ? '' : ` · as seen by ${P[T.ROOT].name}`;
  const sel = T.focusId ? ` · ${P[T.focusId].name}` : '';
  const day = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  o.font = '500 14px Inter, sans-serif'; o.fillStyle = cv('--ink') || '#111'; o.textBaseline = 'middle';
  o.fillText(`Moore Family Tree${who}${sel}${T.yearOn ? ' · ' + T.yearVal : ''}`, 12, H - top + capH / 2);
  o.font = '12px Inter, sans-serif'; o.fillStyle = cv('--muted') || '#767676'; o.textAlign = 'right';
  o.fillText(day, R - L - 12, H - top + capH / 2);
  out.toBlob(b => {
    if (!b) { toast('The picture could not be made'); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b);
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    a.download = `moore-family-tree-${stamp}.png`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast(`Saved a ${out.width} × ${out.height} picture to your downloads`);
  }, 'image/png');
}
// draw one HTML box (background, border, pictures, then its text one word at a time) onto the canvas
function drawEl(g, el, alpha, star) {
  const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
  const cs = getComputedStyle(el);
  g.save(); g.globalAlpha = alpha;
  const rad = parseFloat(cs.borderTopLeftRadius) || 0;
  const path = () => { g.beginPath(); g.roundRect ? g.roundRect(r.left, r.top, r.width, r.height, rad) : g.rect(r.left, r.top, r.width, r.height); };
  if (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)') { path(); g.fillStyle = cs.backgroundColor; g.fill(); }
  const bw = parseFloat(cs.borderTopWidth) || 0;
  if (bw > 0 && cs.borderTopStyle !== 'none') { path(); g.lineWidth = bw; g.strokeStyle = cs.borderTopColor; g.stroke(); }
  const lw = parseFloat(cs.borderLeftWidth) || 0;
  if (lw > bw + 0.5) { g.fillStyle = cs.borderLeftColor; g.fillRect(r.left, r.top, lw, r.height); }
  el.querySelectorAll('img').forEach(img => {
    const q = img.getBoundingClientRect();
    if (img.complete && img.naturalWidth && q.width) {
      // object-fit: cover
      const s = Math.max(q.width / img.naturalWidth, q.height / img.naturalHeight), sw = q.width / s, sh = q.height / s;
      try { g.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, q.left, q.top, q.width, q.height); } catch (err) { /* skip */ }
    }
  });
  const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange();
  let first = true;
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    const pcs = getComputedStyle(n.parentElement);
    g.font = `${pcs.fontStyle} ${pcs.fontWeight} ${pcs.fontSize} ${pcs.fontFamily}`;
    g.fillStyle = pcs.color; g.textBaseline = 'middle';
    const pa = parseFloat(pcs.opacity); g.globalAlpha = alpha * (isNaN(pa) ? 1 : pa);
    const txt = n.textContent, re = /\S+/g; let m;
    while ((m = re.exec(txt))) {
      range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length);
      const q = range.getBoundingClientRect(); if (!q.width) continue;
      if (star && first) { // the noteworthy star is a CSS ::before, which has no text node of its own
        g.save(); g.fillStyle = '#ffd76a'; g.fillText('★', q.left - g.measureText('★ ').width, q.top + q.height / 2); g.restore();
      }
      first = false;
      g.fillText(m[0], q.left, q.top + q.height / 2);
    }
  }
  g.restore();
}

/* =====================================================================================================
   2. Fly the line
   The camera visits each person on the way from someone to you, one generation at a time, looking in from
   just outside the cone, with a caption naming them and how they are related. ‹ › step, Space pauses,
   Esc stops. Dragging the view pauses it too.
   ===================================================================================================== */
const fly = { on: false, path: [], i: 0, timer: null, paused: false, start: null };
const STEP_MS = 2300;
function startFly(path, startId) {
  stopFly(false);
  path = path.filter(x => P[x] && nodes[x]);
  if (path.length < 2) return;
  closeMap();
  T.focusPerson(startId || path[0], false); // opens their page and lights the way to you
  Object.assign(fly, { on: true, path, i: 0, paused: false, start: startId || path[0] });
  $('#flycap').hidden = false; document.body.classList.add('flying');
  flyStep(0);
}
function flyStep(i) {
  if (!fly.on) return;
  fly.i = Math.max(0, Math.min(fly.path.length - 1, i));
  const id = fly.path[fly.i];
  T.setHover(id); T.applyHighlight();
  const p = nodes[id].position.clone();
  let out = new THREE.Vector3(p.x, 0, p.z);
  if (out.length() < 1) out = camera.position.clone().sub(controls.target).setY(0);
  if (!T.mode3) out.set(0, 0, 1); // the flat view: always straight on
  out.normalize();
  T.flyTo(p, p.clone().add(out.multiplyScalar(24)).add(new THREE.Vector3(0, 8, 0)), fly.i === 0 ? 1300 : 1150);
  const n = fly.path.length;
  $('#flycap .fc-step').textContent = `${fly.i + 1} of ${n}` + (fly.i === n - 1 ? ' · end of the line' : '');
  $('#flycap .fc-name').innerHTML = `${esc(P[id].name)} <small>${esc(yrs(id))}</small>`;
  $('#flycap .fc-rel').textContent = T.relLabel(id);
  // how sure the step just travelled is (the evidence grade of that parent link), in plain words
  const ev = $('#flycap .fc-ev');
  if (fly.i > 0) {
    const was = fly.path[fly.i - 1], blood = T.parents(was).includes(id) || T.parents(id).includes(was);
    const lg = T.linkGrade(was, id), weak = lg.grade !== 'PROVEN' && lg.grade !== 'STRONG';
    ev.innerHTML = !blood ? `Married to ${nm(was)}` : `Link from ${nm(was)}: <b class="g-${lg.grade.toLowerCase()}">${esc(lg.word)}</b>${weak ? ` <small>(see ${nm(lg.child)}’s page)</small>` : ''}`;
    ev.hidden = false;
  } else { ev.textContent = ''; ev.hidden = true; }
  $('#flycap [data-fly="pause"]').textContent = fly.paused ? '▶' : '❚❚';
  clearTimeout(fly.timer);
  if (!fly.paused) fly.timer = setTimeout(() => { if (fly.i < n - 1) flyStep(fly.i + 1); else fly.timer = setTimeout(() => stopFly(true), 1800); }, fly.i === 0 ? STEP_MS + 600 : STEP_MS);
}
function stopFly(refocus) {
  if (!fly.on) return;
  fly.on = false; clearTimeout(fly.timer);
  $('#flycap').hidden = true; document.body.classList.remove('flying');
  T.setHover(null); T.applyHighlight();
  if (refocus && fly.start) T.focusPerson(fly.start, false);
}
function pauseFly(force) {
  if (!fly.on) return;
  fly.paused = force != null ? force : !fly.paused;
  if (fly.paused) { clearTimeout(fly.timer); $('#flycap [data-fly="pause"]').textContent = '▶'; }
  else flyStep(fly.i);
}
$('#flycap').addEventListener('click', e => {
  const b = e.target.closest('button[data-fly]'); if (!b) return;
  const a = b.dataset.fly;
  if (a === 'stop') stopFly(true);
  else if (a === 'pause') pauseFly();
  else { fly.paused = true; flyStep(fly.i + (a === 'next' ? 1 : -1)); }
});
renderer.domElement.addEventListener('pointerdown', () => { if (fly.on && !fly.paused) pauseFly(true); });
T.startFly = startFly; // app.js: "Fly this line" on a shared ancestor's page
// the path from a person down to you (for a cousin: up to the shared ancestor, then down)
function pathToYou(id) { const k = T.kin(id); return k && k.path.length > 1 ? k.path.slice().reverse() : null; }

/* =====================================================================================================
   3. Family chart: grandparents, parents, the person and their spouses, children and grandchildren
   ===================================================================================================== */
let chartFor = null;
const BW = 132, BH = 52, GX = 12, GY = 40, SLOT = BW + GX;
function openChart(id) { chartFor = id; $('#chart').hidden = false; drawChart(); }
function closeChart() { chartFor = null; $('#chart').hidden = true; }
function drawChart() {
  const id = chartFor; if (!id || !P[id]) return closeChart();
  $('#chartName').textContent = P[id].name;
  const boxes = [], links = [];
  const add = (pid, x, row, cls) => { boxes.push({ id: pid, x, row, cls }); return x; };
  const fm = x => x ? T.fatherMother(x) : [null, null];
  const [fa, mo] = fm(id), gp = [...fm(fa), ...fm(mo)];
  const hasGp = gp.some(Boolean);
  // top: grandparents over their child, parents over the person (who sits at x = 0)
  const px = hasGp ? [-1, 1] : [-0.5, 0.5];
  [[fa, px[0], gp.slice(0, 2)], [mo, px[1], gp.slice(2, 4)]].forEach(([par, x, gps]) => {
    if (!fa && !mo) return;
    add(par, x, 1, par ? '' : 'unknown');
    if (par && gps.some(Boolean)) {
      const xs = [x - 0.5, x + 0.5];
      gps.forEach((g2, i) => add(g2, xs[i], 0, g2 ? '' : 'unknown'));
      links.push({ from: xs, fromRow: 0, to: [x], toRow: 1 });
    }
  });
  if (fa || mo) links.push({ from: px, fromRow: 1, to: [0], toRow: 2 });
  add(id, 0, 2, 'me');
  // the person's marriages, each with its children, and each child's children
  const fams = arr(P[id].fams).filter(f => F[f]);
  const groups = fams.map(f => ({ sp: F[f].husb === id ? F[f].wife : F[f].husb, kids: arr(F[f].children).filter(c => P[c]) }));
  const spX = {};
  groups.forEach((gr, i) => { if (gr.sp && P[gr.sp]) spX[gr.sp] = add(gr.sp, i + 1, 2, 'spouse'); });
  const allKids = groups.flatMap(gr => gr.kids.map(c => ({ c, sp: gr.sp, gk: T.children(c) })));
  const width = allKids.reduce((a, k) => a + Math.max(1, k.gk.length), 0);
  const nSp = Object.keys(spX).length;
  let x0 = (nSp ? 0.5 : 0) - (width - 1) / 2;
  groups.forEach((gr, gi) => {
    const kx = [];
    allKids.filter(k => k.sp === gr.sp && gr.kids.includes(k.c)).forEach(k => {
      const w = Math.max(1, k.gk.length), cx = x0 + (w - 1) / 2;
      add(k.c, cx, 3, ''); kx.push(cx);
      if (k.gk.length) { const gx = k.gk.map((g3, j) => add(g3, x0 + j, 4, 'small')); links.push({ from: [cx], fromRow: 3, to: gx, toRow: 4 }); }
      x0 += w;
    });
    // each marriage's children hang from their own rail, a little lower for each later marriage
    if (kx.length) links.push({ from: spX[gr.sp] != null ? [0, spX[gr.sp]] : [0], fromRow: 2, to: kx, toRow: 3, dy: groups.length > 1 ? (gi - (groups.length - 1) / 2) * 8 : 0 });
  });
  // place in pixels
  const minX = Math.min(...boxes.map(b => b.x)), maxX = Math.max(...boxes.map(b => b.x));
  const rows = [...new Set(boxes.map(b => b.row))].sort((a, b) => a - b), rowY = {};
  rows.forEach((r, i) => { rowY[r] = 26 + i * (BH + GY); });
  const X = x => 14 + (x - minX) * SLOT, Wd = X(maxX) + BW + 14, Ht = rowY[rows[rows.length - 1]] + BH + 14;
  const ROWNAME = ['Grandparents', 'Parents', '', 'Children', 'Grandchildren'];
  let svg = `<svg width="${Wd}" height="${Ht}" class="clines">`;
  links.forEach(l => {
    const yA = rowY[l.fromRow] + BH, yB = rowY[l.toRow], ym = (yA + yB) / 2 + (l.dy || 0);
    const xs = l.from.map(x => X(x) + BW / 2), xt = l.to.map(x => X(x) + BW / 2);
    xs.forEach(x => { svg += `<line x1="${x}" y1="${yA}" x2="${x}" y2="${ym}"/>`; });
    xt.forEach(x => { svg += `<line x1="${x}" y1="${ym}" x2="${x}" y2="${yB}"/>`; });
    const all = xs.concat(xt); svg += `<line x1="${Math.min(...all)}" y1="${ym}" x2="${Math.max(...all)}" y2="${ym}"/>`;
  });
  // marriages: an arc over the row from the person to each spouse
  Object.values(spX).forEach((sx, i) => {
    const y = rowY[2], x1 = X(0) + BW - 14, x2 = X(sx) + 18, top = y - 9 - 6 * i;
    svg += `<path class="marr" d="M${x1} ${y} C ${x1} ${top}, ${x2} ${top}, ${x2} ${y}"/>`;
  });
  svg += `</svg>`;
  let h = svg;
  rows.forEach(r => { if (ROWNAME[r]) h += `<div class="crow" style="top:${rowY[r] - 17}px">${ROWNAME[r]}</div>`; });
  boxes.forEach(b => {
    const st = `left:${X(b.x)}px;top:${rowY[b.row]}px;width:${BW}px;height:${BH}px`;
    if (!b.id) { h += `<div class="cbox unknown" style="${st}">not known</div>`; return; }
    const col = hex(T.colorOf(b.id)), k = b.id === T.ROOT ? 'you' : (T.kin(b.id) || {}).name || '';
    h += `<div class="cbox ${b.cls}${T.direct.has(b.id) ? ' direct' : ''}" data-id="${b.id}" style="${st};border-left-color:${col}" title="${esc(P[b.id].name)} · ${esc(T.lifeLine(b.id))}${k ? ' · ' + esc(k) : ''}">`
      + `<b>${esc(P[b.id].name)}</b><small>${esc(yrs(b.id)) || '&nbsp;'}</small></div>`;
  });
  if (!fa && !mo && !allKids.length && !nSp) h += `<div class="cnone">No parents, spouse or children are recorded for ${esc(P[id].name)}.</div>`;
  const body = $('#chartBody'); body.innerHTML = `<div class="cwrap" style="width:${Wd}px;height:${Ht}px">${h}</div>`;
  // keep the person in view when the chart is wider than the box
  const me = body.querySelector('.cbox.me'); if (me) body.scrollLeft = Math.max(0, me.offsetLeft - body.clientWidth / 2 + BW / 2);
}
$('#chartBody').addEventListener('click', e => { const b = e.target.closest('.cbox[data-id]'); if (b) T.focusPerson(b.dataset.id); });
$('#chartClose').onclick = closeChart;

/* =====================================================================================================
   4. Lifelines: a bar for each life, drawn on the year control's own scale (1580 to now, the strip under the
   bars), so the year line runs through everyone alive then and moving the year moves everything together.
   With a person selected: the chain from you to them and their own family; otherwise you and your nearest
   ancestors. People with no birth year get a faded bar from an estimate (marked "c.").
   ===================================================================================================== */
const NOW = new Date().getFullYear();
function lifeSet() {
  const f = T.focusId, s = new Set();
  if (f && P[f]) {
    const k = T.kin(f); (k ? k.path : [f]).forEach(x => s.add(x));
    T.parents(f).forEach(x => s.add(x)); T.spouses(f).forEach(x => s.add(x)); T.children(f).forEach(x => s.add(x));
  } else {
    const walk = (x, d) => { if (!x || d > 3) return; s.add(x); T.fatherMother(x).forEach(p => walk(p, d + 1)); };
    walk(T.ROOT, 0); T.siblings(T.ROOT).forEach(x => s.add(x));
  }
  const by = x => P[x].by || T.estYear(x);
  return [...s].filter(x => P[x] && (P[x].by || P[x].dy)).sort((a, b) => by(a) - by(b)).slice(0, 60);
}
// a marriage year passing (the year moving forward over it, as when playing): the couple's bars brighten for a
// moment and say "married" — families joining
let lifeRows = -1;
const wedUntil = {}; let lastLifeYear = null, wedT = null;
const marrYears = id => T.spouses(id).length ? arr(P[id].fams).filter(f => F[f]).map(f => {
  const ev = arr(F[f].events).find(e => e.tag === 'MARR' && e.date); const m = ev && String(ev.date).match(/\d{4}/); return m ? +m[0] : null;
}).filter(Boolean) : [];
function drawLifelines() {
  const box = $('#lifelines');
  if (!T.yearOn) { lifeRows = -1; box.innerHTML = ''; lastLifeYear = null; return; }
  const list = lifeSet(), y = T.yearVal, f = T.focusId, now = performance.now();
  if (lastLifeYear != null && y > lastLifeYear && y - lastLifeYear <= 5)
    list.forEach(id => { if (marrYears(id).some(my => my > lastLifeYear && my <= y)) wedUntil[id] = now + 1400; });
  lastLifeYear = y;
  const a0 = T.YEAR_MIN, a1 = T.YEAR_MAX, pct = v => ((v - a0) / Math.max(1, a1 - a0) * 100);
  let h = `<div class="ll-head"><div>${f && f !== T.ROOT ? `Lifespans: from you to <b>${esc(P[f].name)}</b>, with their family` : 'Lifespans: you and your nearest ancestors'}</div><span>click a name to open · drag the scale to change the year</span></div><div class="ll-rows">`;
  list.forEach(id => {
    const p = P[id], est = !p.by, b = p.by || (p.dy ? p.dy - 60 : T.estYear(id));
    const living = !p.dy && !p.dead && b > NOW - 105;
    const end = p.dy || (living ? NOW : null), endShown = end || b + 70;
    const l = Math.max(0, pct(b)), w = Math.max(0.6, pct(Math.min(endShown, a1)) - l);
    const alive = y >= b && y <= endShown, age = alive ? y - b : null;
    const wed = wedUntil[id] > now;
    const label = `${esc(T.shortName(p.name))} <small>${est ? `c. ${b}–${p.dy || '?'}` : esc(yrs(id))}${age != null ? ` · ${end && !est || living ? '' : 'about '}${age} in ${y}` : ''}${wed ? ' · married' : ''}</small>`;
    const right = l + w > 62; // the name stands beside its bar, never on it: after the bar, or before it near the right edge
    h += `<button type="button" class="ll-row${alive ? ' alive' : ''}${wed ? ' wed' : ''}${id === f ? ' me' : ''}" data-id="${id}" title="${esc(p.name)} · ${esc(T.lifeLine(id))}" aria-label="${esc(p.name)}, ${esc(T.lifeLine(id))}">`
      + `<span class="ll-bar${end ? '' : ' open'}${est ? ' est' : ''}" style="left:${l}%;width:${w}%;background:${hex(T.colorOf(id))}"></span>`
      + `<span class="ll-name" style="${right ? `right:${100 - l}%;text-align:right` : `left:${l + w}%`}">${label}</span></button>`;
  });
  if (!list.length) h += `<div class="ll-none">No years are recorded for these people.</div>`;
  h += `<div class="ll-cursor" style="left:${pct(y)}%"></div></div>`;
  box.innerHTML = h;
  if (list.length !== lifeRows) { lifeRows = list.length; T.setOffset(); } // the timeline grew or shrank: frame the tree above it
  // take the flash off again once it is over (when nothing else redraws the bars first)
  const next = Math.min(...list.map(id => wedUntil[id] > now ? wedUntil[id] : Infinity));
  clearTimeout(wedT); if (next < Infinity) wedT = setTimeout(drawLifelines, next - now + 20);
}
$('#lifelines').addEventListener('click', e => { const r = e.target.closest('.ll-row[data-id]'); if (r) T.focusPerson(r.dataset.id); });
/* =====================================================================================================
   5. Map: every place in research/places.csv with coordinates, coloured by family line. Follows the
   timeline (only places in use in the chosen year), the Relatives slider, Arrivals (the voyage of each
   immigrant) and the selected person (their places, and the path of their line down to you).
   The base map (Esri's grey canvas) and the Leaflet library come from the internet, so the map needs a connection.
   ===================================================================================================== */
let map = null, mapLayer = null, leafletP = null, lastFitKey = '';
const placesWithCoords = arr(D.places).filter(pl => isFinite(parseFloat(pl.lat)) && isFinite(parseFloat(pl.lon)));
const TYPE_R = { origin: 7, settlement: 7, home: 6, land: 5, port: 6, event: 5, grave: 4 };
const TYPE_NAME = { origin: 'origin', settlement: 'settlement', home: 'home', land: 'land', port: 'port of arrival', event: 'event', grave: 'grave' };
function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (leafletP) return leafletP;
  leafletP = new Promise((res, rej) => {
    const css = document.createElement('link'); css.rel = 'stylesheet';
    css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.appendChild(css);
    const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
    s.onload = () => window.L ? res(window.L) : rej(new Error('no Leaflet')); s.onerror = () => { leafletP = null; rej(new Error('offline')); };
    document.head.appendChild(s);
  });
  return leafletP;
}
// base map follows the theme: light grey by day, dark grey at night
let mapTiles = [];
function setMapTiles() {
  if (!map || !window.L) return;
  mapTiles.forEach(l => map.removeLayer(l));
  const esri = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/', k = document.body.classList.contains('night') ? 'Dark' : 'Light';
  mapTiles = [
    L.tileLayer(esri + 'World_' + k + '_Gray_Base/MapServer/tile/{z}/{y}/{x}', { maxZoom: 16, attribution: 'Base map &copy; Esri, HERE, Garmin, &copy; OpenStreetMap contributors' }).addTo(map),
    L.tileLayer(esri + 'World_' + k + '_Gray_Reference/MapServer/tile/{z}/{y}/{x}', { maxZoom: 16, pane: 'shadowPane' }).addTo(map),
  ];
  mapTiles.forEach(l => l.bringToBack && l.bringToBack());
}
T.on('theme', () => setMapTiles());
function openMap() {
  stopFly(false);
  $('#map').hidden = false; document.body.classList.add('mapon'); $('#btnMap').classList.add('on');
  loadLeaflet().then(L => {
    if (!map) {
      $('#mapCanvas').innerHTML = ''; // drop an "offline" message left by an earlier failed try
      // no zooming out past the whole world, and no panning off into the blank bands above and below it
      map = L.map('mapCanvas', { zoomControl: true, worldCopyJump: true, preferCanvas: true, minZoom: 2, maxBounds: [[-70, -200], [80, 200]] }).setView([42, -40], 3);
      setMapTiles();
      mapLayer = L.layerGroup().addTo(map);
    }
    lastFitKey = '';
    setTimeout(() => { map.invalidateSize(); drawMap(true); }, 30);
  }).catch(() => {
    $('#mapCanvas').innerHTML = '<div class="mapoff">The map needs an internet connection for the base map (Esri) and the map library. The rest of the tree works offline.</div>';
  });
}
function closeMap() {
  if ($('#map').hidden) return;
  $('#map').hidden = true; document.body.classList.remove('mapon'); $('#btnMap').classList.remove('on');
}
// one place per person for the path of a line: their earliest dated place (origin before settlement on a tie)
const TYPE_ORDER = ['origin', 'port', 'settlement', 'home', 'land', 'event', 'grave'];
// the place in use when they were born if there is one, else their earliest place after birth, else any
function firstPlace(id) {
  const all = arr(T.placesBy[id]).filter(pl => isFinite(parseFloat(pl.lat)));
  const list = all.filter(pl => pl.type !== 'grave'), by = P[id].by;
  if (!list.length) return null;
  const sort = l => l.slice().sort((a, b) => (+a.y1 || 9999) - (+b.y1 || 9999) || TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type));
  if (by) {
    const covering = list.filter(pl => +pl.y1 && +pl.y1 <= by && by <= (+pl.y2 || +pl.y1 + 2));
    if (covering.length) return sort(covering).pop(); // the latest one that still covers the birth year
    const after = list.filter(pl => +pl.y1 >= by - 2);
    if (after.length) return sort(after)[0];
  }
  return sort(list)[0];
}
function inYear(pl, y) {
  const a = +pl.y1, b = +pl.y2 || (a ? a + 25 : 0);
  if (!a) return false;
  return a <= y && y <= Math.max(a, b);
}
function drawMap(fit) {
  if (!map || $('#map').hidden) return;
  const L = window.L; mapLayer.clearLayers();
  const f = T.focusId, y = T.yearVal, yOn = T.yearOn;
  const lit = new Set();
  let pathStops = [];
  if (f && P[f]) {
    const k = T.kin(f), chain = (k ? k.path : [f]).slice().reverse(); // from them to you
    chain.forEach(x => lit.add(x));
    // the line in time order: oldest generation first
    const ordered = T.direct.has(f) || f === T.ROOT ? chain : chain.slice().sort((a, b) => (T.estYear(a) || 0) - (T.estYear(b) || 0));
    ordered.forEach(x => { const pl = firstPlace(x); if (pl && (!yOn || +pl.y1 <= y)) pathStops.push({ id: x, pl }); });
    pathStops = pathStops.filter((s, i) => !i || s.pl.lat !== pathStops[i - 1].pl.lat || s.pl.lon !== pathStops[i - 1].pl.lon);
  }
  const shown = [];
  placesWithCoords.forEach(pl => {
    const ppl = arr(pl.people).filter(x => P[x]);
    if (!ppl.length || ppl.every(x => T.hiddenRel(x))) return;
    if (yOn && !inYear(pl, y)) return;
    const on = !f || ppl.some(x => lit.has(x));
    const lead = ppl.find(x => lit.has(x)) || ppl[0], col = hex(T.colorOf(lead));
    const m = L.circleMarker([+pl.lat, +pl.lon], { radius: (TYPE_R[pl.type] || 5) * (on && f ? 1.2 : 1), color: on ? '#14110d' : col, weight: on ? 1.5 : 1, fillColor: col, fillOpacity: on ? 0.9 : 0.18, opacity: on ? 1 : 0.4 });
    m.bindPopup(() => placePopup(pl), { maxWidth: 320 });
    m.bindTooltip(esc(T.fmtPlace(pl.name)), { direction: 'top', offset: [0, -6] });
    m.addTo(mapLayer); if (on) shown.push([+pl.lat, +pl.lon]);
  });
  // voyages: origin -> port -> settlement for everyone who arrived, when Arrivals is on
  if (T.arrivalsOn) Object.entries(T.arrival).forEach(([pid, a]) => {
    if (T.hiddenRel(pid) || (f && !lit.has(pid))) return;
    const pts = [a.origin, a.port, a.settle].filter(pl => pl && isFinite(parseFloat(pl.lat))).map(pl => [+pl.lat, +pl.lon]);
    if (pts.length > 1) { L.polyline(pts, { color: '#ffd76a', weight: 1.6, opacity: 0.7, dashArray: '5 6' }).bindTooltip(esc(P[pid].name) + ' ⚓ ' + esc(a.origin.y1 || ''), { sticky: true }).addTo(mapLayer); pts.forEach(p => shown.push(p)); }
  });
  // the path of the selected person's line down to you
  if (pathStops.length) {
    const pts = pathStops.map(s => [+s.pl.lat, +s.pl.lon]);
    if (pts.length > 1) {
      L.polyline(pts, { color: '#14110d', weight: 6, opacity: 0.8 }).addTo(mapLayer);
      L.polyline(pts, { color: hex(T.colorOf(f)), weight: 3, opacity: 0.95 }).addTo(mapLayer);
    }
    pathStops.forEach((s, i) => {
      const icon = L.divIcon({ className: 'mstop', html: `<span>${i + 1}</span>`, iconSize: [18, 18], iconAnchor: [9, 9] });
      L.marker([+s.pl.lat, +s.pl.lon], { icon, zIndexOffset: 1000 })
        .bindTooltip(`${i + 1}. ${nm(s.id)} · ${esc(P[s.id].by && +s.pl.y1 <= P[s.id].by ? P[s.id].by : (s.pl.y1 || ''))} ${esc(T.placeShort(s.pl.name))}`, { direction: 'right', offset: [10, 0], permanent: pathStops.length <= 14, className: 'mtip' })
        .on('click', () => T.focusPerson(s.id, false)).addTo(mapLayer);
      shown.push([+s.pl.lat, +s.pl.lon]);
    });
  }
  const nPlaces = mapLayer.getLayers().filter(l => l instanceof L.CircleMarker).length;
  $('#mapInfo').innerHTML = [
    `${nPlaces} place${nPlaces === 1 ? '' : 's'}`,
    yOn ? `in use in ${y}` : '',
    f ? `${esc(P[f].name)}${pathStops.length > 1 ? `: the line down to ${T.ROOT === f ? 'you' : 'you, ' + pathStops.length + ' stops'}` : ''}` : '',
    T.arrivalsOn ? 'voyages shown' : ''].filter(Boolean).join(' · ');
  $('#mapKey').innerHTML = f
    ? (pathStops.length ? 'Numbered stops: the first recorded place of each generation, oldest first. Dim circles: everyone else.' : 'No mapped places for this person or the line to you yet. Dim circles: everyone else.')
    : 'Each circle is a place, coloured by family line; larger = origin, settlement or home. Select a person to see their line’s path. The Timeline and Arrivals buttons work here too.';
  const key = `${f}|${T.arrivalsOn}|${T.ROOT}`;
  // with a line's path shown, frame its stops only: one far-off place of some relative must not zoom out to the world
  const fitTo = pathStops.length > 1 ? pathStops.map(s => [+s.pl.lat, +s.pl.lon]) : shown;
  if ((fit || key !== lastFitKey) && fitTo.length) {
    lastFitKey = key;
    if (fitTo.length === 1) map.setView(fitTo[0], 9); else map.fitBounds(L.latLngBounds(fitTo).pad(0.15), { maxZoom: 10 });
  }
}
function placePopup(pl) {
  const ppl = arr(pl.people).filter(x => P[x]);
  const when = pl.y1 ? `${pl.y1}${pl.y2 && pl.y2 !== pl.y1 ? '–' + pl.y2 : ''}` : '';
  return `<div class="mpop"><b>${esc(T.fmtPlace(pl.name))}</b><div class="mmeta">${esc(TYPE_NAME[pl.type] || pl.type)}${when ? ' · ' + esc(when) : ''}</div>`
    + `<div class="mppl">${ppl.map(x => `<button class="mlink" data-id="${x}">${esc(P[x].name)}</button>`).join(', ')}</div>`
    + (pl.desc ? `<div class="mdesc">${esc(pl.desc.length > 260 ? pl.desc.slice(0, 257) + '…' : pl.desc)}</div>` : '') + `</div>`;
}
$('#map').addEventListener('click', e => { const b = e.target.closest('.mlink'); if (b) T.focusPerson(b.dataset.id, false); });
$('#mapClose').onclick = closeMap;
$('#btnMap').onclick = () => ($('#map').hidden ? openMap() : closeMap());

/* ---------- wiring: person page buttons, Mayflower lines, events, keys ---------- */
T.on('panel', id => {
  const nav = $('#panelBody .pnav'); if (!nav) return;
  const k = T.kin(id), canFly = id !== T.ROOT && k && k.path.length > 1;
  const row = document.createElement('div'); row.className = 'ptools';
  row.innerHTML = (canFly ? `<button data-x="fly" title="The camera travels from ${esc(P[id].name)} to you, one generation at a time">✈ ${T.direct.has(id) ? 'Fly down the line' : 'Fly the path'} to you</button>` : '')
    + `<button data-x="chart" title="A flat chart: grandparents, parents, spouses, children and grandchildren (C)">Family chart</button>`
    + (T.children(id).length ? `<button data-x="desc" data-spot="desc" aria-pressed="false" title="Light ${esc(P[id].name)} and everyone descended from them; the rest is dimmed, not hidden (press again to go back)">Light their descendants</button>` : '')
    + `<button data-x="map" title="Their places, and their line's path to you, on a map (M)">On the map</button>`;
  ($('#panelBody .notable') || $('#panelBody .dates') || nav).after(row); // under the name
  row.addEventListener('click', e => {
    const b = e.target.closest('button[data-x]'); if (!b) return;
    if (b.dataset.x === 'fly') startFly(pathToYou(id), id);
    if (b.dataset.x === 'chart') openChart(id);
    if (b.dataset.x === 'desc') T.lightDescendants(id);
    if (b.dataset.x === 'map') openMap();
  });
});
T.on('mayflower', chains => {
  const hs = [...document.querySelectorAll('#panelBody h2')];
  chains.forEach((c, i) => {
    if (!hs[i]) return;
    const b = document.createElement('button'); b.className = 'flybtn'; b.textContent = '✈ Fly this line';
    b.title = `The camera travels from ${P[c[0]].name} down to you`;
    b.onclick = () => startFly(c, c[0]);
    hs[i].appendChild(b);
  });
});
T.on('focus', id => {
  if (fly.on && !fly.path.includes(id)) stopFly(false); // opening someone off the path ends the flight
  if (chartFor && id !== chartFor) { chartFor = id; drawChart(); }
  drawLifelines(); drawMap(false);
  if (map && !$('#map').hidden) setTimeout(() => map.invalidateSize(), 50);
});
T.on('clear', () => {
  if (fly.on) return;
  closeChart(); drawLifelines(); drawMap(false);
  if (map && !$('#map').hidden) setTimeout(() => map.invalidateSize(), 50);
});
T.on('year', () => { drawLifelines(); drawMap(false); });
T.on('arrivals', () => { drawMap(false); if (map && !$('#map').hidden) setTimeout(() => map.invalidateSize(), 50); });
T.on('relayout', () => { stopFly(false); closeChart(); drawLifelines(); drawMap(true); });
T.on('reset', () => { stopFly(false); closeChart(); closeMap(); });
$('#btnSave').onclick = savePicture;
addEventListener('resize', () => { if (map && !$('#map').hidden) map.invalidateSize(); });

// keys: these run before the tree's own keys, so they can take over Esc, Space and the arrows while flying
addEventListener('keydown', e => {
  if (inField(e) || e.ctrlKey || e.metaKey) return;
  if (!$('#help').hidden) return; // the help screen is open: M, C, L, P do nothing behind it, and Esc closes it (app.js)
  const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if (fly.on) {
    if (e.key === 'Escape') { stop(); stopFly(true); return; }
    if (e.key === ' ') { stop(); pauseFly(); return; }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { stop(); fly.paused = true; flyStep(fly.i + (e.key === 'ArrowRight' ? 1 : -1)); return; }
  }
  if (e.key === 'Escape' && chartFor) { stop(); closeChart(); return; }
  if (e.key === 'Escape' && !$('#map').hidden && $('#panel').hidden) { stop(); closeMap(); return; }
  if (e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'm') { stop(); $('#btnMap').click(); }
  else if (k === 'c') { stop(); if (chartFor) closeChart(); else openChart(T.focusId || T.ROOT); }
  else if (k === 'l') { stop(); T.showTimeline(!T.yearOn); }
  else if (k === 'p') { stop(); savePicture(); }
}, true);
})();
