# Who's at the Table?

A voice party game for friends around one screen. A guest walks through the door and sits at the table. Your team works out where they're from and reads their line the way they'd say it. If the guest understands you, they thank you and leave happy. Each guest gives you three tries.

## How it works

- **The scene** (`src/game/Game.tsx`, `src/game/game.css`) is one 1280×720 room scaled to fit. On phones it crops to the door and table. The door opening, walking, sitting, replying and leaving are all CSS transitions driven by a small phase machine.
- **Guests** (`src/game/guests.ts`, `src/game/GuestArt.tsx`) come in six varieties, each drawn as SVG with its own line, thank-you, confused reply and goodbye. To add a guest, add an entry plus a look and headwear in `GuestArt.tsx`.
- **The accent judge** (`src/game/accent.ts`) runs entirely in the browser, so no audio is uploaded. It records the mic at 16 kHz and stops when you go quiet. It then runs [CommonAccent ECAPA](https://huggingface.co/Jzuluaga/accent-id-commonaccent_ecapa) (MIT), exported to int8 ONNX (`public/models/accent.int8.onnx`, 21 MB, cached), through onnxruntime-web. A small logistic-regression head (`public/models/accent-head.json`) turns that into 7 accents: Indian, Nigerian, Scottish, Arabic, American, Aussie and English. The guest's accent needs ≥ 35% to pass.
  - On speakers it never saw, the right accent passes about 75% of the time per try, and a wrong accent about 5%. The weakest pair is Indian versus Arabic.
- **The words check** (`src/game/judge.ts`): the browser's speech-to-text has to hear at least 60% of the line, so you can't just mumble in an accent. It's skipped on browsers without speech-to-text.
- A first try is worth 100 points, a second 70, a third 40.
- Guests speak their replies aloud with a matching regional voice if the device has one.

### Retraining the accent head

`tools/accent/` has the scripts used: ONNX export (`export.py`), data fetchers and feature extraction. The head was trained on the Speech Accent Archive (**non-commercial licence**), the English Accent DataSet (VCTK/EDACC) and Nigerian Accented English (Common Voice). **Before running ads, retrain the head without the Speech Accent Archive.**

## Run

```bash
npm install
npm run dev        # http://localhost:3000, add ?speed=6 to fast-forward animations
npm run build && npm start
```

## Deploy

Import the repo on [Vercel](https://vercel.com/new). No settings are needed. The mic needs HTTPS, which Vercel provides. Add `?guests=paaji,dolly` to the URL to pick the guests (handy for demos).

## Ads

Set `NEXT_PUBLIC_ADSENSE_CLIENT` (ca-pub-…) and `NEXT_PUBLIC_ADSENSE_SLOT` in Vercel's environment variables. A responsive banner then appears under the game. With neither set, no ad code loads.

## Tests

```bash
npm run build && npx next start -p 3000 &
node tests/e2e.mjs http://localhost:3000 /tmp/shots
```

The e2e test feeds real accented recordings into Chrome as the microphone (`--use-file-for-fake-audio-capture`). It checks that each speaker passes their own guest and fails other guests. Put held-out 16 kHz clips named `indian.wav`, `us.wav`, `scotland.wav`, `australia.wav`, `african.wav` and `arabic.wav` in `tests/audio/`. They aren't committed for licensing reasons.
