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
  "overview": {                        // optional: the "meta right now" panel, e.g. from duels.ink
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
`overview`, `stats` and matchup `winRate`/`games` are all optional: the overview panel, the stat tiles and the
Play rate / Win rate columns of the Deck standings table appear only when the file has them.
`metaShare` (share of tournament fields) and `stats.playRate` (share of online games) are shown separately.
Card names must match the printed card: character name, a space-hyphen-space, then the subtitle
(actions, songs and items have no subtitle). Upper/lower case and punctuation don't matter.
The site picks the highest-rarity printing of each card for the PDF, and the person printing can change it.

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
- The output must be valid JSON (double quotes, no comments, no trailing commas).
````
