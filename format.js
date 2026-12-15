/* Moore Family Tree — readable dates and places, one formatter each, used by everything in the viewer (names,
   cards, person pages, family chart, map, lifelines, Mayflower and Arrivals lists, fly-the-line captions, saved
   pictures and the list view). Kept separate from app.js so the list view can use it even when 3D is unavailable. */
(function () {
'use strict';
const arr = x => x == null ? [] : (Array.isArray(x) ? x : [x]);
// GEDCOM dates: "ABT 1698" -> "about 1698", "BET 1840 AND 1845" -> "1840–1845", "BET 7 MAR 1656 AND 4 MAY 1657" ->
// "between 7 Mar 1656 and 4 May 1657", "BEF" / "AFT" -> "before" / "after", "FROM 1962 TO 1978" -> "1962–1978",
// "FROM 1999" -> "from 1999", "TO 2006" -> "until 2006", "1 JUL 1880" -> "1 Jul 1880"; "Y" (it happened) -> ""
const MONTHS = { JAN: 'Jan', FEB: 'Feb', MAR: 'Mar', APR: 'Apr', MAY: 'May', JUN: 'Jun', JUL: 'Jul', AUG: 'Aug', SEP: 'Sep', OCT: 'Oct', NOV: 'Nov', DEC: 'Dec' };
const fmtOne = s => String(s).trim().replace(/\s+/g, ' ').replace(/\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b/gi, m => MONTHS[m.toUpperCase()]);
const isYearOnly = s => /^\d{3,4}(\/\d{1,2})?$/.test(String(s).trim());
const dash = (a, b) => (/\s/.test(a + b) ? `${a} – ${b}` : `${a}–${b}`);
function fmtDate(d) {
  const s = String(d == null ? '' : d).trim(); let m;
  if (!s || s === 'Y') return '';
  if ((m = s.match(/^INT\s.*?\((.*)\)\s*$/i)) || (m = s.match(/^\((.*)\)$/))) return m[1].trim(); // a date in words
  if ((m = s.match(/^BET\s+(.+?)\s+AND\s+(.+)$/i))) return isYearOnly(m[1]) && isYearOnly(m[2]) ? dash(m[1].trim(), m[2].trim()) : `between ${fmtOne(m[1])} and ${fmtOne(m[2])}`;
  if ((m = s.match(/^FROM\s+(.+?)\s+TO\s+(.+)$/i))) return dash(fmtOne(m[1]), fmtOne(m[2]));
  if ((m = s.match(/^FROM\s+(.+)$/i))) return 'from ' + fmtOne(m[1]);
  if ((m = s.match(/^TO\s+(.+)$/i))) return 'until ' + fmtOne(m[1]);
  if ((m = s.match(/^(ABT|EST|CAL|BEF|AFT)\.?\s+(.+)$/i))) return { ABT: 'about', EST: 'about', CAL: 'about', BEF: 'before', AFT: 'after' }[m[1].toUpperCase()] + ' ' + fmtOne(m[2]);
  return fmtOne(s);
}
// places: parts trimmed and joined with ", " (no empty or doubled commas); a trailing "USA" is dropped when a town
// and state come before it ("Racine, Wisconsin, USA" -> "Racine, Wisconsin")
const IS_USA = /^(USA|U\.\s?S\.\s?A\.?|US|United States( of America)?)$/i;
const placeParts = s => String(s || '').split(',').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
function fmtPlace(s) { const p = placeParts(s); if (p.length >= 3 && IS_USA.test(p[p.length - 1])) p.pop(); return p.join(', '); }
// the town of a place, for short labels: skips street addresses, buildings and the country ("917 Lake Ave, Racine, ..." -> "Racine")
const NOT_TOWN = /^\d|\b(street|avenue|ave\.?|road|rd\.?|lane|drive|boulevard|blvd\.?|court|hospital|cemetery|church|chapel|home|farm|building|apartments?|apt\.?|hotel|school|college|university|academy|plantation)\b/i;
function placeShort(s) { const p = placeParts(s); return p.find(x => !NOT_TOWN.test(x) && !IS_USA.test(x)) || p[0] || ''; }
// "1748–1801" under a name, with the qualifier of an approximate date kept short: "c. 1748", "bef. 1700", "aft. 1865";
// "1855–?" when no death year is recorded but they are known to be dead or were born over 110 years ago; "1991–" if living
const THIS_YEAR = new Date().getFullYear();
function yearQual(p, tags) {
  const ev = arr(p.events).find(e => tags.includes(e.tag) && e.date);
  const m = ev && String(ev.date).trim().match(/^(ABT|EST|CAL|BET|BEF|AFT)\b/i);
  return m ? { ABT: 'c. ', EST: 'c. ', CAL: 'c. ', BET: 'c. ', BEF: 'bef. ', AFT: 'aft. ' }[m[1].toUpperCase()] : '';
}
function deathMark(p) { return p.dead || (p.by && p.by < THIS_YEAR - 110) ? '?' : ''; }
function years(p) {
  if (!p || (!p.by && !p.dy)) return '';
  return `${p.by ? yearQual(p, ['BIRT', 'CHR', 'BAPM']) + p.by : '?'}–${p.dy ? yearQual(p, ['DEAT', 'BURI']) + p.dy : deathMark(p)}`;
}
// "b. 10 Apr 1924, Racine · d. 25 Oct 2011, Alexandria"
function lifeLine(p) {
  const evs = arr(p.events), b = evs.find(e => e.tag === 'BIRT') || evs.find(e => e.tag === 'CHR'), d = evs.find(e => e.tag === 'DEAT');
  const bs = b ? [fmtDate(b.date), placeShort(b.place)].filter(Boolean).join(', ') : '';
  const ds = d ? [fmtDate(d.date), placeShort(d.place)].filter(Boolean).join(', ') : '';
  return [bs ? 'b. ' + bs : '', ds ? 'd. ' + ds : ''].filter(Boolean).join(' · ') || 'dates unknown';
}
// Ages (the family story: a parent's age at a birth, ages at a marriage, "died aged 74"). A GEDCOM date as
// {y, m, d, approx}: approx for about / estimated / calculated / before / after / between / from-to and dates in
// words; a christening stands in for a missing birth, as approximate.
const MI = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
function parseDate(s) {
  let t = String(s == null ? '' : s).trim().toUpperCase(); if (!t || t === 'Y') return null;
  let approx = false;
  const q = t.match(/^(ABT|EST|CAL|BEF|AFT|BET|FROM|TO|INT)\.?\s+/); if (q) { approx = true; t = t.slice(q[0].length); }
  const m = t.match(/^(?:(\d{1,2})\s+)?(?:(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\s+)?(\d{3,4})(\/\d{1,2})?\b/);
  if (!m) return null;
  return { y: +m[3], m: m[2] ? MI[m[2]] : 0, d: m[1] && m[2] ? +m[1] : 0, approx: approx || !!m[4] };
}
function eventDate(p, tags, stand) {
  const evs = arr(p && p.events);
  for (const t of tags) { const e = evs.find(x => x.tag === t && x.date); if (e) { const d = parseDate(e.date); if (d) { if (stand && t !== tags[0]) d.approx = true; return d; } } }
  return null;
}
const birthOf = p => eventDate(p, ['BIRT', 'CHR', 'BAPM'], true);
const deathOf = p => eventDate(p, ['DEAT'], false);
// whole years from a to b (dates as from parseDate); null when either is unknown
function ageBetween(a, b) {
  if (!a || !b) return null;
  let n = b.y - a.y;
  if (a.m && b.m && (b.m < a.m || (b.m === a.m && a.d && b.d && b.d < a.d))) n--;
  return { n, approx: a.approx || b.approx };
}
const ageWords = a => a ? `${a.approx ? 'about ' : ''}${a.n}` : '';
window.TreeFormat = { fmtDate, fmtPlace, placeShort, years, lifeLine, deathMark, parseDate, birthOf, deathOf, ageBetween, ageWords };
})();
