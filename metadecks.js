// "Meta decks", the site's home tab: an overview of the current meta (trends, standings with play
// and win rates), then trending decks and how to play them, from data/meta-decks.json (format in
// META-DECKS.md), plus decks saved on this device from "Deck to PDF". Each deck shows its stats,
// strategy and card list, lets you pick which version of every card to print, and makes the PDF.
// The address bar says what is open: #cards is the card finder, #deck/<name> one deck, anything
// else the meta list, so the browser's Back button works. Uses helpers from app.js and deck.js.

const META_URL = 'data/meta-decks.json';
const MY_DECKS_KEY = 'lorcana-my-decks';
const INK_COLORS = { amber: '#f4b223', amethyst: '#8b4fbf', emerald: '#2fa65a', ruby: '#d1283c', sapphire: '#1f8ad6', steel: '#9aa6b2' };
const OUTLOOK = { favored: 'Favored', even: 'Even', unfavored: 'Unfavored' };

const meta = { updated: '', notes: '', overview: null, shared: [], mine: [], current: null, rows: [], loaded: false, sort: null };

const str = (v) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const strList = (v) => (Array.isArray(v) ? v.map((x) => (x && typeof x === 'object' ? str(x.text ?? x.title) : str(x))).filter(Boolean) : str(v) ? [str(v)] : []);

// A number from 54.3, "54.3" or "54.3%", or null.
function num(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const m = str(v).replace(/,/g, '').match(/^[+-]?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
}

// Per-deck numbers, e.g. from duels.ink. Rates are percents; changes are percentage points.
function cleanStats(s) {
  if (!s || typeof s !== 'object') return null;
  const out = {
    winRate: num(s.winRate),
    playRate: num(s.playRate),
    games: num(s.games),
    winRateOnPlay: num(s.winRateOnPlay),
    winRateOnDraw: num(s.winRateOnDraw),
    winRateChange: num(s.winRateChange),
    playRateChange: num(s.playRateChange),
    source: str(s.source),
  };
  return Object.entries(out).some(([k, v]) => k !== 'source' && v !== null) ? out : null;
}

// The whole-meta summary at the top of the page.
function cleanOverview(o) {
  if (!o || typeof o !== 'object') return null;
  const out = {
    title: str(o.title),
    source: str(o.source),
    sourceUrl: str(o.sourceUrl),
    format: str(o.format),
    period: str(o.period),
    games: num(o.games),
    summary: str(o.summary),
    trends: strList(o.trends),
    inkPairs: (Array.isArray(o.inkPairs) ? o.inkPairs : [])
      .map((p) => p && typeof p === 'object' && { inks: strList(p.inks), playRate: num(p.playRate), winRate: num(p.winRate), games: num(p.games) })
      .filter((p) => p && p.inks.length && (p.playRate !== null || p.winRate !== null)),
  };
  return out.summary || out.trends.length || out.inkPairs.length || out.games !== null ? out : null;
}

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
    set: str(d.set),
    stats: cleanStats(d.stats),
    // How well the online stats fit this exact deck: "exact", "close" (a similar archetype) or "pair" (all decks of these inks).
    statsMatch: d.duelsInk && typeof d.duelsInk === 'object'
      ? { match: str(d.duelsInk.match).toLowerCase(), archetype: str(d.duelsInk.archetype), note: str(d.duelsInk.note) }
      : null,
    strategy: {
      gamePlan: str(s.gamePlan),
      mulligan: str(s.mulligan),
      keyCards: strList(s.keyCards),
      tips: strList(s.tips),
      matchups: (Array.isArray(s.matchups) ? s.matchups : [])
        .filter((m) => m && str(m.vs))
        .map((m) => ({ vs: str(m.vs), outlook: str(m.outlook).toLowerCase(), note: str(m.note), winRate: num(m.winRate), games: num(m.games) })),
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

const pct = (v) => `${Number.isInteger(v) ? v : v.toFixed(1)}%`;
const signed = (v) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(Math.round(v * 10) / 10)}`;
const count = (v) => Math.round(v).toLocaleString();

// Stats that belong to a similar deck or the whole ink pair, not this exact list.
function looseMatch(d) {
  const m = d.statsMatch;
  return m && (m.match === 'close' || m.match === 'pair') ? m : null;
}

function looseText(d) {
  const m = looseMatch(d);
  if (!m) return '';
  const what = m.match === 'pair'
    ? `all ${m.archetype || d.inks.join('/')} decks`
    : `the closest archetype, ${m.archetype || 'a similar deck'}`;
  return `Online stats are for ${what}, not this exact list.${m.note ? ' ' + m.note : ''}`;
}

function badges(d) {
  const out = [];
  if (d.tier) out.push(el('span', { className: 'badge-tier', textContent: /^\d+$/.test(d.tier) ? `Tier ${d.tier}` : d.tier }));
  if (d.set) out.push(el('span', { className: 'pill pill-set', textContent: /^\d+$/.test(d.set) ? `Set ${d.set}` : d.set }));
  if (d.archetype) out.push(el('span', { className: 'pill', textContent: d.archetype }));
  if (d.format) out.push(el('span', { className: 'pill', textContent: d.format }));
  if (d.metaShare) out.push(el('span', { className: 'pill', textContent: `${d.metaShare.replace(/%$/, '')}% of meta` }));
  const st = d.stats;
  const loose = looseMatch(d);
  const approx = loose ? '≈ ' : '';
  const statPill = (text) => {
    const pill = el('span', { className: `pill pill-stat${loose ? ' loose' : ''}`, textContent: approx + text });
    if (loose) pill.title = looseText(d);
    return pill;
  };
  if (st && st.winRate !== null) out.push(statPill(`${pct(st.winRate)} win rate`));
  if (st && st.playRate !== null) out.push(statPill(`${pct(st.playRate)} play rate`));
  const arrow = { up: '▲ Rising', down: '▼ Falling', steady: '● Steady' }[d.trend];
  if (arrow) out.push(el('span', { className: `pill trend-${d.trend}`, textContent: arrow }));
  const rp = redPurpleFavored(d);
  if (rp) out.push(redPurpleBadge(rp));
  return out;
}

// Stable address for a deck, so #deck/<slug> can be bookmarked and Back works.
function slug(d, mine) {
  return (mine ? 'my-' : '') + d.name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function deckLink(d, mine) {
  return `#deck/${slug(d, mine)}`;
}

