// "Coconut decks", the tab between Meta decks and Card finder. Format Coconut is Lorcana's multiplayer
// format (3–4 players, race to 25 lore): each deck is built around a digital [Coconut] leader card,
// uses up to 3 inks (one matching the leader), has at least 60 cards, and holds 1 copy of each card except
// up to 4 of the leader's own character. Decks come from data/coconut-decks.json (format and a Grok prompt
// in COCONUT-DECKS.md). Deck pages, version menus and Make PDF are shared with Meta decks (metadecks.js);
// this file loads the data and draws the list. Addresses: #coconut is the list, #coconut/<name> one deck.

const COCONUT_URL = 'data/coconut-decks.json';
const COCONUT_RULES_URL = 'https://disneylorcana.com/en/news/2026/08/format-coconut/';

const coco = { updated: '', notes: '', sources: [], leaders: [], decks: [], loaded: false };

// The leader can be written as a plain name or as { name, ink, ability, extraCopies }.
function cleanCoconut(c) {
  if (!c) return null;
  if (typeof c !== 'object') return str(c) ? { name: str(c), ink: '', ability: '', extraCopies: [] } : null;
  if (!str(c.name)) return null;
  return { name: str(c.name), ink: str(c.ink), ability: str(c.ability), extraCopies: strList(c.extraCopies) };
}

function cleanLeader(l) {
  const c = cleanCoconut(l);
  if (!c) return null;
  return { ...c, decks: num(l.decks), playRate: num(l.playRate), winRate: num(l.winRate), games: num(l.games) };
}

function cleanCoconutDeck(d) {
  const out = cleanDeck(d);
  if (!out) return null;
  out.isCoconut = true;
  if (!out.coconut) out.coconut = cleanCoconut(d && d.coconut);
  return out;
}

async function loadCoconutDecks() {
  try {
    const res = await fetch(COCONUT_URL, { cache: 'no-cache' });
    if (res.ok) {
      const data = await res.json();
      const list = Array.isArray(data) ? data : data.decks;
      coco.decks = (Array.isArray(list) ? list : []).map(cleanCoconutDeck).filter(Boolean);
      coco.updated = str(data.updated);
      coco.notes = str(data.notes);
      coco.sources = (Array.isArray(data.sources) ? data.sources : [])
        .map((s) => (s && typeof s === 'object' ? { name: str(s.name) || safeHost(str(s.url)), url: str(s.url) } : { name: str(s), url: '' }))
        .filter((s) => s.name);
      coco.leaders = (Array.isArray(data.leaders) ? data.leaders : []).map(cleanLeader).filter(Boolean);
    }
  } catch (err) {
    console.error('Could not read', COCONUT_URL, err);
  }
  coco.loaded = true;
}

// A short, always-visible reminder of how the format differs from Core.
function coconutRulesEl() {
  const rules = [
    'A multiplayer format for 3 or 4 players. The first player to 25 lore wins.',
    'Each deck is led by a [Coconut] card, picked in the Lorcana companion app. It isn’t shuffled into the deck.',
    'Up to 3 inks, and one of them must match the Coconut card’s ink.',
    'At least 60 cards. Only 1 copy of each card, except up to 4 copies of the Lorcana card tied to your Coconut.',
  ];
  return el('details', { className: 'meta-panel coconut-rules', open: !coco.decks.length },
    el('summary', {}, el('h3', { textContent: 'How Coconut works' })),
    el('ul', {}, ...rules.map((r) => el('li', { textContent: r }))),
    el('p', { className: 'sub' }, 'Beta rules from Ravensburger, which may change. ',
      el('a', { href: COCONUT_RULES_URL, target: '_blank', rel: 'noopener', textContent: 'Read the announcement' })));
}

// The Coconut card's own picture, from the "Format Coconut" promo set in cards.json, or null.
function coconutCard(c) {
  if (!c || !state.catalog) return null;
  const k = deckKey(c.name);
  return state.catalog.cards.find((x) => x.fields.Set === 'Format Coconut' && deckKey((x.fields.Name || '') + (x.fields.Subname || '')) === k) || null;
}

function leaderPill(c) {
  const pill = el('span', { className: 'pill pill-coconut', textContent: `🥥 ${c.name}` });
  if (c.ability) pill.title = c.ability;
  return pill;
}

// The Coconut card on a deck page: name, ink and what it does.
function coconutLeaderEl(d) {
  const c = d.coconut;
  if (!c) return null;
  const card = coconutCard(c);
  const pic = card
    ? Object.assign(el('img', { className: 'coconut-leader-img', alt: title(card), src: cardUrl(card.thumb), title: 'Show the Coconut card' }), { onclick: () => openViewer(card) })
    : el('span', { className: 'coconut-mark', textContent: '🥥', ariaHidden: 'true' });
  return el('div', { className: 'coconut-leader' },
    el('div', { className: 'coconut-leader-head' },
      pic,
      el('div', { className: 'coconut-leader-text' },
        el('div', { className: 'stat-label', textContent: 'Coconut card' }),
        el('div', { className: 'coconut-leader-name' }, c.ink ? inkDots([c.ink]) : '', el('span', { textContent: c.name })),
        c.ability ? el('p', { className: 'coconut-ability', textContent: c.ability }) : '',
        c.extraCopies.length ? el('p', { className: 'sub', textContent: `Also allows up to 4 copies of: ${c.extraCopies.join(', ')}.` }) : '')));
}

