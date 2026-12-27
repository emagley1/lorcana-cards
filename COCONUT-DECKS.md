# Coconut decks

The site's **Coconut decks** tab (between Meta decks and Card finder) reads one file:
[`data/coconut-decks.json`](data/coconut-decks.json). Replace that file and the page updates (GitHub Pages takes
a minute or two). Nothing else needs changing.

[Format Coconut](https://disneylorcana.com/en/news/2026/08/format-coconut/) is Lorcana's multiplayer format
(open beta since July 28, 2026). It is kept apart from Meta decks because the deck-building rules are different:

- 3 or 4 players. The first player to **25 lore** wins.
- Each deck is led by a **[Coconut] card**, picked in the Disney Lorcana companion app. There are 18, three per ink,
  each with its own ability. They are digital only during the beta, so they are not in `cards.json` and not printed.
- Up to **3 inks**, and one must match the Coconut card's ink.
- At least **60 cards**. **1 copy** of each card, except up to **4 copies** of the Lorcana card tied to the Coconut
  card (some Coconut cards allow 4 of another card too, such as Nick Wilde - Wily Fox with Pawpsicle).

## How to update it

The same three ways as [META-DECKS.md](META-DECKS.md):

1. **Paste it in by hand.** Open `data/coconut-decks.json` on github.com, tap the pencil, paste, **Commit changes**.
2. **Let the site pull it.** Put the bot's JSON at a public address and add it as the repository variable
   `COCONUT_DECKS_URL`. The *Update Coconut decks* workflow downloads it every morning at 13:15 UTC.
3. **Have the bot commit it** with `PUT /repos/emagley1/lorcana-cards/contents/data/coconut-decks.json`.

A check runs on every change. To run it yourself: `node tools/check-coconut-decks.mjs path/to/file.json`.
It fails only on broken JSON or a deck with no `name` or `cards`. Rule breaks (fewer than 60 cards, extra copies,
too many inks) and card names it can't find are warnings, and the deck page shows a "Format check" note.

## Format

```jsonc
{
  "version": 1,
  "format": "Coconut",
  "updated": "2026-12-24",               // date the data was gathered, YYYY-MM-DD
  "notes": "Optional sentence shown under the Updated stamp.",
  "sources": [                            // optional: shown as links under the decks
    { "name": "Dreamborn", "url": "https://dreamborn.ink/decks" }
  ],
  "leaders": [                            // optional: Coconut card info kept for deck pages; no longer shown as a table
    {
      "name": "Nick Wilde - Wily Fox",    // the Lorcana card the Coconut card is tied to
      "ink": "Emerald",
      "ability": "The Coconut card's ability text.",
      "decks": 120,                       // decks seen with this leader
      "playRate": 9.5,                    // percent of Coconut decks or games
      "winRate": 27.1,                    // percent of games won (about 25% is average in 4-player games)
      "games": 3400
    }
  ],
  "inkCombos": [                          // optional: the "Ink combos" grid, sorted by play rate on the page
    {
      "inks": ["Amethyst", "Emerald", "Steel"],  // 3 inks (2-ink combos too, if duels.ink lists them)
      "playRate": 9.87,                   // percent of Coconut seats that used this combo
      "winRate": 27.15,                   // percent of games won (about 27.5% is average in 3–4 player games)
      "games": 652                        // seats that used this combo
    }
  ],
  "decks": [
    {
      "name": "Nick Wilde Pawpsicle Value",     // required
      "coconut": {                              // the deck's Coconut card
        "name": "Nick Wilde - Wily Fox",
        "ink": "Emerald",
        "ability": "The Coconut card's ability text.",
        "extraCopies": ["Pawpsicle"]            // other cards this Coconut allows 4 of, if any
      },
      "inks": ["Emerald", "Amber", "Steel"],    // up to 3; one matches the Coconut card
      "archetype": "Value",                     // Aggro, Midrange, Control, Combo, Value, Ramp...
      "tier": 1,                                // 1 = best
      "trend": "up",                            // up, down or steady
      "source": "https://...",                  // link to the list or the event
      "author": "Player or creator name",
      "summary": "One or two sentences on what the deck does.",
      "stats": {                              // optional: the leader's duels.ink Coconut stats, shown in Coconut Deck Standings
        "winRate": 31.5,                       // leader's all-time seat win %
        "playRate": 6.2,                      // leader's all-time share of seats, %
        "metaShare": 4.0,                     // leader's share of all Coconut decks built on duels.ink, % (its decks / total decks)
        "games": 900,
        "winRateChange": 1.2,                 // last 30 days vs all-time, in points; left out if the leader has under 10 games in 30d
        "playRateChange": -0.4,               // last 30 days vs all-time, in points; left out if the leader has under 10 games in 30d
        "source": "duels.ink (leader)"
      },
      "strategy": {
        "gamePlan": "A few short paragraphs. Separate paragraphs with a blank line (\n\n).",
        "mulligan": "Which opening hands to keep.",
        "politics": "How to play the table: who to pressure, when to stay quiet, how not to become the target.",
        "keyCards": ["Nick Wilde - Wily Fox", "Pawpsicle"],
        "tips": ["One short tip per entry."],
        "matchups": [{ "vs": "Another Coconut deck", "outlook": "favored", "note": "Why, in a sentence." }]
      },
      "cards": [                                // required: "<count> <Name> - <Subtitle>", including the Coconut's character
        "4 Nick Wilde - Wily Fox",
        "4 Pawpsicle",
        "1 Judy Hopps - Optimistic Officer"
      ]
    }
  ]
}
```

The Coconut tab no longer shows the "How Coconut works" rules box or the "Coconut cards" leaders table. In their place it shows a collapsible **Ink combos** grid built like the Meta tab's Ink pairs, from `inkCombos` (all-time duels.ink Coconut stats, `https://duels.ink/api/stats/coconut?window=all`, summed across leaders). The win-rate bar and colors are centered on the ~27.5% average seat win rate, not 50%. `leaders` stays in the file for deck pages but is not displayed as a table. Below it, a collapsible **Coconut Deck Standings** list, built like Meta Deck Standings, shows each deck's rank, inks, name, leader, tier and games, with WIN, PLAY and META from `stats` (`winRate`, `playRate`, `metaShare`, with `winRateChange` / `playRateChange` as ▲▼). Its win bars are centered on the ~27.5% average seat win rate.

Only `name` and `cards` are required; leave out anything you don't have. Panels appear only when the file has their data.
Card names follow the same rules as Meta decks: character name, space-hyphen-space, subtitle; actions, songs and items
have no subtitle. Upper/lower case and punctuation don't matter. The site picks the highest-rarity printing of each
card for the PDF, and the person printing can change it.

## Prompt for the Grok bot

````text
Research the current Disney Lorcana Format Coconut (the multiplayer format led by a [Coconut] card,
first to 25 lore, up to 3 inks, 60+ cards, 1 copy of each card except up to 4 of the Coconut's
character). Use decklists, event results and community stats from the last 30 days. Pick the 6 to
12 most popular or best-performing Coconut decks. For each deck use one real, recent list and
credit the player or creator and where it came from.

Reply with ONLY a JSON object, no other text and no code fences, in exactly this shape:

{
  "version": 1,
  "format": "Coconut",
  "updated": "YYYY-MM-DD",
  "notes": "One sentence on where the data came from.",
  "sources": [{ "name": "Site name", "url": "https://..." }],
  "leaders": [
    { "name": "Character Name - Subtitle", "ink": "Emerald", "ability": "Coconut ability text",
      "decks": 120, "playRate": 9.5, "winRate": 27.1, "games": 3400 }
  ],
  "decks": [
    {
      "name": "Short deck name",
      "coconut": { "name": "Character Name - Subtitle", "ink": "Emerald", "ability": "Coconut ability text", "extraCopies": [] },
      "inks": ["Emerald", "Amber", "Steel"],
      "archetype": "Aggro | Midrange | Control | Combo | Value | Ramp",
      "tier": 1,
      "trend": "up | down | steady",
      "source": "https link to the decklist or event",
      "author": "Player name, Event or site",
      "summary": "One or two sentences.",
      "stats": { "winRate": 31.5, "playRate": 6.2, "games": 900, "source": "Site name" },
      "strategy": {
        "gamePlan": "2-3 short paragraphs separated by \n\n",
        "mulligan": "Which opening hands to keep.",
        "politics": "How to handle a 3-4 player table with this deck.",
        "keyCards": ["Card Name - Subtitle"],
        "tips": ["3-5 short tips"],
        "matchups": [{ "vs": "Other deck name from this list", "outlook": "favored | even | unfavored", "note": "One sentence." }]
      },
      "cards": ["4 Character Name - Subtitle", "1 Card Name - Subtitle", "1 Song Name"]
    }
  ]
}

Rules:
- Apart from each deck's "source" link, don't name or link the sites you gathered data from (duels.ink, Dreamborn, Inkdecks,
  Lorcanahunter and so on) in any text the page shows: summaries, strategy, notes, author,
  trends. Write "online stats" or "community decks" instead, and leave out site rankings like
  "Popular #2". The site also strips these at load, but clean text reads better.
- "cards" lists every card in the deck, one string each: the count, a space, then the exact printed
  card name. Characters and locations are "Name - Subtitle"; actions, songs and items are just the
  name. Include the Coconut's own character (up to 4 copies). Every other card is 1 copy, unless the
  Coconut card allows more (list those in "coconut.extraCopies"). Counts add up to at least 60.
- "inks" uses only Amber, Amethyst, Emerald, Ruby, Sapphire, Steel: at most 3, one matching "coconut.ink".
- "leaders" covers the Coconut cards you have data for, most played first.
- All rates are percents as plain numbers (27.1, not "27.1%"). In multiplayer about 25% is an average win rate.
- Leave out any field you can't support with a source rather than guessing.
- Order decks from strongest to weakest.
- The output must be valid JSON (double quotes, no comments, no trailing commas).
````
