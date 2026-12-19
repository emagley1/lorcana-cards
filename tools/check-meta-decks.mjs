// Checks data/meta-decks.json (or the file given) before it goes live.
//   node tools/check-meta-decks.mjs [file]
// Exits 1 on problems that would break the page; card names the site can't find are only warnings,
// since those lines are just left out of the PDF.
import { readFileSync } from 'node:fs';

const file = process.argv[2] || 'data/meta-decks.json';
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

for (const [i, d] of (data.decks || []).entries()) {
  const at = `deck ${i + 1}${d && d.name ? ` (${d.name})` : ''}`;
  if (!d || typeof d !== 'object') { errors.push(`${at}: must be an object.`); continue; }
  if (!d.name || typeof d.name !== 'string') errors.push(`${at}: "name" is required.`);
  if (!Array.isArray(d.cards) || !d.cards.length) { errors.push(`${at}: "cards" must be a non-empty list.`); continue; }
  for (const ink of d.inks || []) if (!INKS.includes(ink)) warnings.push(`${at}: unknown ink "${ink}".`);
  if (d.strategy !== undefined && typeof d.strategy !== 'object' && typeof d.strategy !== 'string') errors.push(`${at}: "strategy" must be an object.`);
  if (d.source && !/^https?:\/\//.test(d.source)) warnings.push(`${at}: "source" should be a full https:// link.`);
  let total = 0;
  for (const line of d.cards) {
    const m = typeof line === 'string' && line.trim().match(/^(\d+)\s*x?\s+(.+)$/i);
    if (!m) { errors.push(`${at}: card line "${line}" should look like "4 Mickey Mouse - Best in Town".`); continue; }
    total += Number(m[1]);
    if (!known.has(key(m[2]))) warnings.push(`${at}: no card named "${m[2]}" in data/cards.json.`);
  }
  if (total !== 60) warnings.push(`${at}: has ${total} cards, not 60.`);
}

for (const w of warnings) console.log(`! ${w}`);
for (const e of errors) console.error(`✗ ${e}`);
console.log(errors.length ? `✗ ${file}: ${errors.length} problem(s)` : `✓ ${file}: ${(data.decks || []).length} decks look fine`);
process.exit(errors.length ? 1 : 0);
