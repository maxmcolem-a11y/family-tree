/* Moore Family Tree — keeping visitors from getting lost (5 Dec 2026):
   1. "Lost? Show the whole tree": a chip near Fit that appears only when the view has drifted off the tree
      (fewer than about five people on screen, or the camera inside the outer bands with the direct line off screen)
      and goes again as soon as the tree is back in view. One press frames the tree as at the start.
   2. The ring plan: a small round plan of the tree seen from above (the generation rings, the four family lines in
      their colours, you at the centre, the selected person, and a wedge for where the camera is and which way it
      looks). Click a line to light it (and fit it), the centre to go to you. It is redrawn only after the tree was
      drawn (render on demand), so it costs nothing while nothing moves. Shown by default on wider screens; the ×
      on it, or the switch in the help screen, turns it off (remembered in this browser). On a phone it opens from
      the Menu. */
(function () {
'use strict';
const T = window.__tree; if (!T) return;
const { P, nodes, camera, controls } = T;
const $ = s => document.querySelector(s);
const narrow = () => innerWidth <= 820 || innerHeight <= 500;

/* ---------- 1. the "Lost?" chip ---------- */
const chip = $('#lostChip');
let showT = null, last = null;
function isLost(v) {
  if (!v || document.body.classList.contains('flying') || document.body.classList.contains('mapon')) return false;
  if (v.focusOn) return false; // the selected person is in view: not lost, just close up
  return v.n < 5 || (v.inside && v.nDirect === 0);
}
T.on('view', v => {
  last = v;
  if (!isLost(v)) { clearTimeout(showT); showT = null; if (!chip.hidden) chip.hidden = true; return; }
  // show it only once the camera has settled
  if (chip.hidden && !showT) showT = setTimeout(function check() {
    showT = null;
    if (T.tweening || T.morphing) { showT = setTimeout(check, 300); return; }
    if (isLost(last)) chip.hidden = false;
  }, 600);
});
chip.addEventListener('click', () => { chip.hidden = true; T.goHome(900); });

/* ---------- 2. the ring plan ---------- */
const box = $('#plan'), cv = $('#planCanvas'), g = cv.getContext('2d');
const SIZE = 124;
let planPref = false; try { planPref = localStorage.getItem('trialPlan') === '1'; } catch (err) { /* private window */ }
let phoneOpen = false; // on a phone the plan opens from the Menu, for this visit only
const hex = n => '#' + (n >>> 0).toString(16).padStart(6, '0');
function wanted() { return narrow() ? phoneOpen : planPref; }
function updateShown() {
  const on = wanted() && T.mode3 && !document.body.classList.contains('mapon');
  box.hidden = !on; document.body.classList.toggle('planon', on && !narrow());
  const b = $('#btnPlan'); if (b) { b.classList.toggle('on', wanted()); b.setAttribute('aria-pressed', wanted()); }
  if (on) draw();
}
function setPref(on) {
  if (narrow()) phoneOpen = on;
  else { planPref = on; try { localStorage.setItem('trialPlan', on ? '1' : '0'); } catch (err) { /* ignore */ } }
  updateShown();
}
// how far out the tree reaches (for the plan's scale): the furthest person shown, worked out when the tree changes
let reach = 100, ringList = [];
function measure() {
  reach = 20;
  T.ids.forEach(id => { const m = nodes[id]; if (m.visible) reach = Math.max(reach, Math.hypot(m.position.x, m.position.z)); });
  ringList = T.layerObjs.map(o => o.r);
}
let cssKept = {}; // the theme's colours, looked up once per theme (asking the browser each time makes it restyle the page)
const css = n => cssKept[n] ?? (cssKept[n] = getComputedStyle(document.body).getPropertyValue(n).trim());
function lineSlots() {
  const founder = {}; Object.keys(T.GP).forEach(id => { founder[T.GP[id]] = id; });
  return ['moore', 'lasher', 'mee', 'nichols'].filter(s => T.SIDE[s] && T.SP[s]).map(s => ({
    slot: s, a: T.Q[s] * Math.PI / 180, span: T.SP[s] / 0.93 * Math.PI / 180, name: T.LINE_NAME[s], col: hex(T.colorOf(founder[s])) }));
}
let drawT = null, lastDraw = 0;
function draw() {
  if (box.hidden) return;
  lastDraw = performance.now();
  const dpr = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== SIZE * dpr) { cv.width = cv.height = SIZE * dpr; cv.style.width = cv.style.height = SIZE + 'px'; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, SIZE, SIZE);
  const c = SIZE / 2, R = c - 5, s = R / reach;
  const ink = css('--ink') || '#111', hair = css('--hair') || 'rgba(0,0,0,.12)', acc = css('--accent') || '#d7261e';
  // the four family lines as sectors
  const inner = Math.min(R * 0.25, T.radius(1) * s);
  lineSlots().forEach(L => {
    g.beginPath(); g.arc(c, c, R, L.a - L.span / 2, L.a + L.span / 2); g.arc(c, c, inner, L.a + L.span / 2, L.a - L.span / 2, true); g.closePath();
    g.globalAlpha = spotSlot === L.slot ? 0.75 : 0.32; g.fillStyle = L.col; g.fill(); g.globalAlpha = 1;
  });
  // generation rings
  g.strokeStyle = hair; g.lineWidth = 0.75;
  ringList.forEach(r => { const rr = r * s; if (rr > 2 && rr <= R) { g.beginPath(); g.arc(c, c, rr, 0, Math.PI * 2); g.stroke(); } });
  // you, and the selected person
  g.fillStyle = ink; g.beginPath(); g.arc(c, c, 3.2, 0, Math.PI * 2); g.fill();
  const f = T.focusId;
  if (f && nodes[f] && f !== T.ROOT) {
    const p = nodes[f].position; let x = p.x * s, y = p.z * s; const d = Math.hypot(x, y); if (d > R) { x *= R / d; y *= R / d; }
    g.fillStyle = acc; g.strokeStyle = css('--bg') || '#fff'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(c + x, c + y, 4, 0, Math.PI * 2); g.fill(); g.stroke();
  }
  // the camera: where it is (kept on the edge when it is outside the plan) and which way it looks
  const cp = camera.position, tg = controls.target;
  let x = cp.x * s, y = cp.z * s; const d = Math.hypot(x, y); if (d > R - 2) { x *= (R - 2) / d; y *= (R - 2) / d; }
  const dx = tg.x - cp.x, dz = tg.z - cp.z, hl = Math.hypot(dx, dz), full = cp.distanceTo(tg) || 1;
  g.fillStyle = acc; g.strokeStyle = acc;
  if (hl / full < 0.2) { // looking (nearly) straight down or up: a ring round the camera's spot
    g.lineWidth = 1.5; g.beginPath(); g.arc(c + x, c + y, 6, 0, Math.PI * 2); g.stroke();
  } else {
    const a = Math.atan2(dz, dx), w = 0.42, len = 20;
    g.globalAlpha = 0.45; g.beginPath(); g.moveTo(c + x, c + y);
    g.lineTo(c + x + Math.cos(a - w) * len, c + y + Math.sin(a - w) * len); g.lineTo(c + x + Math.cos(a + w) * len, c + y + Math.sin(a + w) * len);
    g.closePath(); g.fill(); g.globalAlpha = 1;
  }
  g.beginPath(); g.arc(c + x, c + y, 2.6, 0, Math.PI * 2); g.fill();
}
// redraw a few times a second at most while the tree is being drawn, and once more when it stops
function soon() {
  if (box.hidden) return;
  const now = performance.now();
  clearTimeout(drawT);
  if (now - lastDraw > 90) draw(); else drawT = setTimeout(draw, 100);
}
let spotSlot = null; // the line lit from the plan or the Legend (app.js says which)
T.on('drawn', soon);
T.on('relayout', () => { setTimeout(() => { measure(); soon(); }, 50); });
T.on('rel', () => { measure(); soon(); });
T.on('theme', () => { cssKept = {}; soon(); });
T.on('spot', slot => { spotSlot = slot; soon(); });
T.on('mode', () => updateShown());
// clicking the plan: the centre goes to you; a sector lights that family line
function hitSlot(e) {
  const r = cv.getBoundingClientRect(), x = e.clientX - r.left - SIZE / 2, y = e.clientY - r.top - SIZE / 2;
  const d = Math.hypot(x, y), R = SIZE / 2 - 5;
  if (d > R + 3) return null;
  if (d < Math.max(9, Math.min(R * 0.25, T.radius(1) * R / reach))) return 'you';
  const a = Math.atan2(y, x);
  const L = lineSlots().find(L => { let k = a - L.a; while (k > Math.PI) k -= 2 * Math.PI; while (k < -Math.PI) k += 2 * Math.PI; return Math.abs(k) <= L.span / 2; });
  return L ? L.slot : null;
}
cv.addEventListener('click', e => {
  const h = hitSlot(e); if (!h) return;
  if (h === 'you') { T.focusPerson(T.ROOT); return; }
  if (T.lightLine) T.lightLine(h, 'layout');
  else T.fitView(new Set(T.ids.filter(id => T.line[id] === h && !T.hiddenRel(id))));
});
cv.addEventListener('mousemove', e => {
  const h = hitSlot(e);
  cv.style.cursor = h ? 'pointer' : 'default';
  cv.title = h === 'you' ? 'Go to you' : h ? `Light the ${T.LINE_NAME[h]} line (click again to clear)` : 'Where you are in the tree, seen from above';
});
$('#planClose').addEventListener('click', () => setPref(false));
const bp = $('#btnPlan'); if (bp) bp.addEventListener('click', () => setPref(!wanted()));
addEventListener('resize', updateShown);
T.planPref = { get: () => planPref, set: on => { planPref = on; try { localStorage.setItem('trialPlan', on ? '1' : '0'); } catch (err) { /* ignore */ } updateShown(); } };
measure(); updateShown();
})();
