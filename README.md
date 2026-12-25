# Lorcana InkForge (web)

From deck list to tabletop. Explore cards. Discover decks. Print your favorites.

Static site: open index.html from any web server. No build step.

- data/cards.json: card list (same as the desktop app's app-data/cards.json)
- data/images/: 3,469 AVIF card images (~208 MB).
  To rebuild them, get them from the desktop installer: `7z x Lorcana-Card-Finder-Setup.exe`, then
  `7z x '$PLUGINSDIR/app-64.7z' 'resources/app-data/*'` and copy resources/app-data/images to data/images.
  (Or rerun lorcana-app/tools/prepare-data.js on the source zip.)
- vendor/: jsPDF 2.5.2 and JSZip 3.10.1, copied from npm.
- deck.js: "Deck to PDF". Paste a list like `4 Flash - Efficient Clerk`; each line picks the
  highest-rarity printing (Iconic > Enchanted > Promo > Epic > Legendary > Super Rare > Rare > Uncommon > Common;
  ties go to the newest set). PDF is 300 x 225 mm, 3x3 cards of 88 x 63 mm turned sideways, 3 mm gaps, R3 corners, grid centred.
- metadecks.js: the "Meta decks" tab, which is the home page (#cards opens the card finder tab). Shows an optional
  meta overview, ink-pair and deck-standings tables (play/win rates, e.g. from duels.ink), then the trending decks in data/meta-decks.json (format, update options and a
  ready-made Grok prompt in META-DECKS.md) plus decks saved on that device with "Save to Meta decks" in the
  deck window. Each deck shows its strategy and card list, a version menu for every card, and "Make PDF".
- coconut.js: the "Coconut decks" tab (#coconut), between Meta decks and Card finder, for the multiplayer Format Coconut.
  Reads data/coconut-decks.json (format, rules and a Grok prompt in COCONUT-DECKS.md; check with
  `node tools/check-coconut-decks.mjs`). Deck pages and Make PDF are shared with Meta decks. The Coconut leader cards
  are the "Format Coconut" promo set in cards.json; deck.js never picks them as a deck card's default printing.
- Cart downloads a zip of full-size JPEGs.

Local test: `cd lorcana-web && python3 -m http.server` then open http://localhost:8000.
