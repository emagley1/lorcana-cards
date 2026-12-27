// "Meta decks", the site's home tab: meta stats (a duels.ink source caption, Ink pairs, and Meta Deck
// Standings with weekly risers and fallers), then trending decks and how to play them, from data/meta-decks.json (format in
// META-DECKS.md), plus decks saved on this device from "Deck to PDF". Each deck shows its stats,
// strategy and card list, lets you pick which version of every card to print, and makes the PDF.
// The address bar says what is open: #cards is the card finder, #coconut the Coconut decks tab
// (coconut.js), #deck/<name> one deck, anything else the meta list, so the browser's Back button works. Uses helpers from app.js and deck.js.

const META_URL = 'data/meta-decks.json';
const MY_DECKS_KEY = 'lorcana-my-decks';
const INK_COLORS = { amber: '#f4b223', amethyst: '#8b4fbf', emerald: '#2fa65a', ruby: '#d1283c', sapphire: '#1f8ad6', steel: '#9aa6b2' };
const OUTLOOK = { favored: 'Favored', even: 'Even', unfavored: 'Unfavored' };

const meta = { updated: '', notes: '', overview: null, duelsInk: null, shared: [], community: [], mine: [], current: null, rows: [], loaded: false, sort: null };

// ---- Keep outside site names off the page ----
// The deck data comes from research notes that name the sites it was gathered from (duels.ink, Dreamborn,
// Inkdecks and so on). Eric wants no site names in the text (only the "View on <site>" deck links), so every string loaded from the data
// files goes through scrubSites(): URLs go, "on duels.ink"-style phrases go, sentences that only exist to
// quote a site ranking ("Dreamborn Popular #2") or that have a site as their subject go, and any remaining
// bare site name is dropped.
const SITE = String.raw`(?:duels\.ink|dreamborn(?:\.ink)?|databorn(?:\.ink)?|inkdecks(?:\.com)?|lorcana-?hunter(?:\.com)?|mushu ?report|tcgplayer(?:\.com)?|tcg ?contender(?:\.com)?|lorcana\.gg|inkborn(?:\.ink)?)`;
const SITE_RE = new RegExp(`\\b${SITE}`, 'i');
// Eric also wants no Red/Purple (Amethyst/Ruby) comparisons on the page: sentences like "The deck's own record
// against Amethyst/Ruby decks is 59.1%" are dropped, and so are Red/Purple entries in a deck's matchups.
const RP = String.raw`(?:amethyst\s*/\s*ruby|ruby\s*/\s*amethyst|red\s*/\s*purple|purple\s*/\s*red)`;
const RP_RE = new RegExp(RP, 'i');
const RP_COMPARE_RE = new RegExp(`\\b(?:against|vs\\.?|versus|into|matchup)\\b[^.;]*${RP}`, 'i');
const URL_RE = /\s*:?\s*\bhttps?:\/\/\S+/gi;