function metaTile(d, mine) {
  const rows = parseDeck(d.lines.join('\n'));
  const total = rows.reduce((n, r) => n + (r.chosen ? r.qty : 0), 0);
  // Show the deck's key cards up front, or else its most-played ones.
  const keyed = d.strategy.keyCards.map((k) => rows.find((r) => r.chosen && r.key === deckKey(k))).filter(Boolean);
  const cover = [...new Set([...keyed, ...[...rows].filter((r) => r.chosen).sort((a, b) => b.qty - a.qty)])].slice(0, 4)
    .map((r) => el('img', { alt: title(r.chosen), loading: 'lazy', src: cardUrl(r.chosen.thumb) }));
  const tile = el('a', { className: 'top-deck', href: deckLink(d, mine) },
    el('div', { className: 'top-deck-cover' }, ...cover),
    el('div', { className: 'top-deck-meta' },
      el('div', { className: 'top-deck-name' }, inkDots(d.inks), el('span', { textContent: d.name })),
      el('div', { className: 'pills' }, ...badges(d)),
      el('div', { className: 'sub', textContent: d.summary || `${total} cards${d.inks.length ? ' · ' + d.inks.join(' / ') : ''}` })),
    el('span', { className: 'top-deck-open', textContent: mine ? 'Open deck ›' : 'Strategy & PDF ›' }));
  return tile;
}

// ---- Charts: thin bars drawn with plain elements ----

// Play rate etc.: one hue, length against the largest value shown.
function shareBar(v, max, label) {
  const bar = el('span', { className: 'bar' }, el('i'));
  bar.firstChild.style.width = `${Math.max(2, (v / (max || 1)) * 100)}%`;
  bar.title = label;
  return bar;
}

