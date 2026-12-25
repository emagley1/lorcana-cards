// "Coconut decks", the tab between Meta decks and Card finder. Format Coconut is Lorcana's multiplayer
// format (3–4 players, race to 25 lore): each deck is built around a digital [Coconut] leader card,
// uses up to 3 inks (one matching the leader), has at least 60 cards, and holds 1 copy of each card except
// up to 4 of the leader's own character. Decks come from data/coconut-decks.json (format and a Grok prompt
// in COCONUT-DECKS.md). Deck pages, version menus and Make PDF are shared with Meta decks (metadecks.js);
// this file loads the data and draws the list. Addresses: #coconut is the list, #coconut/<name> one deck.

const COCONUT_URL = 'data/coconut-decks.json';

const coco = { updated: '', notes: '', sources: [], leaders: [], inkCombos: [], decks: [], loaded: false };

// Average seat win rate in 3–4 player Coconut games (one winner per game, so about 27.5%).
const COCONUT_AVG_WIN = 27.5;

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
  // Share of Coconut decks built on duels.ink with this leader (cleanStats keeps only the Core fields).
  if (out.stats && d && d.stats && typeof d.stats === 'object') out.stats.metaShare = num(d.stats.metaShare);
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
      coco.inkCombos = (Array.isArray(data.inkCombos) ? data.inkCombos : [])
        .map((c) => (c && Array.isArray(c.inks) && c.inks.length ? { inks: strList(c.inks), playRate: num(c.playRate), winRate: num(c.winRate), games: num(c.games) } : null))
        .filter(Boolean);
    }
  } catch (err) {
    console.error('Could not read', COCONUT_URL, err);
  }
  coco.loaded = true;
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

// Win-rate bar centered on the average seat win rate instead of 50% (±15 points fills it).
function coconutWinBar(v, label) {
  const bar = el('span', { className: 'winbar' }, el('i'));
  const d = Math.max(-15, Math.min(15, v - COCONUT_AVG_WIN));
  const w = (Math.abs(d) / 15) * 50;
  bar.firstChild.style.width = `${Math.max(1, w)}%`;
  bar.firstChild.style.left = d >= 0 ? '50%' : `${50 - w}%`;
  bar.classList.add(d >= 0 ? 'above' : 'below');
  bar.title = label;
  return bar;
}

// "Ink combos": duels.ink win and play rates per ink combination, laid out like the Meta tab's Ink pairs grid.
function coconutCombosEl() {
  const combos = [...coco.inkCombos].sort((a, b) => (b.playRate ?? -1) - (a.playRate ?? -1) || (b.games ?? 0) - (a.games ?? 0));
  if (!combos.length) return null;
  const maxPlay = Math.max(...combos.map((c) => c.playRate ?? 0));
  const top = combos.find((c) => c.playRate !== null) || null;
  const rows = combos.map((c) => {
    const name = c.inks.join(' / ');
    const games = el('span', { className: 'pair-games', textContent: c.games !== null ? `${shortGames(c.games)} games` : '' });
    if (c.games !== null) { games.title = `${count(c.games)} games`; games.dataset.short = shortGames(c.games); }
    return el('li', { className: `pair-row${c === top ? ' top' : ''}` },
      el('span', { className: 'pair-name' }, inkDots(c.inks), el('span', { textContent: name }),
        c === top ? el('span', { className: 'pair-top', textContent: 'Most played' }) : ''),
      el('span', { className: 'pair-play', title: c.playRate !== null ? `${name}: ${c.playRate}% of seats` : '' },
        c.playRate !== null ? shareBar(c.playRate, maxPlay, `${name}: ${c.playRate}% of seats`) : '',
        el('b', { textContent: c.playRate !== null ? pct(c.playRate) : '–' })),
      el('span', { className: 'pair-win' },
        c.winRate !== null ? coconutWinBar(c.winRate, `${name}: wins ${c.winRate}% of games (average ${COCONUT_AVG_WIN}%)`) : '',
        el('b', { className: c.winRate === null ? '' : c.winRate >= COCONUT_AVG_WIN ? 'above' : 'below', textContent: c.winRate !== null ? pct(c.winRate) : '–' })),
      games);
  });
  const head = el('li', { className: 'pair-row pair-head', 'aria-hidden': 'true' },
    el('span', { textContent: 'Inks' }), el('span', { className: 'pair-games', textContent: 'Games' }),
    el('span', { className: 'pair-play', textContent: 'Play' }), el('span', { className: 'pair-win', textContent: 'Win' }));
  const panel = statsPanel('ink-pairs', 'Ink combos', 'by play rate', el('ol', { className: 'pair-list' }, head, ...rows));
  panel.classList.add('coconut-combos');
  return panel;
}

const COCO_STAND_SORTS = [
  { key: 'rank', label: 'Rank', get: (r) => r.rank },
  { key: 'win', label: 'Win rate', get: (r) => r.d.stats?.winRate ?? -1, desc: true },
  { key: 'play', label: 'Play rate', get: (r) => r.d.stats?.playRate ?? -1, desc: true },
  { key: 'share', label: 'Meta share', get: (r) => r.d.stats?.metaShare ?? -1, desc: true },
];