function scrubSentence(t) {
  if (!SITE_RE.test(t)) return t;
  t = t.replace(new RegExp(`\\s*\\([^()]*${SITE}[^()]*\\)`, 'gi'), '');
  t = t.replace(new RegExp(`\\s+(?:on|from|at|via|in|per) (?:the )?${SITE}\\b(?:'s)?`, 'gi'), '');
  t = t.replace(new RegExp(`\\b${SITE}'s\\s+`, 'gi'), 'the ');
  if (!SITE_RE.test(t)) return t;
  if (/#\d/.test(t)) return '';
  if (new RegExp(`${SITE}\\s+(?:names|lists|shows|has|had|places|calls|rates|says|ranks|puts|keeps|tracks|reports)\\b`, 'i').test(t)) return '';
  return t.replace(new RegExp(`\\b${SITE}\\b[\\s:]*`, 'gi'), '');
}

function scrubSites(text) {
  if (typeof text !== 'string' || !(SITE_RE.test(text) || RP_COMPARE_RE.test(text) || /https?:\/\//i.test(text))) return text;
  let capNext = true;
  const parts = [];
  for (const raw of text.split(/(?<=[.!?;])\s+/)) {
    const cap = capNext;
    capNext = /[.!?]$/.test(raw);
    // A sentence that points at a site's page ("Dreamborn Trending #9: https://...") has nothing left to say.
    if (/https?:\/\//i.test(raw) && SITE_RE.test(raw.replace(URL_RE, ''))) continue;
    if (RP_COMPARE_RE.test(raw)) continue;
    const before = raw.replace(URL_RE, '').trim();
    let t = scrubSentence(before)
      .replace(/\s{2,}/g, ' ').replace(/\s+([,.;:!?)])/g, '$1').replace(/\(\s*\)/g, '').replace(/^[\s,;:·-]+/, '').trim();
    if (!/[A-Za-z0-9]/.test(t)) continue;
    // Re-capitalize only where a site name was cut from the front (leave names like "xDerDobbyx" alone).
    if (cap && !before.startsWith(t.slice(0, 12))) t = t.charAt(0).toUpperCase() + t.slice(1);
    parts.push(t);
  }
  return parts.join(' ').replace(/[\s;,:]+$/, '');
}

// Every string in a loaded data file, scrubbed (objects and arrays are walked; numbers are left alone).
// A field that is only a link (a deck's "source") is kept as is: it becomes the deck page's "View on <site>" link,
// the one place the page names an outside site.
function scrubData(v) {
  if (typeof v === 'string') return /^https?:\/\/\S+$/i.test(v.trim()) ? v : scrubSites(v);
  if (Array.isArray(v)) return v.map(scrubData);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scrubData(x)]));
  return v;
}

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
      politics: str(s.politics),
      matchups: (Array.isArray(s.matchups) ? s.matchups : [])
        .filter((m) => m && str(m.vs) && !RP_RE.test(str(m.vs)))
        .map((m) => ({ vs: str(m.vs), outlook: str(m.outlook).toLowerCase(), note: str(m.note), winRate: num(m.winRate), games: num(m.games) })),
    },
    // Coconut decks only: the [Coconut] leader card (see coconut.js).
    coconut: typeof cleanCoconut === 'function' ? cleanCoconut(d.coconut) : null,
    lines: cards,
    title: str(d.title),
    community: cleanCommunity(d.community),
  };
}

// duels.ink community-list facts on a Community pick. Missing fields stay null.
function cleanCommunity(c) {
  if (!c || typeof c !== 'object') return null;
  const out = {
    likes: num(c.likes),
    copies: num(c.copies),
    lists: strList(c.lists),
    deckWinRate: num(c.deckWinRate),
    deckGames: num(c.deckGames),
  };
  return out.likes !== null || out.copies !== null || out.lists.length || out.deckWinRate !== null ? out : null;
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
  if (d.coconut) out.push(leaderPill(d.coconut));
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
  if (d.community) {
    out.push(el('span', { className: 'pill pill-community', textContent: 'Community' }));
    const bits = [];
    if (d.community.likes !== null) bits.push(count(d.community.likes) + ' like' + (d.community.likes === 1 ? '' : 's'));
    if (d.community.copies !== null) bits.push(count(d.community.copies) + (d.community.copies === 1 ? ' copy' : ' copies'));
    if (bits.length) out.push(el('span', { className: 'pill pill-community-count', textContent: bits.join(' \u00b7 '), title: d.community.lists.join(', ') }));
  }
  return out;
}