// Win rate: grows right of the 50% line when above it, left when below (±15 points fills it).
function winBar(v, label) {
  const bar = el('span', { className: 'winbar' }, el('i'));
  const d = Math.max(-15, Math.min(15, v - 50));
  const w = (Math.abs(d) / 15) * 50;
  bar.firstChild.style.width = `${Math.max(1, w)}%`;
  bar.firstChild.style.left = d >= 0 ? '50%' : `${50 - w}%`;
  bar.classList.add(d >= 0 ? 'above' : 'below');
  bar.title = label;
  return bar;
}

function statCell(v, kind, max, label) {
  if (v === null) return el('td', { className: 'num na', textContent: '–' });
  return el('td', { className: 'num' },
    el('span', { className: 'cell-val', textContent: pct(v) }),
    kind === 'win' ? winBar(v, label) : shareBar(v, max, label));
}

function changeEl(v, unit) {
  if (v === null) return '';
  return el('span', { className: `chg ${v > 0 ? 'up' : v < 0 ? 'down' : ''}`, textContent: `${v > 0 ? '▲' : v < 0 ? '▼' : '●'} ${signed(v)}${unit}` });
}

// ---- Meta overview ----

function overviewEl() {
  const o = meta.overview;
  if (!o) return null;
  const bits = [o.format, o.period, o.games !== null && `${count(o.games)} games`].filter(Boolean);
  const host = safeHost(o.sourceUrl);
  const line = el('p', { className: 'sub overview-line', textContent: bits.join(' · ') });
  if (host || o.source) {
    line.append(bits.length ? ' · ' : '', 'Data from ');
    line.append(host ? el('a', { href: o.sourceUrl, target: '_blank', rel: 'noopener', textContent: o.source || host }) : o.source);
  }
  const parts = [el('h3', { textContent: o.title || 'The meta right now' }), line];
  if (o.summary) parts.push(...paragraphs(o.summary));
  if (o.trends.length) parts.push(el('ul', { className: 'trends' }, ...o.trends.map((t) => el('li', { textContent: t }))));
  return el('section', { className: 'meta-panel overview' }, ...parts);
}

const COLUMNS = [
  { key: 'rank', label: '#', get: (r) => r.rank },
  { key: 'name', label: 'Deck', get: (r) => r.d.name.toLowerCase() },
  { key: 'tier', label: 'Tier', get: (r) => num(r.d.tier) ?? 99 },
  { key: 'share', label: 'Meta share', get: (r) => num(r.d.metaShare) ?? -1, desc: true },
  { key: 'play', label: 'Play rate', get: (r) => r.d.stats?.playRate ?? -1, desc: true },
  { key: 'win', label: 'Win rate', get: (r) => r.d.stats?.winRate ?? -1, desc: true },
  { key: 'games', label: 'Games', get: (r) => r.d.stats?.games ?? -1, desc: true },
];

