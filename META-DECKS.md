# Meta decks

The site's **Meta decks** tab (the home page) reads one file: [`data/meta-decks.json`](data/meta-decks.json).
Replace that file and the page updates (GitHub Pages takes a minute or two). Nothing else needs changing.

## How to update it

Pick whichever fits how the Grok bot works:

1. **Paste it in by hand (works from an iPad).** Open `data/meta-decks.json` on github.com, tap the pencil
   (Edit), select all, paste Grok's JSON, and press **Commit changes**. A check runs on every edit and shows a
   red ✗ on the commit if the file is broken.
2. **Let the site pull it automatically.** If the bot can publish its JSON at a public web address (for example a
   GitHub Gist's "Raw" link), add that address as a repository variable named `META_DECKS_URL`
   (Settings → Secrets and variables → Actions → Variables). The *Update meta decks* workflow downloads it every
   morning at 13:00 UTC, checks it, and commits it if it changed. You can also run it any time from the Actions tab.
3. **Have the bot commit it.** A script that calls Grok can write the file straight to the repo with the GitHub API
   (`PUT /repos/emagley1/lorcana-cards/contents/data/meta-decks.json`) and a fine-grained token that can only
   write this repository's contents.

To check a file yourself: `node tools/check-meta-decks.mjs path/to/file.json`.

## Format

```jsonc
{
  "version": 1,
  "updated": "2026-12-19",            // date the data was gathered, YYYY-MM-DD
  "notes": "Optional sentence shown above the list.",
  "overview": {                        // optional: duels.ink summary; feeds the source caption and Ink pairs
    "title": "The meta right now",
    "source": "duels.ink",
    "sourceUrl": "https://duels.ink/stats/core-bo1",
    "format": "Core Bo1",
    "period": "Dec 10–24",              // the time span the numbers cover
    "games": 184230,                    // games behind the numbers
    "summary": "A short paragraph on the state of the meta.",
    "trends": ["One sentence per trend, e.g. who is rising or falling and why."],
    "inkPairs": [                       // optional ink-pair table
      { "inks": ["Amber", "Sapphire"], "playRate": 16.2, "winRate": 51.8, "games": 29800 }
    ]
  },
  "decks": [
    {
      "name": "Elinor Aggro",                  // required
      "inks": ["Amber", "Emerald"],            // Amber, Amethyst, Emerald, Ruby, Sapphire, Steel
      "format": "Core Constructed",            // or "Infinity Constructed"
      "archetype": "Aggro",                    // Aggro, Midrange, Control, Combo, Tempo, Ramp...
      "tier": 1,                               // 1 = best
      "metaShare": 15.5,                       // percent of the field, a number
      "trend": "up",                           // up, down or steady
      "source": "https://...",                 // link to the list or the event
      "author": "Player or creator name",
      "summary": "One or two sentences on what the deck does.",
      "stats": {                               // optional, e.g. from duels.ink; percents as plain numbers
        "winRate": 54.3,
        "playRate": 12.1,                      // percent of games this deck shows up in
        "games": 8420,
        "winRateOnPlay": 56.1,                 // going first
        "winRateOnDraw": 52.4,                 // going second
        "winRateChange": 1.2,                  // points up (+) or down (-) since the last update
        "playRateChange": -0.5,
        "source": "duels.ink"
      },
      "strategy": {
        "gamePlan": "A few short paragraphs. Separate paragraphs with a blank line (\n\n).",
        "mulligan": "Which opening hands to keep.",
        "keyCards": ["Elinor - Renowned Diplomat", "Dale - Ready for His Shot"],
        "tips": ["One short tip per entry."],
        "matchups": [
          { "vs": "Zootopia Detectives", "outlook": "favored", "note": "Why, in a sentence.",
            "winRate": 56.2, "games": 1320 }       // winRate and games are optional
        ]
      },
      "cards": [                               // required: one string per card, "<count> <Name> - <Subtitle>"
        "4 Mickey Mouse - Best in Town",
        "4 Malicious, Mean, and Scary"
      ]
    }
  ]
}
```

Only `name` and `cards` are required; leave out anything you don't have.
`overview`, `stats` and matchup `winRate`/`games` are all optional: the source caption, the Ink pairs panel,
the stat tiles and the Win / Play rates in Meta Deck Standings appear only when the file has them. The
"meta right now" overview panel was removed on 2026-12-24; `overview.summary` and `overview.trends` are no longer shown.
`metaShare` (share of tournament fields) and `stats.playRate` (share of online games) are shown separately.
Card names must match the printed card: character name, a space-hyphen-space, then the subtitle
(actions, songs and items have no subtitle). Upper/lower case and punctuation don't matter.
The site picks the highest-rarity printing of each card for the PDF, and the person printing can change it.

## Set number, tournament window and duels.ink stats (added 2026-12-24)

These fields are optional and new. The page ignores fields it doesn't know, so they can sit in the file
before the page renders them. All rates are percents as plain numbers.

### `set` (on each deck)

The Lorcana set the deck belongs to, as a number. `14` is Set 14, Hyperia City, the current Core set.
When a new set comes out, decks from different sets can sit in the same file and be told apart by this.

```json
{ "name": "Amber/Sapphire Detectives", "set": 14, "inks": ["Amber", "Sapphire"] }
```

### `duelsInk` (on each deck)

Online stats from duels.ink for the archetype this deck maps to (Core BO1, Set 14 season).

```json
"duelsInk": {
  "archetype": "Amber/Emerald Circle of Life",
  "match": "exact",
  "games": 250493,
  "winRate": 51.81,
  "vsPairBaseline": 0.01,
  "url": "https://duels.ink/stats/core-bo1"
}
```

- `archetype`: duels.ink's name for the archetype, with its ink pair in front. For a `"pair"` match it is the ink pair.
- `match`: how well the duels.ink archetype fits this deck.
  - `"exact"`: the same deck.
  - `"close"`: the same family, or a shared pool. A short `note` explains it when needed, for example
    Amethyst/Steel Shere Khan, which shares the one Amethyst/Steel Midrange archetype.
  - `"pair"`: no archetype fits, so `games` and `winRate` are the whole color pair's numbers.
- `vsPairBaseline`: the archetype's win rate minus its color pair's baseline win rate, in points. `null` for pair matches.

### `duelsInk` (top level)

The whole online meta from duels.ink.

```json
"duelsInk": {
  "source": "https://duels.ink/stats/core-bo1",
  "queue": "Core BO1",
  "season": "Set 14",
  "fetchedAt": "2026-12-24T18:14:15-06:00",
  "overview": { "games": 1510461, "players": 17805, "avgTurns": 10, "avgGameLength": "7m 15s", "goingFirstWinRate": 57 },
  "colorPairs": [ { "inks": ["Amber", "Emerald"], "winRate": 51.02, "games": 490463, "metaShare": 16.24 } ],
  "archetypes": [
    { "name": "Emerald/Steel Midrange", "inks": ["Emerald", "Steel"], "decks": 21217, "games": 315521,
      "winRate": 53.5, "shareThisWeek": 13.63, "shareLastWeek": 12.2, "shareChange": 1.43 }
  ],
  "trends": {
    "week": "2026-12-20",
    "partial": true,
    "note": "Week of 2026-12-20 is partial ...",
    "risers": [ { "name": "Amber/Amethyst Midrange", "shareChange": 10.69, "winRate": 51.16 } ],
    "fallers": [ { "name": "Amethyst/Ruby Midrange", "shareChange": -2.37, "winRate": 50.83 } ]
  },
  "topDeck": {
    "deck": "Amber/Sapphire Detectives",
    "name": "Amber/Sapphire Detectives",
    "winRate": 52.61,
    "games": 281390,
    "minGames": 1000,
    "bestInto": [ { "name": "Emerald/Steel Midrange", "winRate": 0, "games": 0 } ],
    "worstInto": [ { "name": "Amber/Ruby Candle Control", "winRate": 0, "games": 0 } ]
  }
}
```

- `overview`, `colorPairs` and `archetypes` cover the Set 14 season. `archetypes` holds the top 15 by games.
- `shareThisWeek`, `shareLastWeek` and `shareChange` compare the weekly tables: the week starting `trends.week`
  against the week before. Shares are a percent of that week's games; `shareChange` is in percentage points.
- `trends.partial` is `true` when the latest week isn't finished yet. Say so on the page when it is.
- `topDeck` is about the **#1 deck in `decks`** (the first entry, the best meta deck) and must be refreshed whenever
  that deck changes. `deck` is its exact `name` in `decks`; `name` is the duels.ink archetype it maps to; `winRate`
  and `games` are that archetype's season numbers. `bestInto` and `worstInto` list other archetypes' win rates
  *into* it (best for them first / worst for them first), archetypes with at least `minGames` games in the
  matchup, mirror excluded, up to 5 each. The page shows the first of each under Meta Deck Standings, and hides
  the line if `deck` isn't the #1 deck. (This replaces the old `redPurple` block, which the page no longer reads.)
- This is separate from the older top-level `overview` above. The page reads `overview` for the source caption and Ink pairs, and `duelsInk` for the caption's
  player/turn/going-first numbers, the weekly risers and fallers, and the best-deck line under Meta Deck Standings (`topDeck`).

### `window` (top level)

The tournament window the ranking is built from.

```json
"window": {
  "start": "2026-11-15",
  "end": "2026-12-20",
  "events": 30,
  "rule": "Core only · DLC & CCQ any size, others 32+ players · DLC ×3, CCQ ×2",
  "setLegal": "2026-10-17"
}
```

`setLegal` is the date the current set's earliest Core event appears on Inkdecks. Only Core events count.
DLCs and CCQs count at any size, and other events need at least 32 players. Top-cut slots are weighted
DLC ×3, CCQ ×2, other ×1. The window is the last 30 qualifying events, and it never starts before the
current set became legal.

### Suggestions for the page

- Done: a "Set 14" badge on each deck from `set`.
- Done: decks whose `duelsInk.match` is `"close"` or `"pair"` show their win/play-rate pills and stat tiles with a
  dashed outline and "≈", a line on the deck page saying whose numbers they are (plus `duelsInk.note`), and "≈"
  next to the name in Meta Deck Standings. The numbers themselves still come from `stats`.
- Add a separate duels.ink meta section from the top-level `duelsInk`: the overview numbers, the color-pair
  table, the archetype table with weekly shares, the weekly risers and fallers, and best/worst into the #1 deck.
- Optionally show the `window` dates and rule near the "Updated" line.

## Prompt for the Grok bot

Paste this into Grok (or into the bot's instructions):

````text
Research the current Disney Lorcana competitive metagame using recent tournament results and
meta reports from the last 14 days. Pick the 6 to 10 most important decks in Core Constructed (and
optionally the top 3 in Infinity Constructed). For each deck use one real, recent 60-card list
that placed well, and credit the player and the event.

Reply with ONLY a JSON object, no other text and no code fences, in exactly this shape:

{
  "version": 1,
  "updated": "YYYY-MM-DD",
  "notes": "One sentence on where the data came from.",
  "overview": {
    "title": "The meta right now",
    "source": "duels.ink",
    "sourceUrl": "https://duels.ink/stats/core-bo1",
    "format": "Core Bo1",
    "period": "Mon DD–Mon DD",
    "games": 184230,
    "summary": "2-4 sentences on the state of the meta.",
    "trends": ["3-6 one-sentence trends"],
    "inkPairs": [{ "inks": ["Amber", "Sapphire"], "playRate": 16.2, "winRate": 51.8, "games": 29800 }]
  },
  "decks": [
    {
      "name": "Short deck name",
      "inks": ["Amber", "Emerald"],
      "format": "Core Constructed",
      "archetype": "Aggro | Midrange | Control | Combo | Tempo | Ramp",
      "tier": 1,
      "metaShare": 12.5,
      "trend": "up | down | steady",
      "source": "https link to the decklist or event results",
      "author": "Player name, Event name",
      "summary": "One or two sentences.",
      "stats": {
        "winRate": 54.3, "playRate": 12.1, "games": 8420,
        "winRateOnPlay": 56.1, "winRateOnDraw": 52.4,
        "winRateChange": 1.2, "playRateChange": -0.5, "source": "duels.ink"
      },
      "strategy": {
        "gamePlan": "2-3 short paragraphs separated by \n\n",
        "mulligan": "Which opening hands to keep.",
        "keyCards": ["Card Name - Subtitle"],
        "tips": ["3-5 short tips"],
        "matchups": [{ "vs": "Other deck name from this list", "outlook": "favored | even | unfavored", "note": "One sentence.", "winRate": 56.2, "games": 1320 }]
      },
      "cards": ["4 Card Name - Subtitle", "4 Song Name"]
    }
  ]
}

Rules:
- "cards" lists every card in the 60-card deck, one string each: the count, a space, then the
  exact printed card name. Characters and locations are "Name - Subtitle" (for example
  "4 Mickey Mouse - Best in Town"); actions, songs and items are just the name. Counts add up to 60.
- "inks" uses only Amber, Amethyst, Emerald, Ruby, Sapphire, Steel.
- "tier" is a number (1 is best). "metaShare" is a number without the % sign. Leave out any field
  you can't support with a source rather than guessing.
- Order decks from strongest to weakest.
- "overview", "stats" and matchup "winRate"/"games" come from duels.ink's statistics
  (https://duels.ink/), for the most recent period it shows. All rates are percents as plain
  numbers (54.3, not "54.3%"); "winRateChange" and "playRateChange" are the change in percentage
  points since the previous period (negative when falling). "trends" are short, plain sentences
  about what is rising, falling or over-performing. Leave out any stat duels.ink doesn't show.
- Fill "duelsInk.topDeck" (see the duelsInk section of META-DECKS.md) for the FIRST deck in "decks":
  its archetype's win rate and games, and the archetypes with the best and worst win rates into it.
  Don't add Red/Purple-specific comparisons.
- Apart from each deck's "source" link, don't name or link the sites you gathered data from (duels.ink, Dreamborn, Inkdecks,
  Lorcanahunter and so on) in any text the page shows: summaries, strategy, notes, author,
  trends. Write "online stats" or "community decks" instead, and leave out site rankings like
  "Popular #2". The site also strips these at load, but clean text reads better.
- The output must be valid JSON (double quotes, no comments, no trailing commas).
````


## Community picks (added 2026-12-24)

Optional top-level array `communityPicks`. These are popular duels.ink community decks that are not in the tournament-ranked `decks` list. The page shows them in their own **Community picks** section under the main Decks grid, with the same tile and deck page as a meta deck, plus a small "Community" tag and the likes and copies count.

They are not part of Meta Deck Standings, do not get rank numbers, and are not "Saved on this device" decks. A deck link opens them the same way as a shared deck, and the PDF button works.

Each entry uses the same shape as a deck in `decks`, plus:

- `title`: the community deck's own title on duels.ink. `name` is the archetype-style name shown on the site.
- `community`: facts from the duels.ink community lists. Include only the fields that exist.

```json
"community": {
  "likes": 10,
  "copies": 150,
  "lists": ["Most Liked #6"],
  "deckWinRate": 52.3,
  "deckGames": 440
}
```

- `lists` names the duels.ink community lists and the deck's rank there, for example "Trending #9".
- `deckWinRate` and `deckGames` are that list's own shared record, when duels.ink publishes it.
- `source` is the duels.ink deck URL. `author` is the duels.ink creator.
- `stats` and `duelsInk` follow the same rules as the Top 20. When no archetype matches, they use the deck's own shared stats, and `stats.source` says so. If the deck shares no stats either, they use the color-pair numbers with `duelsInk.match` set to "pair".
- Don't include a Red/Purple (Amethyst/Ruby) matchup or comparison: the page drops them.