// Stable address for a deck, so #deck/<slug> can be bookmarked and Back works.
function slug(d, mine) {
  return (mine ? 'my-' : '') + d.name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function deckLink(d, mine) {
  return d.isCoconut ? `#coconut/${slug(d, false)}` : `#deck/${slug(d, mine)}`;
}

function metaTile(d, mine) {
  const rows = parseDeck(d.lines.join('\n'));
  const total = rows.reduce((n, r) => n + (r.chosen ? r.qty : 0), 0);
  // Show the deck's key cards up front, or else its most-played ones.
  const keyed = d.strategy.keyCards.map((k) => rows.find((r) => r.chosen && r.key === deckKey(k))).filter(Boolean);
  const cover = [...new Set([...keyed, ...[...rows].filter((r) => r.chosen).sort((a, b) => b.qty - a.qty)])].slice(0, 4)
    .map((r) => el('img', { alt: title(r.chosen), loading: 'lazy', src: cardUrl(r.chosen.thumb) }));
  const lead = d.isCoconut && coconutCard(d.coconut);
  if (lead) cover.splice(0, cover.length, el('img', { alt: `Coconut card: ${title(lead)}`, loading: 'lazy', src: cardUrl(lead.thumb) }), ...cover.slice(0, 3));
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

function changeEl(v, unit) {
  if (v === null) return '';
  return el('span', { className: `chg ${v > 0 ? 'up' : v < 0 ? 'down' : ''}`, textContent: `${v > 0 ? '▲' : v < 0 ? '▼' : '●'} ${signed(v)}${unit}` });
}



// ---- Meta stats: source caption, weekly movers, Ink pairs and Meta Deck Standings ----

// duels.ink names its archetypes differently from our deck names; these are the same decks.
const DUELS_ALIASES = {
  'emerald/steel midrange': 'emerald/steel evasive',
  'amber/emerald circle of life': 'amber/emerald circle',
  'amethyst/emerald retro device': 'amethyst/emerald retro',
  'amber/emerald princess aggro': 'amber/emerald elinor aggro',
  'emerald/ruby ruby r.e.d.': 'emerald/ruby actions (leviathan)',
  'amber/steel rockstar aggro': 'amber/steel aggro (lilo & stitch)',
  'amber/emerald aggro songs': 'amber/emerald songs',
  'amber/steel lilo & stitch songs': 'amber/steel steelsong',
  'sapphire/steel big ramp': 'sapphire/steel princesses',
  'emerald/sapphire mouse house': 'emerald/sapphire mickey & minnie',
  'amber/sapphire control': 'amber/sapphire princesses',
  'amber/ruby candle control': 'amber/ruby actions (miracle olaf)',
  'amber/amethyst aggro': 'amber/amethyst pocahontas',
  'amber/amethyst remember merida': 'amber/amethyst merida',
};

// The Top 20 deck a duels.ink archetype name refers to, or null when it isn't one of ours.
function deckForDuelsName(name) {
  const key = str(name).toLowerCase();
  if (!key) return null;
  const alias = DUELS_ALIASES[key];
  const exact = meta.shared.find((d) => d.name.toLowerCase() === key || (alias && d.name.toLowerCase() === alias));
  if (exact) return exact;
  const byArchetype = meta.shared.filter((d) => d.statsMatch && d.statsMatch.match !== 'pair' && d.statsMatch.archetype.toLowerCase() === key);
  return byArchetype.length === 1 ? byArchetype[0] : null;
}

// The best meta deck in one line under Meta Deck Standings: its online win rate, and the best and worst
// decks into it. Numbers come from duelsInk.topDeck (see META-DECKS.md); the deck shown is always the
// #1 deck in the standings, so the line only appears when topDeck describes that deck.
function topDeckLine() {
  const td = meta.duelsInk?.topDeck;
  const top = meta.shared[0];
  if (!td || typeof td !== 'object' || !top) return null;
  const named = deckForDuelsName(td.deck) || deckForDuelsName(td.name);
  if (named && named !== top) return null;
  const best = Array.isArray(td.bestInto) ? td.bestInto[0] : null;
  const worst = Array.isArray(td.worstInto) ? td.worstInto[0] : null;
  const wr = num(td.winRate);
  if (wr === null && !best && !worst) return null;
  const line = el('p', { className: 'top-line', title: str(td.note) });
  line.append(inkDots(top.inks), el('a', { href: deckLink(top, false) }, el('b', { textContent: top.name })));
  if (wr !== null) line.append(` wins ${pct(wr)}${num(td.games) !== null ? ` of ${count(num(td.games))} games` : ''}`);
  const into = (x, word) => {
    if (!x || !str(x.name) || num(x.winRate) === null) return;
    const d = deckForDuelsName(x.name);
    line.append(` · ${word} into it: `, d ? el('a', { href: deckLink(d, false), textContent: str(x.name) }) : str(x.name), ` ${pct(num(x.winRate))}`);
  };
  into(best, 'best');
  into(worst, 'worst');
  return line;
}

const shortGames = (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(2).replace(/\.?0+$/, '')}M` : v >= 1e4 ? `${Math.round(v / 1e3)}K` : count(v));

// "Core BO1 · Set 14 season · 1,510,461 games · 17,805 players · going first wins 57%"
function sourceCaption() {
  const o = meta.overview || {};
  const du = meta.duelsInk && typeof meta.duelsInk === 'object' ? meta.duelsInk : {};
  const duo = du.overview && typeof du.overview === 'object' ? du.overview : {};
  const games = o.games ?? num(duo.games);
  const bits = [o.format || str(du.queue), o.period || (str(du.season) && `${str(du.season)} season`),
    games !== null && games !== undefined && `${count(games)} games`,
    num(duo.players) !== null && `${count(num(duo.players))} players`,
    num(duo.avgTurns) !== null && `${num(duo.avgTurns)} turns avg${str(duo.avgGameLength) ? ` (${str(duo.avgGameLength)})` : ''}`,
    num(duo.goingFirstWinRate) !== null && `going first wins ${pct(num(duo.goingFirstWinRate))}`].filter(Boolean);
  if (!bits.length) return null;
  return el('p', { className: 'meta-source', textContent: bits.join(' · ') });
}

// A <details> panel, open by default; remembers being collapsed while you look at a deck.
function statsPanel(key, title, hint, ...content) {
  const panel = el('details', { className: `meta-panel ${key}` },
    el('summary', { className: 'panel-head' },
      el('h3', { textContent: title }),
      hint ? el('span', { className: 'panel-hint', textContent: hint }) : '',
      el('span', { className: 'panel-caret', 'aria-hidden': 'true' })),
    ...content.filter(Boolean));
  panel.open = meta.closed?.[key] !== true;
  panel.addEventListener('toggle', () => { meta.closed = { ...(meta.closed || {}), [key]: !panel.open }; });
  return panel;
}

// Weekly risers and fallers from duels.ink, as small chips that open the matching deck when there is one.
function moversEl() {
  const t = meta.duelsInk?.trends;
  if (!t || typeof t !== 'object') return null;
  const pick = (list, dir) => (Array.isArray(list) ? list : [])
    .filter((x) => x && str(x.name) && num(x.shareChange) !== null)
    .slice(0, 3).map((x) => ({ dir, name: str(x.name), change: num(x.shareChange), winRate: num(x.winRate) }));
  const movers = [...pick(t.risers, 'up'), ...pick(t.fallers, 'down')];
  if (!movers.length) return null;
  const week = /^\d{4}-\d{2}-\d{2}$/.test(str(t.week)) ? friendlyDate(str(t.week)).replace(/, \d{4}$/, '') : '';
  const chips = movers.map((m) => {
    const d = deckForDuelsName(m.name);
    const label = `${m.dir === 'up' ? 'Rising' : 'Falling'}: ${m.name}, share ${signed(m.change)} pts${m.winRate !== null ? `, ${pct(m.winRate)} win rate this week` : ''}`;
    const kids = [
      el('span', { className: 'mover-arrow', 'aria-hidden': 'true', textContent: m.dir === 'up' ? '▲' : '▼' }),
      el('span', { className: 'mover-name', textContent: m.name }),
      el('b', { textContent: signed(m.change) }),
      m.winRate !== null ? el('span', { className: 'mover-wr', textContent: `${pct(m.winRate)} WR` }) : '',
    ];
    const chip = d ? el('a', { className: `mover ${m.dir}`, href: deckLink(d, false) }, ...kids) : el('span', { className: `mover ${m.dir}` }, ...kids);
    chip.title = label + (d && d.name.toLowerCase() !== m.name.toLowerCase() ? ` (our ${d.name})` : '');
    return chip;
  });
  return el('div', { className: 'movers' },
    el('span', { className: 'movers-label', textContent: `This week${week ? ` (${week}${t.partial ? ', partial' : ''})` : ''}`, title: str(t.note) }),
    ...chips);
}

function inkPairsEl() {
  const pairs = [...(meta.overview?.inkPairs || [])].sort((a, b) => (b.playRate ?? -1) - (a.playRate ?? -1) || (b.games ?? 0) - (a.games ?? 0));
  if (!pairs.length) return null;
  const maxPlay = Math.max(...pairs.map((p) => p.playRate ?? 0));
  const top = pairs.find((p) => p.playRate !== null) || null;
  const rows = pairs.map((p) => {
    const name = p.inks.join(' / ');
    const games = el('span', { className: 'pair-games', textContent: p.games !== null ? `${shortGames(p.games)} games` : '' });
    if (p.games !== null) games.title = `${count(p.games)} games`;
    if (p.games !== null) games.dataset.short = shortGames(p.games);
    return el('li', { className: `pair-row${p === top ? ' top' : ''}` },
      el('span', { className: 'pair-name' }, inkDots(p.inks), el('span', { textContent: name }),
        p === top ? el('span', { className: 'pair-top', textContent: 'Most played' }) : ''),
      el('span', { className: 'pair-play', title: p.playRate !== null ? `${name}: played in ${p.playRate}% of games` : '' },
        p.playRate !== null ? shareBar(p.playRate, maxPlay, `${name}: played in ${p.playRate}% of games`) : '',
        el('b', { textContent: p.playRate !== null ? pct(p.playRate) : '–' })),
      el('span', { className: 'pair-win' },
        p.winRate !== null ? winBar(p.winRate, `${name}: wins ${p.winRate}% of games`) : '',
        el('b', { className: p.winRate === null ? '' : p.winRate >= 50 ? 'above' : 'below', textContent: p.winRate !== null ? pct(p.winRate) : '–' })),
      games);
  });
  const head = el('li', { className: 'pair-row pair-head', 'aria-hidden': 'true' },
    el('span', { textContent: 'Inks' }), el('span', { className: 'pair-games', textContent: 'Games' }),
    el('span', { className: 'pair-play', textContent: 'Play' }), el('span', { className: 'pair-win', textContent: 'Win' }));
  return statsPanel('ink-pairs', 'Ink pairs', 'by play rate', el('ol', { className: 'pair-list' }, head, ...rows));
}

const STAND_SORTS = [
  { key: 'rank', label: 'Rank', get: (r) => r.rank },
  { key: 'win', label: 'Win rate', get: (r) => r.d.stats?.winRate ?? -1, desc: true },
  { key: 'play', label: 'Play rate', get: (r) => r.d.stats?.playRate ?? -1, desc: true },
  { key: 'share', label: 'Meta share', get: (r) => num(r.d.metaShare) ?? -1, desc: true },
];

// Tournament record from the deck summary, e.g. "32 top-cut slots (54 weighted) and 5 wins".
function tourneyRecord(d) {
  const m = /(\d+) top-cut slots? \((\d+) weighted\)(?:\s+and\s+(\d+) wins?)?/.exec(d.summary || '');
  return m ? { slots: Number(m[1]), weighted: Number(m[2]), wins: m[3] !== undefined ? Number(m[3]) : null } : null;
}

function miniStat(label, value, change, kind, max, title) {
  const box = el('span', { className: `mini mini-${kind}`, title });
  box.append(el('span', { className: 'mini-label', textContent: label }));
  const vals = el('span', { className: 'mini-vals' });
  box.append(vals);
  // Fixed slots: value, bar, change. A missing piece still keeps its slot so columns line up.
  if (value === null || value === undefined) vals.append(el('b', { className: 'na', textContent: '\u2013' }));
  else vals.append(el('b', { textContent: pct(value) }));
  const barSlot = el('span', { className: 'mini-bar' });
  if (value !== null && value !== undefined) {
    barSlot.append(kind === 'win' ? winBar(value, title) : shareBar(value, max, title));
  }
  vals.append(barSlot);
  const chgSlot = el('span', { className: 'mini-chg' });
  if (change !== null && change !== undefined) chgSlot.append(changeEl(change, ''));
  vals.append(chgSlot);
  return box;
}

// Every deck as a tight ranked list; each row opens that deck.
function standingsEl() {
  const rows = meta.shared.map((d, i) => ({ d, rank: i + 1 }));
  const has = {
    share: rows.some((r) => num(r.d.metaShare) !== null),
    play: rows.some((r) => r.d.stats?.playRate != null),
    win: rows.some((r) => r.d.stats?.winRate != null),
  };
  if (!rows.length || (!has.share && !has.play && !has.win)) return null;
  const sorts = STAND_SORTS.filter((s) => s.key === 'rank' || has[s.key]);
  const sort = meta.sort || { key: 'rank', desc: false };
  const col = sorts.find((s) => s.key === sort.key) || sorts[0];
  rows.sort((a, b) => {
    const x = col.get(a); const y = col.get(b);
    return (x < y ? -1 : x > y ? 1 : a.rank - b.rank) * (sort.desc ? -1 : 1);
  });
  const maxShare = Math.max(...rows.map((r) => num(r.d.metaShare) ?? 0));
  const maxPlay = Math.max(...rows.map((r) => r.d.stats?.playRate ?? 0));
  const anyLoose = rows.some((r) => looseMatch(r.d));
  const anyRecord = rows.some((r) => tourneyRecord(r.d));

  const sortBar = el('div', { className: 'stand-sort', role: 'group', 'aria-label': 'Sort standings' },
    el('span', { className: 'stand-sort-label', textContent: 'Sort' }),
    ...sorts.map((s) => {
      const active = s.key === col.key;
      const btn = el('button', { type: 'button', className: `sort-chip${active ? ' active' : ''}`, textContent: s.label + (active && s.key !== 'rank' ? (sort.desc ? ' ▼' : ' ▲') : '') });
      btn.setAttribute('aria-pressed', String(active));
      btn.onclick = () => {
        meta.sort = { key: s.key, desc: active && s.key !== 'rank' ? !sort.desc : !!s.desc };
        const old = document.querySelector('.standings');
        if (old) old.replaceWith(standingsEl());
      };
      return btn;
    }));

  const list = rows.map(({ d, rank }) => {
    const st = d.stats || {};
    const loose = looseMatch(d);
    const rec = tourneyRecord(d);
    const facts = [];
    if (d.set) facts.push(el('span', { className: 'pill pill-set', textContent: /^\d+$/.test(d.set) ? `Set ${d.set}` : d.set }));
    if (d.tier) facts.push(el('span', { className: 'stand-tier', textContent: /^\d+$/.test(d.tier) ? `Tier ${d.tier}` : d.tier }));
    if (rec) {
      facts.push(el('span', { className: 'stand-cuts',
        title: `${rec.slots} top-cut slot${rec.slots === 1 ? '' : 's'}, ${rec.weighted} weighted (DLC ×3, CCQ ×2)${rec.wins !== null ? `, ${rec.wins} win${rec.wins === 1 ? '' : 's'}` : ''}`,
        textContent: `${rec.weighted} wtd · ${rec.slots} cut${rec.slots === 1 ? '' : 's'}${rec.wins ? ` · ${rec.wins} win${rec.wins === 1 ? '' : 's'}` : ''}` }));
    }
    if (st.games != null) facts.push(el('span', { className: 'stand-games', textContent: `${shortGames(st.games)} games`, title: `${count(st.games)} online games` }));
    const name = el('span', { className: 'stand-name' }, inkDots(d.inks), el('span', { className: 'stand-title', textContent: d.name }));
    if (loose && (has.play || has.win)) name.append(el('span', { className: 'approx', textContent: '≈', title: looseText(d) }));
    const stats = el('span', { className: 'stand-stats' });
    if (has.win) stats.append(miniStat('Win', st.winRate ?? null, st.winRateChange ?? null, 'win', 0, `${d.name}: wins ${st.winRate}% of online games`));
    if (has.play) stats.append(miniStat('Play', st.playRate ?? null, st.playRateChange ?? null, 'play', maxPlay, `${d.name}: played in ${st.playRate}% of online games`));
    if (has.share) stats.append(miniStat('Meta', num(d.metaShare), null, 'share', maxShare, `${d.name}: ${d.metaShare}% of the tournament meta`));
    if (loose) stats.classList.add('loose');
    return el('li', {}, el('a', { className: `stand-row${rank <= 3 ? ' podium' : ''}`, href: deckLink(d, false) },
      el('span', { className: 'stand-rank', textContent: rank }),
      el('span', { className: 'stand-main' }, name, facts.length ? el('span', { className: 'stand-facts' }, ...facts) : ''),
      stats));
  });

  const notes = [];
  if (has.win || has.play) notes.push('▲▼ = change since last update.');
  if (has.share) notes.push('Meta = tournament meta share.');
  if (anyRecord) notes.push('Wtd = weighted top-cut slots.');
  if (anyLoose) notes.push('≈ = online stats for a similar deck or ink pair.');
  return statsPanel('standings', 'Meta Deck Standings', `${rows.length} decks`,
    moversEl(),
    sortBar,
    el('ol', { className: 'stand-list' }, ...list),
    topDeckLine(),
    el('p', { className: 'sub table-note', textContent: notes.join(' ') }));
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
  document.querySelector('.meta-head').classList.remove('deck-open');
  $('metaFoot').hidden = true;
  const parts = [];
  if (meta.updated) parts.push(updatedStamp(meta.updated));
  if (meta.notes) parts.push(el('p', { className: 'meta-intro', textContent: meta.notes }));
  const panels = [inkPairsEl(), standingsEl()].filter(Boolean);
  if (panels.length) {
    const caption = sourceCaption();
    if (caption) parts.push(caption);
    parts.push(el('div', { className: 'meta-panels' }, ...panels));
  }
  if (meta.shared.length) {
    parts.push(el('h3', { textContent: 'Decks' }));
    parts.push(el('div', { className: 'top-deck-grid' }, ...meta.shared.map((d) => metaTile(d, false))));
  } else {
    parts.push(el('div', { className: 'deck-empty', textContent: meta.loaded ? 'No meta decks yet. They come from data/meta-decks.json.' : 'Loading meta decks…' }));
  }
  if (meta.community.length) {
    parts.push(el('h3', { textContent: 'Community picks' }));
    parts.push(el('p', { className: 'community-caption', textContent: 'Popular community decks not yet seen in tournament top cuts.' }));
    parts.push(el('div', { className: 'top-deck-grid community-grid' }, ...meta.community.map((d) => metaTile(d, false))));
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
  const period = d.isCoconut ? '' : meta.overview?.period;
  const loose = looseMatch(d);
  if (loose) tiles.forEach((t) => t.classList.add('loose'));
  return el('div', { className: 'stat-block' },
    loose ? el('p', { className: 'stat-loose', textContent: `≈ ${looseText(d)}` }) : '',
    el('div', { className: 'stat-tiles' }, ...tiles),
    period ? el('p', { className: 'sub stat-source', textContent: `Online stats, ${period}.` }) : '');
}

function strategyEl(d) {
  const s = d.strategy;
  const out = [];
  const leader = d.isCoconut && coconutLeaderEl(d);
  if (leader) out.push(leader);
  const tiles = statTilesEl(d);
  if (tiles) out.push(tiles);
  if (d.summary) out.push(el('p', { className: 'meta-summary', textContent: d.summary }));
  if (d.isCoconut) {
    const { problems } = coconutCheck(d);
    if (problems.length) out.push(el('p', { className: 'stat-loose', textContent: `Format check: ${problems.join(' ')}` }));
  }
  if (s.gamePlan) out.push(section('Game plan', ...paragraphs(s.gamePlan)));
  if (s.mulligan) out.push(section('Opening hand', ...paragraphs(s.mulligan)));
  if (s.keyCards.length) out.push(section('Key cards', el('ul', {}, ...s.keyCards.map((k) => el('li', { textContent: k })))));
  if (s.politics) out.push(section('At the table', ...paragraphs(s.politics)));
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
  const backLabel = d.isCoconut ? 'Back to Coconut decks' : 'Back to Meta decks';
  $('metaBack').title = backLabel;
  $('metaBack').setAttribute('aria-label', backLabel);
  $('metaBack').querySelector('.meta-back-label').textContent = backLabel;
  document.querySelector('.meta-head').classList.add('deck-open');
  syncStickyOffset();
  // A second way back at the end of a long deck page.
  const bottomBack = el('button', { className: 'meta-back meta-back-bottom', type: 'button' });
  bottomBack.innerHTML = $('metaBack').innerHTML;
  bottomBack.title = backLabel;
  bottomBack.setAttribute('aria-label', backLabel);
  bottomBack.onclick = backToList;
  $('metaFoot').hidden = false;
  $('metaCoconutWrap').hidden = !(d.isCoconut && coconutCard(d.coconut));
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
  $('metaBody').replaceChildren(el('div', { className: 'meta-detail' }, info, cardsCol),
    el('div', { className: 'meta-back-end' }, bottomBack));
  renderMetaCards();
}

function makeMetaPdf() {
  const name = meta.current ? safeName(meta.current.name.replace(/[\/]/g, '-')) : 'Deck';
  const lead = meta.current && meta.current.isCoconut && $('metaCoconut').checked && coconutCard(meta.current.coconut);
  return makePdf([...(lead ? [lead] : []), ...deckPdfCards(meta.rows)], $('metaPdf'), pdfOptions(), name);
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

// name is 'meta', 'coconut' or 'cards'. Meta and Coconut decks share the same panel.
function showTab(name) {
  const cards = name === 'cards';
  meta.tab = name;
  $('metaView').hidden = cards;
  $('cardsView').hidden = !cards;
  $('tabMeta').setAttribute('aria-selected', String(name === 'meta'));
  $('tabCoconut').setAttribute('aria-selected', String(name === 'coconut'));
  $('tabCards').setAttribute('aria-selected', String(cards));
}

// Reads the address bar and shows that tab or deck.
function route() {
  const hash = decodeURIComponent(location.hash.slice(1));
  if (hash === 'cards') {
    showTab('cards');
    return;
  }
  const c = hash.match(/^coconut(?:\/(.+))?$/);
  if (c) {
    showTab('coconut');
    const found = c[1] && coco.decks.find((d) => slug(d, false) === c[1]);
    if (found) showMetaDeck(found, false);
    else renderCoconutList();
    return;
  }
  showTab('meta');
  const m = hash.match(/^deck\/(.+)$/);
  const found = m && (meta.shared.find((d) => slug(d, false) === m[1]) || meta.community.find((d) => slug(d, false) === m[1]) || meta.mine.find((d) => slug(d, true) === m[1]));
  if (found) showMetaDeck(found, meta.mine.includes(found));
  else renderMetaList();
}

// Deck pages opened from a list on this site carry { lorcanaFromList: true } in their history entry,
// so the Back button can step back through history (keeping the list's scroll position) instead of
// adding another entry. A deck opened from a direct link has no such entry, so Back goes to its list.
let deckLinkFromList = false;
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href^="#deck/"], a[href^="#coconut/"]');
  deckLinkFromList = !!a && !$('metaView').hidden && !meta.current && a.getAttribute('href') !== location.hash;
}, true);

function backToList() {
  if (meta.current && history.state && history.state.lorcanaFromList) {
    history.back();
    return;
  }
  const list = meta.tab === 'coconut' ? '#coconut' : '#meta';
  if (location.hash !== list) history.pushState(null, '', list);
  routeAndScroll();
}

// The deck header sticks just under the sticky top bar (search bar), whose height changes by screen size.
function syncStickyOffset() {
  const bar = document.querySelector('.topbar');
  if (bar) document.documentElement.style.setProperty('--topbar-h', `${Math.round(bar.getBoundingClientRect().height)}px`);
}

// Coming back to the list puts you where you were in it; anything else starts at the top.
function routeAndScroll() {
  meta.listScroll = meta.listScroll || {};
  const wasList = !$('metaView').hidden && !meta.current;
  const wasTab = meta.tab;
  if (wasList) meta.listScroll[wasTab] = window.scrollY;
  route();
  const isList = !$('metaView').hidden && !meta.current;
  if (!isList && meta.current && deckLinkFromList && wasList && !(history.state && history.state.lorcanaFromList)) {
    history.replaceState({ lorcanaFromList: true }, '');
  }
  deckLinkFromList = false;
  window.scrollTo(0, isList && !(wasList && wasTab === meta.tab) ? meta.listScroll[meta.tab] || 0 : 0);
}

// Switches right away (not on the next hashchange), so a search typed straight after still lands.
function go(hash) {
  if (location.hash !== hash) history.pushState(null, '', hash);
  routeAndScroll();
}

async function initMetaDecks() {
  loadMyDecks();
  $('tabMeta').onclick = () => go('#meta');
  $('tabCoconut').onclick = () => go('#coconut');
  $('tabCards').onclick = () => go('#cards');
  // Typing a search on the Meta tab jumps to the card finder.
  $('search').addEventListener('input', () => { if ($('cardsView').hidden && $('search').value.trim()) go('#cards'); });
  $('metaBack').onclick = backToList;
  syncStickyOffset();
  if (window.ResizeObserver) new ResizeObserver(syncStickyOffset).observe(document.querySelector('.topbar'));
  window.addEventListener('resize', syncStickyOffset);
  $('metaPdf').onclick = makeMetaPdf;
  $('metaEdit').onclick = editMetaDeck;
  $('deckSave').onclick = saveCurrentDeck;
  window.addEventListener('hashchange', routeAndScroll);
  route();
  const coconutLoad = loadCoconutDecks();
  try {
    const res = await fetch(META_URL, { cache: 'no-cache' });
    if (res.ok) {
      const data = scrubData(await res.json());
      const list = Array.isArray(data) ? data : data.decks;
      meta.shared = (Array.isArray(list) ? list : []).map(cleanDeck).filter(Boolean);
      meta.community = (Array.isArray(data.communityPicks) ? data.communityPicks : []).map(cleanDeck).filter(Boolean);
      meta.updated = str(data.updated);
      meta.notes = str(data.notes);
      meta.overview = cleanOverview(data.overview);
      meta.duelsInk = data.duelsInk && typeof data.duelsInk === 'object' ? data.duelsInk : null;
    }
  } catch (err) {
    console.error('Could not read', META_URL, err);
  }
  meta.loaded = true;
  await coconutLoad;
  route();
}