// Same fixed slots as the Meta tab's miniStat, but the win bar is centered on the Coconut average.
function coconutMiniStat(label, value, change, kind, max, title) {
  const box = el('span', { className: `mini mini-${kind}`, title });
  box.append(el('span', { className: 'mini-label', textContent: label }));
  const vals = el('span', { className: 'mini-vals' });
  box.append(vals);
  if (value === null || value === undefined) vals.append(el('b', { className: 'na', textContent: '\u2013' }));
  else vals.append(el('b', { textContent: pct(value) }));
  const barSlot = el('span', { className: 'mini-bar' });
  if (value !== null && value !== undefined) {
    barSlot.append(kind === 'win' ? coconutWinBar(value, title) : shareBar(value, max, title));
  }
  vals.append(barSlot);
  const chgSlot = el('span', { className: 'mini-chg' });
  if (change !== null && change !== undefined) chgSlot.append(changeEl(change, ''));
  vals.append(chgSlot);
  return box;
}

// "Coconut Deck Standings": every Coconut deck as a tight ranked list, built like Meta Deck Standings.
// Win, play and meta numbers are the deck's leader's duels.ink stats.
function coconutStandingsEl() {
  const rows = coco.decks.map((d, i) => ({ d, rank: i + 1 }));
  const has = {
    share: rows.some((r) => r.d.stats?.metaShare != null),
    play: rows.some((r) => r.d.stats?.playRate != null),
    win: rows.some((r) => r.d.stats?.winRate != null),
  };
  if (!rows.length || (!has.share && !has.play && !has.win)) return null;
  const sorts = COCO_STAND_SORTS.filter((s) => s.key === 'rank' || has[s.key]);
  const sort = coco.sort || { key: 'rank', desc: false };
  const col = sorts.find((s) => s.key === sort.key) || sorts[0];
  rows.sort((a, b) => {
    const x = col.get(a); const y = col.get(b);
    // Ties keep the original rank order, whichever way the column is sorted.
    if (x === y) return a.rank - b.rank;
    return (x < y ? -1 : 1) * (sort.desc ? -1 : 1);
  });
  const maxShare = Math.max(...rows.map((r) => r.d.stats?.metaShare ?? 0));
  const maxPlay = Math.max(...rows.map((r) => r.d.stats?.playRate ?? 0));

  const sortBar = el('div', { className: 'stand-sort', role: 'group', 'aria-label': 'Sort standings' },
    el('span', { className: 'stand-sort-label', textContent: 'Sort' }),
    ...sorts.map((s) => {
      const active = s.key === col.key;
      const btn = el('button', { type: 'button', className: `sort-chip${active ? ' active' : ''}`, textContent: s.label + (active && s.key !== 'rank' ? (sort.desc ? ' ▼' : ' ▲') : '') });
      btn.setAttribute('aria-pressed', String(active));
      btn.onclick = () => {
        coco.sort = { key: s.key, desc: active && s.key !== 'rank' ? !sort.desc : !!s.desc };
        const old = document.querySelector('.coconut-standings');
        if (old) old.replaceWith(coconutStandingsEl());
      };
      return btn;
    }));

  const list = rows.map(({ d, rank }) => {
    const st = d.stats || {};
    const c = d.coconut;
    const facts = [];
    if (d.tier) facts.push(el('span', { className: 'stand-tier', textContent: /^\d+$/.test(d.tier) ? `Tier ${d.tier}` : d.tier }));
    if (st.games != null) facts.push(el('span', { className: 'stand-games', textContent: `${shortGames(st.games)} games`, title: `${count(st.games)} duels.ink games with this leader` }));
    const name = el('span', { className: 'stand-name' }, inkDots(d.inks), el('span', { className: 'stand-title', textContent: d.name }));
    if (c) {
      name.append(el('span', { className: 'stand-leader', title: `Leader: ${c.name}` },
        c.ink ? inkDots([c.ink]) : '',
        el('span', { className: 'stand-leader-label', textContent: 'Leader' }),
        el('span', { className: 'stand-leader-name', textContent: c.name })));
    }
    const stats = el('span', { className: 'stand-stats' });
    if (has.win) stats.append(coconutMiniStat('Win', st.winRate ?? null, st.winRateChange ?? null, 'win', 0, `${d.name}: ${c ? c.name : 'leader'} wins ${st.winRate}% of games (average ${COCONUT_AVG_WIN}%)`));
    if (has.play) stats.append(coconutMiniStat('Play', st.playRate ?? null, st.playRateChange ?? null, 'play', maxPlay, `${d.name}: ${c ? c.name : 'leader'} played in ${st.playRate}% of seats`));
    if (has.share) stats.append(coconutMiniStat('Meta', st.metaShare ?? null, null, 'share', maxShare, `${d.name}: ${st.metaShare}% of Coconut decks built`));
    return el('li', {}, el('a', { className: `stand-row${rank <= 3 ? ' podium' : ''}`, href: deckLink(d, false) },
      el('span', { className: 'stand-rank', textContent: rank }),
      el('span', { className: 'stand-main' }, name, facts.length ? el('span', { className: 'stand-facts' }, ...facts) : ''),
      stats));
  });

  const panel = statsPanel('coconut-standings', 'Coconut Deck Standings', `${rows.length} decks`,
    sortBar,
    el('ol', { className: 'stand-list' }, ...list),
    el('p', { className: 'sub table-note', textContent: 'Win and play rates: duels.ink, by leader, all-time; ▲▼ = last 30 days vs all-time. Meta = share of Coconut decks built. Average seat win rate in 3–4 player games ≈ 27.5%.' }));
  // "standings" reuses the Meta Deck Standings layout and fixed stat columns.
  panel.classList.add('standings', 'coconut-standings');
  return panel;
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
  const combos = coconutCombosEl();
  const standings = coconutStandingsEl();
  if (combos || standings) {
    parts.push(el('p', { className: 'meta-source', textContent: 'duels.ink · Coconut · win rates vs ~27.5% average in 3–4 player games' }));
    parts.push(el('div', { className: 'meta-panels' }, ...[combos, standings].filter(Boolean)));
  }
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