// Every deck in one sortable table, when the file has numbers to compare.
function standingsEl() {
  const rows = meta.shared.map((d, i) => ({ d, rank: i + 1 }));
  const has = {
    tier: rows.some((r) => r.d.tier),
    share: rows.some((r) => num(r.d.metaShare) !== null),
    play: rows.some((r) => r.d.stats?.playRate != null),
    win: rows.some((r) => r.d.stats?.winRate != null),
    games: rows.some((r) => r.d.stats?.games != null),
  };
  if (!has.share && !has.play && !has.win) return null;
  const cols = COLUMNS.filter((c) => has[c.key] !== false);
  const sort = meta.sort || { key: 'rank', desc: false };
  const col = cols.find((c) => c.key === sort.key) || cols[0];
  rows.sort((a, b) => {
    const x = col.get(a); const y = col.get(b);
    return (x < y ? -1 : x > y ? 1 : a.rank - b.rank) * (sort.desc ? -1 : 1);
  });
  const maxShare = Math.max(...rows.map((r) => num(r.d.metaShare) ?? 0));
  const maxPlay = Math.max(...rows.map((r) => r.d.stats?.playRate ?? 0));

  const headRow = el('tr', {}, ...cols.map((c) => {
    const active = c.key === col.key;
    const btn = el('button', { type: 'button', className: 'sort', textContent: c.label + (active ? (sort.desc ? ' ▼' : ' ▲') : '') });
    btn.onclick = () => {
      meta.sort = { key: c.key, desc: active ? !sort.desc : !!c.desc };
      const old = document.querySelector('.standings');
      if (old) old.replaceWith(standingsEl());
    };
    const th = el('th', { scope: 'col', className: ['rank', 'name'].includes(c.key) ? c.key : `num col-${c.key}` }, btn);
    if (active) th.setAttribute('aria-sort', sort.desc ? 'descending' : 'ascending');
    return th;
  }));

  const body = rows.map(({ d, rank }) => {
    const st = d.stats || {};
    const cells = {
      rank: el('td', { className: 'rank', textContent: rank }),
      name: el('td', { className: 'name' }, el('a', { href: deckLink(d, false) }, inkDots(d.inks), el('span', { textContent: d.name })),
        looseMatch(d) && (has.play || has.win) ? el('span', { className: 'approx', textContent: '≈', title: looseText(d) }) : ''),
      tier: el('td', { className: 'num col-tier', textContent: d.tier || '–' }),
      share: statCell(num(d.metaShare), 'share', maxShare, `${d.name}: ${d.metaShare}% of the tournament meta`),
      play: (() => {
        const td = statCell(st.playRate ?? null, 'share', maxPlay, `${d.name}: played in ${st.playRate}% of games`);
        if (st.playRateChange != null) td.append(changeEl(st.playRateChange, ''));
        return td;
      })(),
      win: (() => {
        const td = statCell(st.winRate ?? null, 'win', 0, `${d.name}: wins ${st.winRate}% of games`);
        if (st.winRateChange != null) td.append(changeEl(st.winRateChange, ''));
        return td;
      })(),
      games: el('td', { className: 'num col-games', textContent: st.games != null ? count(st.games) : '–' }),
    };
    return el('tr', {}, ...cols.map((c) => cells[c.key]));
  });

  const notes = [];
  if (has.share) notes.push('Meta share is the deck\'s part of recent tournament fields.');
  if (has.play || has.win) notes.push(`Play and win rates come from ${meta.overview?.source || 'online games'}; the bar marks 50%, and ▲▼ show the change in points since the last update.`);
  if ((has.play || has.win) && rows.some((r) => looseMatch(r.d))) notes.push('≈ means the online numbers are for a similar deck or the whole ink pair, not that exact list.');
  return el('section', { className: 'meta-panel standings' },
    el('h3', { textContent: 'Deck standings' }),
    el('div', { className: 'table-wrap' }, el('table', {}, el('thead', {}, headRow), el('tbody', {}, ...body))),
    el('p', { className: 'sub table-note', textContent: notes.join(' ') }));
}

function inkPairsEl() {
  const pairs = meta.overview?.inkPairs || [];
  if (!pairs.length) return null;
  const maxPlay = Math.max(...pairs.map((p) => p.playRate ?? 0));
  const hasGames = pairs.some((p) => p.games !== null);
  return el('section', { className: 'meta-panel ink-pairs' },
    el('h3', { textContent: 'Ink pairs' }),
    el('div', { className: 'table-wrap' }, el('table', {},
      el('thead', {}, el('tr', {},
        el('th', { scope: 'col', className: 'name', textContent: 'Inks' }),
        el('th', { scope: 'col', className: 'num', textContent: 'Play rate' }),
        el('th', { scope: 'col', className: 'num', textContent: 'Win rate' }),
        hasGames ? el('th', { scope: 'col', className: 'num col-games', textContent: 'Games' }) : '')),
      el('tbody', {}, ...pairs.map((p) => {
        const name = p.inks.join(' / ');
        return el('tr', {},
          el('td', { className: 'name' }, el('span', { className: 'pair' }, inkDots(p.inks), el('span', { textContent: name }))),
          statCell(p.playRate, 'share', maxPlay, `${name}: played in ${p.playRate}% of games`),
          statCell(p.winRate, 'win', 0, `${name}: wins ${p.winRate}% of games`),
          hasGames ? el('td', { className: 'num col-games', textContent: p.games !== null ? count(p.games) : '–' }) : '');
      })))));
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// "2026-12-24" -> "Dec 24, 2026". Reads the date parts directly, so no time zone can shift the day.
// Anything that isn't a real YYYY-MM-DD date comes back unchanged.
function friendlyDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return value;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(year, month - 1, day));
  if (month < 1 || month > 12 || d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return value;
  return `${MONTHS_SHORT[month - 1]} ${day}, ${year}`;
}

function calendarIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M5 1.5v2M11 1.5v2M2.5 6h11M3.5 3h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z');
  svg.append(path);
  return svg;
}

// Small pill under the "Meta decks" heading: "Updated Dec 24, 2026".
function updatedStamp(value) {
  const stamp = el('time', { className: 'meta-updated-stamp' }, calendarIcon(), el('span', { textContent: `Updated ${friendlyDate(value)}` }));
  if (/^\d{4}-\d{2}-\d{2}$/.test(value) && friendlyDate(value) !== value) stamp.dateTime = value;
  return el('div', { className: 'meta-updated' }, stamp);
}

function renderMetaList() {
  meta.current = null;
  $('metaTitle').textContent = 'Meta decks';
  $('metaBack').hidden = true;
  $('metaFoot').hidden = true;
  const parts = [];
  if (meta.updated) parts.push(updatedStamp(meta.updated));
  if (meta.notes) parts.push(el('p', { className: 'meta-intro', textContent: meta.notes }));
  const panels = [overviewEl(), inkPairsEl(), standingsEl()].filter(Boolean);
  if (panels.length) parts.push(el('div', { className: 'meta-panels' }, ...panels));
  if (meta.shared.length) {
    parts.push(el('h3', { textContent: 'Decks' }));
    parts.push(el('div', { className: 'top-deck-grid' }, ...meta.shared.map((d) => metaTile(d, false))));
  } else {
    parts.push(el('div', { className: 'deck-empty', textContent: meta.loaded ? 'No meta decks yet. They come from data/meta-decks.json.' : 'Loading meta decks…' }));
  }
  if (meta.mine.length) {
    parts.push(el('h3', { textContent: 'Saved on this device' }));
    parts.push(el('div', { className: 'top-deck-grid' }, ...meta.mine.map((d) => metaTile(d, true))));
  }
  $('metaBody').replaceChildren(...parts);
}

function section(heading, ...content) {
  return el('section', { className: 'meta-section' }, el('h3', { textContent: heading }), ...content);
}

function paragraphs(text) {
  return text.split(/\n\s*\n/).map((p) => el('p', { textContent: p.trim() }));
}

function statTile(label, value, extra) {
  return el('div', { className: 'stat-tile' },
    el('span', { className: 'stat-label', textContent: label }),
    el('span', { className: 'stat-value', textContent: value }),
    extra || '');
}

function statTilesEl(d) {
  const st = d.stats;
  if (!st) return null;
  const tiles = [];
  if (st.winRate !== null) tiles.push(statTile('Win rate', pct(st.winRate), changeEl(st.winRateChange, ' pts')));
  if (st.playRate !== null) tiles.push(statTile('Play rate', pct(st.playRate), changeEl(st.playRateChange, ' pts')));
  if (st.winRateOnPlay !== null) tiles.push(statTile('Going first', pct(st.winRateOnPlay)));
  if (st.winRateOnDraw !== null) tiles.push(statTile('Going second', pct(st.winRateOnDraw)));
  if (st.games !== null) tiles.push(statTile('Games', count(st.games)));
  if (!tiles.length) return null;
  const src = st.source || meta.overview?.source;
  const loose = looseMatch(d);
  if (loose) tiles.forEach((t) => t.classList.add('loose'));
  return el('div', { className: 'stat-block' },
    loose ? el('p', { className: 'stat-loose', textContent: `≈ ${looseText(d)}` }) : '',
    el('div', { className: 'stat-tiles' }, ...tiles),
    src ? el('p', { className: 'sub stat-source', textContent: `From ${src}${meta.overview?.period ? ', ' + meta.overview.period : ''}.` }) : '');
}

