// "Meta decks": trending decks and how to play them, from data/meta-decks.json (format in
// META-DECKS.md), plus decks saved on this device from "Deck to PDF". Each deck shows its
// strategy and card list, lets you pick which version of every card to print, and makes the PDF.
// Uses helpers from app.js and deck.js.

const META_URL = 'data/meta-decks.json';
const MY_DECKS_KEY = 'lorcana-my-decks';
const INK_COLORS = { amber: '#f4b223', amethyst: '#8b4fbf', emerald: '#2fa65a', ruby: '#d1283c', sapphire: '#1f8ad6', steel: '#9aa6b2' };
const OUTLOOK = { favored: 'Favored', even: 'Even', unfavored: 'Unfavored' };

const meta = { updated: '', notes: '', shared: [], mine: [], current: null, rows: [] };

const str = (v) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const strList = (v) => (Array.isArray(v) ? v.map(str).filter(Boolean) : str(v) ? [str(v)] : []);

// Accepts the file loosely, so one odd field from the generator doesn't hide the whole page.
function cleanDeck(d) {
  if (!d || typeof d !== 'object') return null;
  const cards = (Array.isArray(d.cards) ? d.cards : str(d.cards).split(/\r?\n/))
    .map((c) => (c && typeof c === 'object' ? `${c.qty ?? c.count ?? 1} ${str(c.name)}` : str(c)))
    .filter(Boolean);
  if (!str(d.name) || !cards.length) return null;
  const s = d.strategy && typeof d.strategy === 'object' ? d.strategy : { gamePlan: str(d.strategy) };
  return {
    name: str(d.name),
    inks: strList(d.inks),
    format: str(d.format),
    archetype: str(d.archetype),
    tier: str(d.tier),
    metaShare: str(d.metaShare),
    trend: str(d.trend).toLowerCase(),
    source: str(d.source),
    author: str(d.author),
    summary: str(d.summary),
    strategy: {
      gamePlan: str(s.gamePlan),
      mulligan: str(s.mulligan),
      keyCards: strList(s.keyCards),
      tips: strList(s.tips),
      matchups: (Array.isArray(s.matchups) ? s.matchups : [])
        .filter((m) => m && str(m.vs))
        .map((m) => ({ vs: str(m.vs), outlook: str(m.outlook).toLowerCase(), note: str(m.note) })),
    },
    lines: cards,
  };
}

function loadMyDecks() {
  try { meta.mine = JSON.parse(localStorage.getItem(MY_DECKS_KEY) || '[]').map(cleanMine).filter(Boolean); } catch { meta.mine = []; }
}

// Decks saved before this page existed have { name, lines }.
function cleanMine(d) {
  return d && d.name && Array.isArray(d.lines) ? cleanDeck({ ...d, cards: d.lines }) : null;
}

function saveMyDecks() {
  const plain = meta.mine.map((d) => ({ name: d.name, lines: d.lines }));
  try { localStorage.setItem(MY_DECKS_KEY, JSON.stringify(plain)); } catch { toast('Could not save on this device'); }
}

function inkDots(inks) {
  return el('span', { className: 'inks' }, ...inks.map((ink) => {
    const dot = el('span', { className: 'ink', title: ink });
    dot.style.background = INK_COLORS[ink.toLowerCase()] || 'var(--muted)';
    return dot;
  }));
}

function safeHost(url) {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) ? u.hostname.replace(/^www\./, '') : '';
  } catch { return ''; }
}

// A Red/Purple (Amethyst/Ruby) matchup entry, but not the mirror.
function isRedPurpleMatchup(m) {
  const vs = m.vs.toLowerCase();
  if (/\bmirror\b/.test(vs)) return false;
  const redPurple = /red\s*\/\s*purple|purple\s*\/\s*red/.test(vs);
  const amethyst = /\b(amethyst|purple)\b/.test(vs);
  const ruby = /\b(ruby|red)\b/.test(vs);
  return redPurple || (amethyst && ruby);
}

