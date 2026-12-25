// Checks data/coconut-decks.json (or the file given) before it goes live.
//   node tools/check-coconut-decks.mjs [file]
// Exits 1 on problems that would break the page. Everything else is a warning: card names the site
// can't find (those lines are left out of the PDF) and lists that break the Coconut deck-building rules
// (at least 60 cards, up to 3 inks with one matching the Coconut card, 1 copy of each card except up to
// 4 of the Coconut card's own character and any card listed in "extraCopies").
import { readFileSync } from 'node:fs';

const file = process.argv[2] || 'data/coconut-decks.json';
const INKS = ['Amber', 'Amethyst', 'Emerald', 'Ruby', 'Sapphire', 'Steel'];
const errors = [];
const warnings = [];

// Same matching as deck.js: lower case, accents and punctuation removed.
const key = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
const catalog = JSON.parse(readFileSync(new URL('../data/cards.json', import.meta.url)));
const known = new Set(catalog.cards.map((c) => key((c.fields.Name || '') + (c.fields.Subname || ''))));

let data;
try {
  data = JSON.parse(readFileSync(file, 'utf8'));
} catch (err) {
  console.error(`✗ ${file} is not valid JSON: ${err.message}`);
  process.exit(1);
}

if (!data || !Array.isArray(data.decks)) errors.push('Top level must be an object with a "decks" array.');
if (data.updated && !/^\d{4}-\d{2}-\d{2}$/.test(data.updated)) warnings.push('"updated" should look like 2026-12-19.');

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
function checkNumbers(obj, fields, at) {
  if (obj === undefined || obj === null) return;
  if (typeof obj !== 'object') { warnings.push(`${at}: should be an object.`); return; }
  for (const f of fields) {
    const v = obj[f];
    if (v === undefined || v === null) continue;
    if (!isNum(v)) warnings.push(`${at}: "${f}" should be a plain number, not ${JSON.stringify(v)}.`);
    else if (/Rate$/.test(f) && (v < 0 || v > 100)) warnings.push(`${at}: "${f}" is ${v}; rates are percents from 0 to 100.`);
  }
}
const inkOk = (ink, at) => { if (ink && !INKS.includes(ink)) warnings.push(`${at}: unknown ink "${ink}".`); };

for (const [j, l] of (Array.isArray(data.leaders) ? data.leaders : []).entries()) {
  const at = `leaders ${j + 1}`;
  if (!l || typeof l !== 'object' || !l.name) { warnings.push(`${at}: needs a "name".`); continue; }
  inkOk(l.ink, at);
  checkNumbers(l, ['decks', 'playRate', 'winRate', 'games'], at);
}

for (const [i, d] of (data.decks || []).entries()) {
  const at = `deck ${i + 1}${d && d.name ? ` (${d.name})` : ''}`;
  if (!d || typeof d !== 'object') { errors.push(`${at}: must be an object.`); continue; }
  if (!d.name || typeof d.name !== 'string') errors.push(`${at}: "name" is required.`);
  if (!Array.isArray(d.cards) || !d.cards.length) { errors.push(`${at}: "cards" must be a non-empty list.`); continue; }
  const c = typeof d.coconut === 'string' ? { name: d.coconut } : d.coconut;
  if (!c || !c.name) warnings.push(`${at}: no "coconut" card named.`);
  if (c && c.ink) inkOk(c.ink, `${at} coconut`);
  for (const ink of d.inks || []) inkOk(ink, at);
  if ((d.inks || []).length > 3) warnings.push(`${at}: uses ${d.inks.length} inks; Coconut allows 3.`);
  if (c && c.ink && (d.inks || []).length && !d.inks.includes(c.ink)) warnings.push(`${at}: none of its inks match the Coconut card's ink (${c.ink}).`);
  checkNumbers(d.stats, ['winRate', 'playRate', 'games'], `${at} stats`);
  if (d.source && !/^https?:\/\//.test(d.source)) warnings.push(`${at}: "source" should be a full https:// link.`);
  const allowed = new Set([c && c.name, ...((c && c.extraCopies) || [])].filter(Boolean).map(key));
  let total = 0;
  for (const line of d.cards) {
    const m = typeof line === 'string' && line.trim().match(/^(\d+)\s*x?\s+(.+)$/i);
    if (!m) { errors.push(`${at}: card line "${line}" should look like "1 Mickey Mouse - Best in Town".`); continue; }
    const qty = Number(m[1]);
    total += qty;
    if (!known.has(key(m[2]))) warnings.push(`${at}: no card named "${m[2]}" in data/cards.json.`);
    if (allowed.has(key(m[2]))) { if (qty > 4) warnings.push(`${at}: ${qty} copies of "${m[2]}"; the limit is 4.`); }
    else if (qty > 1) warnings.push(`${at}: ${qty} copies of "${m[2]}"; Coconut allows 1.`);
  }
  if (total < 60) warnings.push(`${at}: has ${total} cards; Coconut needs at least 60.`);
}

for (const w of warnings) console.log(`! ${w}`);
for (const e of errors) console.error(`✗ ${e}`);
console.log(errors.length ? `✗ ${file}: ${errors.length} problem(s)` : `✓ ${file}: ${(data.decks || []).length} decks look fine`);
process.exit(errors.length ? 1 : 0);