// Problems with the list against the Coconut deck-building rules, as short sentences.
function coconutCheck(d) {
  const lines = d.lines.map((l) => l.match(/^(\d+)\s*x?\s+(.+)$/i)).filter(Boolean);
  const total = lines.reduce((n, m) => n + Number(m[1]), 0);
  const leader = d.coconut ? deckKey(d.coconut.name) : '';
  const allowed = new Set(d.coconut ? d.coconut.extraCopies.map(deckKey) : []);
  const out = [];
  if (total < 60) out.push(`Has ${total} cards; Coconut decks need at least 60.`);
  if (d.inks.length > 3) out.push(`Uses ${d.inks.length} inks; the limit is 3.`);
  if (d.coconut && d.coconut.ink && d.inks.length && !d.inks.includes(d.coconut.ink)) out.push(`None of its inks match the Coconut card’s ink (${d.coconut.ink}).`);
  const extra = lines.filter((m) => Number(m[1]) > 1 && deckKey(m[2]) !== leader && !allowed.has(deckKey(m[2])));
  if (extra.length) out.push(`More than 1 copy of: ${extra.map((m) => m[2]).join(', ')}.`);
  return { total, problems: out };
}

function coconutLeadersEl() {
  if (!coco.leaders.length) return null;
  const has = (f) => coco.leaders.some((l) => l[f] !== null);
  const cols = [['decks', 'Decks', count], ['playRate', 'Play rate', pct], ['winRate', 'Win rate', pct], ['games', 'Games', count]].filter(([f]) => has(f));
  const deckFor = (l) => coco.decks.find((d) => d.coconut && deckKey(d.coconut.name) === deckKey(l.name));
  const rows = coco.leaders.map((l) => {
    const found = deckFor(l);
    const card = coconutCard(l);
    const name = el('span', { className: 'pair' },
      card ? el('img', { className: 'coconut-thumb', alt: '', loading: 'lazy', src: cardUrl(card.thumb) }) : '',
      l.ink ? inkDots([l.ink]) : '', el('span', { textContent: l.name }));
    const nameCell = found ? el('a', { href: deckLink(found, false) }, name) : name;
    const tr = el('tr', {}, el('td', { className: 'name' }, nameCell),
      ...cols.map(([f, , fmt]) => el('td', { className: l[f] === null ? 'num na' : 'num', textContent: l[f] === null ? '–' : fmt(l[f]) })));
    if (l.ability) tr.title = l.ability;
    return tr;
  });
  return el('div', { className: 'meta-panel coconut-leaders' },
    el('h3', { textContent: 'Coconut cards' }),
    el('div', { className: 'table-wrap' }, el('table', {},
      el('thead', {}, el('tr', {}, el('th', { textContent: 'Coconut' }), ...cols.map(([, label]) => el('th', { className: 'num', textContent: label })))),
      el('tbody', {}, ...rows))),
    has('winRate') ? el('p', { className: 'sub table-note', textContent: 'In a 4-player game an average deck wins about 25% of the time.' }) : '');
}

function renderCoconutList() {
  meta.current = null;
  $('metaTitle').textContent = 'Coconut decks';
  $('metaBack').hidden = true;
  document.querySelector('.meta-head').classList.remove('deck-open');
  $('metaFoot').hidden = true;
  const parts = [];
  if (coco.updated) parts.push(updatedStamp(coco.updated));
  if (coco.notes) parts.push(el('p', { className: 'meta-intro', textContent: coco.notes }));
  parts.push(coconutRulesEl());
  const leaders = coconutLeadersEl();
  if (leaders) parts.push(leaders);
  if (coco.decks.length) {
    parts.push(el('h3', { textContent: 'Decks' }));
    parts.push(el('div', { className: 'top-deck-grid' }, ...coco.decks.map((d) => metaTile(d, false))));
  } else {
    parts.push(el('div', { className: 'deck-empty', textContent: coco.loaded ? 'No Coconut decks yet. They come from data/coconut-decks.json.' : 'Loading Coconut decks…' }));
  }
  if (coco.sources.length) {
    const p = el('p', { className: 'meta-credit' }, 'Sources: ');
    coco.sources.forEach((s, i) => {
      if (i) p.append(', ');
      p.append(s.url ? el('a', { href: s.url, target: '_blank', rel: 'noopener', textContent: s.name }) : s.name);
    });
    parts.push(p);
  }
  $('metaBody').replaceChildren(...parts);
}