// The deck's favored Red/Purple matchup, or null. Drives the small purple/red check badge on the card.
function redPurpleFavored(d) {
  return d.strategy.matchups.find((m) => m.outlook === 'favored' && isRedPurpleMatchup(m)) || null;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function redPurpleBadge(m) {
  const label = `Strong vs. Red/Purple (Amethyst/Ruby)${m.note ? ': ' + m.note : ''}`;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M3.6 8.4 6.6 11.3 12.4 5');
  svg.append(path);
  const badge = el('span', { className: 'rp-strong', title: label }, svg);
  badge.setAttribute('role', 'img');
  badge.setAttribute('aria-label', label);
  return badge;
}

function badges(d) {
  const out = [];
  if (d.tier) out.push(el('span', { className: 'badge-tier', textContent: /^\d+$/.test(d.tier) ? `Tier ${d.tier}` : d.tier }));
  if (d.archetype) out.push(el('span', { className: 'pill', textContent: d.archetype }));
  if (d.format) out.push(el('span', { className: 'pill', textContent: d.format }));
  if (d.metaShare) out.push(el('span', { className: 'pill', textContent: `${d.metaShare.replace(/%$/, '')}% of meta` }));
  const arrow = { up: '▲ Rising', down: '▼ Falling', steady: '● Steady' }[d.trend];
  if (arrow) out.push(el('span', { className: `pill trend-${d.trend}`, textContent: arrow }));
  const rp = redPurpleFavored(d);
  if (rp) out.push(redPurpleBadge(rp));
  return out;
}

function metaTile(d, mine) {
  const rows = parseDeck(d.lines.join('\n'));
  const total = rows.reduce((n, r) => n + (r.chosen ? r.qty : 0), 0);
  // Show the deck's key cards up front, or else its most-played ones.
  const keyed = d.strategy.keyCards.map((k) => rows.find((r) => r.chosen && r.key === deckKey(k))).filter(Boolean);
  const cover = [...new Set([...keyed, ...[...rows].filter((r) => r.chosen).sort((a, b) => b.qty - a.qty)])].slice(0, 4)
    .map((r) => el('img', { alt: title(r.chosen), loading: 'lazy', src: cardUrl(r.chosen.thumb) }));
  const tile = el('button', { className: 'top-deck', type: 'button' },
    el('div', { className: 'top-deck-cover' }, ...cover),
    el('div', { className: 'top-deck-meta' },
      el('div', { className: 'top-deck-name' }, inkDots(d.inks), el('span', { textContent: d.name })),
      el('div', { className: 'pills' }, ...badges(d)),
      el('div', { className: 'sub', textContent: d.summary || `${total} cards${d.inks.length ? ' · ' + d.inks.join(' / ') : ''}` })),
    el('span', { className: 'top-deck-open', textContent: mine ? 'Open deck ›' : 'Strategy & PDF ›' }));
  tile.onclick = () => showMetaDeck(d, mine);
  return tile;
}

function renderMetaList() {
  meta.current = null;
  $('metaTitle').textContent = 'Meta decks';
  $('metaBack').hidden = true;
  $('metaFoot').hidden = true;
  const parts = [];
  const intro = [];
  if (meta.updated) intro.push(`Updated ${meta.updated}.`);
  if (meta.notes) intro.push(meta.notes);
  if (intro.length) parts.push(el('p', { className: 'meta-intro', textContent: intro.join(' ') }));
  parts.push(meta.shared.length
    ? el('div', { className: 'top-deck-grid' }, ...meta.shared.map((d) => metaTile(d, false)))
    : el('div', { className: 'deck-empty', textContent: 'No meta decks yet. They come from data/meta-decks.json.' }));
  if (meta.mine.length) {
    parts.push(el('h3', { textContent: 'Saved on this device' }));
    parts.push(el('div', { className: 'top-deck-grid' }, ...meta.mine.map((d) => metaTile(d, true))));
  }
  $('metaBody').replaceChildren(...parts);
  $('metaBody').scrollTop = 0;
}

function section(heading, ...content) {
  return el('section', { className: 'meta-section' }, el('h3', { textContent: heading }), ...content);
}

function paragraphs(text) {
  return text.split(/\n\s*\n/).map((p) => el('p', { textContent: p.trim() }));
}

function strategyEl(d) {
  const s = d.strategy;
  const out = [];
  if (d.summary) out.push(el('p', { className: 'meta-summary', textContent: d.summary }));
  if (s.gamePlan) out.push(section('Game plan', ...paragraphs(s.gamePlan)));
  if (s.mulligan) out.push(section('Opening hand', ...paragraphs(s.mulligan)));
  if (s.keyCards.length) out.push(section('Key cards', el('ul', {}, ...s.keyCards.map((k) => el('li', { textContent: k })))));
  if (s.tips.length) out.push(section('Tips', el('ul', {}, ...s.tips.map((t) => el('li', { textContent: t })))));
  if (s.matchups.length) {
    out.push(section('Matchups', el('div', { className: 'matchups' }, ...s.matchups.map((m) => el('div', { className: 'matchup' },
      el('div', { className: 'matchup-head' },
        el('span', { textContent: m.vs }),
        OUTLOOK[m.outlook] ? el('span', { className: `outlook ${m.outlook}`, textContent: OUTLOOK[m.outlook] }) : ''),
      m.note ? el('div', { className: 'sub', textContent: m.note }) : '')))));
  }
  const host = safeHost(d.source);
  const credit = [d.author && `List by ${d.author}`].filter(Boolean);
  if (host || credit.length) {
    const p = el('p', { className: 'meta-credit' }, credit.join(''));
    if (host) p.append(credit.length ? ' · ' : '', el('a', { href: d.source, target: '_blank', rel: 'noopener', textContent: `View on ${host}` }));
    out.push(p);
  }
  if (!out.length) out.push(el('p', { className: 'sub', textContent: 'No strategy notes for this deck.' }));
  return out;
}

function renderMetaCards() {
  const { total, parts } = deckSummary(meta.rows);
  $('metaSummary').replaceChildren(...parts);
  $('metaCardList').replaceChildren(...meta.rows.map((row) => deckRowEl(row, renderMetaCards)));
  $('metaPdf').disabled = total === 0;
}

function showMetaDeck(d, mine) {
  meta.current = d;
  meta.rows = parseDeck(d.lines.join('\n'));
  $('metaTitle').replaceChildren(inkDots(d.inks), el('span', { textContent: d.name }));
  $('metaBack').hidden = false;
  $('metaFoot').hidden = false;
  const cardsCol = el('div', { className: 'meta-cards' },
    el('div', { className: 'meta-cards-head' },
      el('h3', { textContent: 'Deck list' }),
      Object.assign(el('button', { className: 'link-button', textContent: 'Highest rarity for all' }), {
        onclick: () => {
          for (const r of meta.rows) deck.picks.delete(r.key);
          meta.rows = parseDeck(d.lines.join('\n'));
          renderMetaCards();
        },
      })),
    el('p', { className: 'sub', textContent: 'Each card uses its highest-rarity version. Use the menu next to a card to print a different one.' }),
    el('div', { id: 'metaSummary', className: 'deck-summary' }),
    el('div', { id: 'metaCardList', className: 'deck-list' }));
  const info = el('div', { className: 'meta-strategy' }, el('div', { className: 'pills' }, ...badges(d)), ...strategyEl(d));
  if (mine) {
    const remove = el('button', { className: 'link-button', textContent: 'Remove from this device' });
    remove.onclick = () => {
      meta.mine = meta.mine.filter((x) => x !== d);
      saveMyDecks();
      renderMetaList();
    };
    info.append(remove);
  }
  $('metaBody').replaceChildren(el('div', { className: 'meta-detail' }, info, cardsCol));
  $('metaBody').scrollTop = 0;
  renderMetaCards();
}

function makeMetaPdf() {
  const name = meta.current ? safeName(meta.current.name.replace(/[\/]/g, '-')) : 'Deck';
  return makePdf(deckPdfCards(meta.rows), $('metaPdf'), pdfOptions(), name);
}

// Opens the deck in "Deck to PDF" so the list itself can be changed.
function editMetaDeck() {
  const d = meta.current;
  $('deckText').value = d.lines.join('\n');
  $('deckName').value = d.name;
  $('deckText').oninput();
  findDeckCards();
  openMetaDecks(false);
  openDeck(true);
}

function saveCurrentDeck() {
  const lines = $('deckText').value.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^(#|\/\/)/.test(l));
  if (!lines.length) return toast('Paste a deck list first');
  const name = $('deckName').value.trim() || `My deck ${meta.mine.length + 1}`;
  const existing = meta.mine.find((d) => d.name === name);
  if (existing) existing.lines = lines;
  else meta.mine.unshift(cleanDeck({ name, cards: lines }));
  saveMyDecks();
  toast(`Saved "${name}" to Meta decks`);
}

function openMetaDecks(open) {
  $('metaDecks').classList.toggle('open', open);
  if (open) renderMetaList();
}

async function initMetaDecks() {
  loadMyDecks();
  $('metaDecksButton').onclick = () => openMetaDecks(true);
  $('closeMetaDecks').onclick = () => openMetaDecks(false);
  $('metaBack').onclick = renderMetaList;
  $('metaPdf').onclick = makeMetaPdf;
  $('metaEdit').onclick = editMetaDeck;
  $('metaDecks').onclick = (e) => { if (e.target === $('metaDecks')) openMetaDecks(false); };
  $('deckSave').onclick = saveCurrentDeck;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') openMetaDecks(false); });
  try {
    const res = await fetch(META_URL, { cache: 'no-cache' });
    if (res.ok) {
      const data = await res.json();
      const list = Array.isArray(data) ? data : data.decks;
      meta.shared = (Array.isArray(list) ? list : []).map(cleanDeck).filter(Boolean);
      meta.updated = str(data.updated);
      meta.notes = str(data.notes);
    }
  } catch (err) {
    console.error('Could not read', META_URL, err);
  }
  if ($('metaDecks').classList.contains('open') && !meta.current) renderMetaList();
}
