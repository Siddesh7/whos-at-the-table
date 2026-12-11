# Who's at the Table?

A voice party game for friends around one screen. A guest walks through the door and sits at the table. Your team works out where they're from and reads their line the way they'd say it. If the guest understands you, they thank you and leave happy. Each guest gives you three tries.

## How it works

- **The scene** (`src/game/Game.tsx`, `src/game/game.css`) is one 1280×720 room scaled to fit. On phones it crops to the door and table. The door opening, walking, sitting, replying and leaving are all CSS transitions driven by a small phase machine.
- **Guests** (`src/game/guests.ts`, `src/game/GuestArt.tsx`) come in six varieties, each drawn as SVG with its own line, thank-you, confused reply and goodbye. To add a guest, add an entry plus a look and headwear in `GuestArt.tsx`.
- **The judge** (`src/game/judge.ts`): the browser's speech recogniser listens *in the guest's locale* (en-IN, en-NG, en-GB, en-AU, en-US), and the score is how much of the line it understood, with fuzzy word matching. 70% passes. A first try is worth 100 points, a second 70, a third 40.
- **Speech** (`src/game/speech.ts`): uses the Web Speech API (Chrome, Edge, Safari). When it's hosted as a Claude artifact it uses the artifact's dictation instead. Guests speak their replies aloud with a matching regional voice if the device has one.

## Run

```bash
npm install
npm run dev        # http://localhost:3000, add ?speed=6 to fast-forward animations
npm run build && npm start
```

## Deploy

Import the repo on [Vercel](https://vercel.com/new). No settings are needed. The mic needs HTTPS, which Vercel provides.

## Ads

Set `NEXT_PUBLIC_ADSENSE_CLIENT` (ca-pub-…) and `NEXT_PUBLIC_ADSENSE_SLOT` in Vercel's environment variables. A responsive banner then appears under the game. With neither set, no ad code loads.

## Tests

```bash
npm run build && npx next start -p 3000 &
node tests/e2e.mjs http://localhost:3000 /tmp/shots   # plays a whole dinner with a fake mic
```

`npm run build:artifact` writes a single-file version to `artifact/dist/index.html`.
