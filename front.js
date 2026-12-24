/* Moore Family Tree: the front door (23 Dec 2026, trial)
   1. a welcome on the first visit: what this is, whose view it is, and "Find my name"; it stays until answered
   2. the "More" menu, the title as the way home, and M for Places
   3. the browser's Back button closes a list, the timeline, the map, the chart or the help, one step each
   Loaded after records.js and before extras.js, so its keys come first. No names here: they are read from the tree. */
(function () {
'use strict';
const T = window.__tree, RC = window.__records; if (!T || !RC) return;
const P = T.P, esc = T.esc, $ = s => document.querySelector(s), body = document.body;
const keep = (k, v) => { try { localStorage.setItem(k, v); } catch (err) { /* private window */ } }, kept = k => { try { return localStorage.getItem(k); } catch (err) { return null; } };
const phone = () => innerWidth <= 820 || innerHeight <= 500;
const first = id => T.shortName(P[id].name).split(' ')[0];

/* ---------- 1. the welcome ---------- */
const card = document.createElement('section'); card.id = 'welcome'; card.hidden = true; card.setAttribute('role', 'dialog'); card.setAttribute('aria-labelledby', 'wlTitle'); body.append(card);
const sIn = $('#search'), HINT = phone() ? 'Search' : sIn.placeholder;
function welcome(why) {
  const h = T.HOME_ROOT, me = first(h), again = why === 'who';
  card.innerHTML = again
    ? `<h2 id="wlTitle" tabindex="-1">Who are you?</h2><p>The tree is drawn round ${esc(P[h].name)}, so “your grandmother” means ${esc(me)}’s. Find your own name and it will be drawn round you instead.</p>`
      + `<div class="wl-go"><button class="main" data-w="find">Find my name</button><button data-w="home">I’m ${esc(me)}</button><button data-w="look">Leave it as it is</button></div>`
    : `<h2 id="wlTitle" tabindex="-1">Welcome to the family tree</h2><p>${T.ids.length.toLocaleString('en-US')} relatives, each ring a generation further back. ${phone() ? 'Tap' : 'Click'} any name to read about them.</p>`
      + `<p>It is drawn round ${esc(P[h].name)}. Find your own name and it will be drawn round you.</p>`
      + `<div class="wl-go"><button class="main" data-w="find">Find my name</button><button data-w="look">Just look around</button></div>`;
  card.hidden = false; card.querySelector('h2').focus({ preventScroll: true });
}
function shut() { card.hidden = true; keep('treeWelcomed', '1'); }
function finding(on) { body.classList.toggle('findme', on); sIn.placeholder = on ? 'Type your name…' : HINT; if (!on) T.findMe = null; }
card.addEventListener('click', e => {
  const b = e.target.closest('[data-w]'); if (!b) return; shut();
  if (b.dataset.w === 'home') { keep('treeMe', T.HOME_ROOT); T.updateBanner(); T.setOffset(); }
  if (b.dataset.w !== 'find') return;
  finding(true); sIn.value = ''; sIn.focus();
  T.findMe = id => { finding(false); sIn.value = ''; if (T.centreOn(id)) { keep('treeMe', id); if (id !== T.HOME_ROOT) T.toast(`The tree is now drawn round <b>${esc(P[id].name)}</b>.`, 6000); T.updateBanner(); T.setOffset(); } };
});
sIn.addEventListener('blur', () => setTimeout(() => { if (body.classList.contains('findme') && document.activeElement !== sIn && !sIn.value.trim()) finding(false); }, 250));
T.on('who', () => welcome('who'));
const q = new URLSearchParams(location.search);
if (!kept('treeWelcomed') && !['p', 'root', 'rec', 'story', 'view', 'records'].some(k => q.get(k))) setTimeout(() => { if (!RC.state && !T.focusId) welcome(); }, 700);

/* ---------- 2. the menu, the title and the keys ---------- */
const more = $('#moreBox'), mb = $('#btnMore');
function setMore(on) { more.classList.toggle('open', on); mb.setAttribute('aria-expanded', on); }
mb.onclick = () => { setMore(!more.classList.contains('open')); if (more.classList.contains('open')) more.querySelector('button').focus({ preventScroll: true }); };
document.addEventListener('click', e => { if (!e.target.closest('#btnMore')) setMore(false); });
more.addEventListener('focusout', e => { if (e.relatedTarget && !more.contains(e.relatedTarget) && e.relatedTarget !== mb) setMore(false); });
const lit = () => mb.classList.toggle('on', [...more.querySelectorAll('button')].some(b => b.classList.contains('on')));
new MutationObserver(lit).observe(more, { subtree: true, attributes: true, attributeFilter: ['class'] });
$('#btnPlaces').onclick = () => RC.go({ view: 'towns' });
$('.brand').onclick = () => { if (T.focusId || T.focusSet) T.clearFocus(); WAYS.forEach(w => { if (isOpen(w)) shutWay(w); }); T.setView('whole'); };

/* ---------- 3. Back closes what was opened ---------- */
const WAYS = [ // name, what shows it is open, the button that opens and closes it
  ['help', () => !$('#help').hidden, '#btnHelp'], ['chart', () => !$('#chart').hidden, null, '#chartClose'], ['map', () => !$('#map').hidden, '#btnMap'],
  ['timeline', () => !$('#timeline').hidden, '#btnTimeline'], ['list', () => !$('#listview').hidden, '#btnList'], ['legend', () => !$('#legend').hidden, '#btnLegend'], ['arrivals', () => !$('#arrlist').hidden, '#btnArrivals'],
  ['notable', () => $('#btnNotable').classList.contains('on'), '#btnNotable'], ['mayflower', () => $('#btnMayflower').classList.contains('on'), '#btnMayflower']];
const isOpen = w => w[1](), shutWay = w => { const b = $(w[2] || w[3]); if (b) b.click(); };
const openNow = () => new Set(WAYS.filter(isOpen).map(w => w[0]));
let was = openNow(), busy = false, leaving = false;
function look() { // after a click or a key: has something been opened or closed?
  if (busy || body.classList.contains('nogl')) return; const now = openNow(), opened = [...now].filter(x => !was.has(x)), closed = [...was].filter(x => !now.has(x)); was = now;
  if (RC.state || (!opened.length && !closed.length)) return;
  const st = history.state || {}, name = opened[0];
  try {
    if (name) history[st.ui && closed.includes(st.ui) ? 'replaceState' : 'pushState'](Object.assign({}, st, { ui: name }), '', location.href);
    else if (st.ui && closed.includes(st.ui)) { leaving = true; history.back(); }
  } catch (err) { /* some browsers limit how often this may be called */ }
}
const soon = () => setTimeout(look, 0);
document.addEventListener('click', soon); document.addEventListener('keydown', soon);
window.__front = {
  welcome, back(e) { // true when the Back button was dealt with here
    const s = e.state || {}, want = s.ui || null, same = (s.p || null) === T.focusId; if (leaving) { leaving = false; was = openNow(); return same; }
    busy = true; let did = false;
    WAYS.forEach(w => { const o = isOpen(w); if (o && w[0] !== want && was.has(w[0])) { shutWay(w); did = true; } });
    const w = WAYS.find(x => x[0] === want); if (w && !isOpen(w) && w[2] && !s.p) { if (T.focusId) T.clearFocus(); shutWay(w); did = true; }
    setTimeout(() => { busy = false; was = openNow(); }, 0);
    return did && same || (!!want && (want === 'notable' || want === 'mayflower'));
  },
  pause() { // a page over the tree: nothing goes on moving behind it
    const y = $('#yearPlay'), f = $('#flycap'); if (y && y.getAttribute('aria-pressed') === 'true') y.click(); if (f && !f.hidden) { const b = f.querySelector('[data-fly="stop"]'); if (b) b.click(); }
  },
};
addEventListener('keydown', e => {
  const field = e.target.closest && e.target.closest('input:not([type=range]), textarea, select');
  if (e.key === 'Escape' && !card.hidden) { e.preventDefault(); e.stopImmediatePropagation(); shut(); return; }
  if (e.key === 'Escape' && body.classList.contains('findme')) finding(false);
  if (e.key === 'Escape' && more.classList.contains('open')) { e.preventDefault(); e.stopImmediatePropagation(); setMore(false); mb.focus(); return; }
  if (field || e.ctrlKey || e.metaKey || e.altKey || RC.state || !$('#help').hidden) return;
  if (e.key === 'm' || e.key === 'M') { e.preventDefault(); e.stopImmediatePropagation(); RC.go({ view: 'towns' }); }
}, true);
// on a phone the portrait stands beside the name, not under a screen of buttons
T.on('panel', () => { if (!phone()) return; const ph = $('#panelBody .photo'), at = $('#panelBody .era'); if (ph && at) { ph.classList.add('beside'); at.before(ph); } });
if (phone()) sIn.placeholder = 'Search';
// from the search box: the same words in Places, Records or Stories
T.on('seek', (where, words) => {
  if (where === 'records') { RC.seek(words); return; } RC.go({ view: where });
  const b = window.__shelf.els[where].querySelector('.sh-q'); if (b) { b.value = words; b.oninput(); }
});
})();