function strategyEl(d) {
  const s = d.strategy;
  const out = [];
  const tiles = statTilesEl(d);
  if (tiles) out.push(tiles);
  if (d.summary) out.push(el('p', { className: 'meta-summary', textContent: d.summary }));
  if (s.gamePlan) out.push(section('Game plan', ...paragraphs(s.gamePlan)));
  if (s.mulligan) out.push(section('Opening hand', ...paragraphs(s.mulligan)));
  if (s.keyCards.length) out.push(section('Key cards', el('ul', {}, ...s.keyCards.map((k) => el('li', { textContent: k })))));
  if (s.tips.length) out.push(section('Tips', el('ul', {}, ...s.tips.map((t) => el('li', { textContent: t })))));
  if (s.matchups.length) {
    out.push(section('Matchups', el('div', { className: 'matchups' }, ...s.matchups.map((m) => {
      const right = el('span', { className: 'matchup-right' });
      if (m.winRate !== null) {
        right.append(el('span', { className: 'cell-val', textContent: pct(m.winRate) }),
          winBar(m.winRate, `Wins ${m.winRate}% vs. ${m.vs}${m.games !== null ? ` over ${count(m.games)} games` : ''}`));
      }
      if (OUTLOOK[m.outlook]) right.append(el('span', { className: `outlook ${m.outlook}`, textContent: OUTLOOK[m.outlook] }));
      return el('div', { className: 'matchup' },
        el('div', { className: 'matchup-head' }, el('span', { textContent: m.vs }), right),
        m.note ? el('div', { className: 'sub', textContent: m.note }) : '',
        m.games !== null ? el('div', { className: 'sub', textContent: `${count(m.games)} games` }) : '');
    }))));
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
      location.hash = '#meta';
    };
    info.append(remove);
  }
  $('metaBody').replaceChildren(el('div', { className: 'meta-detail' }, info, cardsCol));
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
  if (!$('metaView').hidden && !meta.current) renderMetaList();
  toast(`Saved "${name}" to Meta decks`);
}

// ---- Tabs ----

function showTab(name) {
  const cards = name === 'cards';
  $('metaView').hidden = cards;
  $('cardsView').hidden = !cards;
  $('tabMeta').setAttribute('aria-selected', String(!cards));
  $('tabCards').setAttribute('aria-selected', String(cards));
}

// Reads the address bar and shows that tab or deck.
function route() {
  const hash = decodeURIComponent(location.hash.slice(1));
  if (hash === 'cards') {
    showTab('cards');
    return;
  }
  showTab('meta');
  const m = hash.match(/^deck\/(.+)$/);
  const found = m && (meta.shared.find((d) => slug(d, false) === m[1]) || meta.mine.find((d) => slug(d, true) === m[1]));
  if (found) showMetaDeck(found, meta.mine.includes(found));
  else renderMetaList();
}

// Coming back to the list puts you where you were in it; anything else starts at the top.
function routeAndScroll() {
  const wasList = !$('metaView').hidden && !meta.current;
  if (wasList) meta.listScroll = window.scrollY;
  route();
  const isList = !$('metaView').hidden && !meta.current;
  window.scrollTo(0, isList && !wasList ? meta.listScroll || 0 : 0);
}

// Switches right away (not on the next hashchange), so a search typed straight after still lands.
function go(hash) {
  if (location.hash !== hash) history.pushState(null, '', hash);
  routeAndScroll();
}

async function initMetaDecks() {
  loadMyDecks();
  $('tabMeta').onclick = () => go('#meta');
  $('tabCards').onclick = () => go('#cards');
  // Typing a search on the Meta tab jumps to the card finder.
  $('search').addEventListener('input', () => { if ($('cardsView').hidden && $('search').value.trim()) go('#cards'); });
  $('metaBack').onclick = () => go('#meta');
  $('metaPdf').onclick = makeMetaPdf;
  $('metaEdit').onclick = editMetaDeck;
  $('deckSave').onclick = saveCurrentDeck;
  window.addEventListener('hashchange', routeAndScroll);
  route();
  try {
    const res = await fetch(META_URL, { cache: 'no-cache' });
    if (res.ok) {
      const data = await res.json();
      const list = Array.isArray(data) ? data : data.decks;
      meta.shared = (Array.isArray(list) ? list : []).map(cleanDeck).filter(Boolean);
      meta.updated = str(data.updated);
      meta.notes = str(data.notes);
      meta.overview = cleanOverview(data.overview);
    }
  } catch (err) {
    console.error('Could not read', META_URL, err);
  }
  meta.loaded = true;
  route();
}
