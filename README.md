# Who's at the Table?

A voice party game for friends around one screen. A guest walks through the door and sits at the table. Your team works out where they're from and reads their line the way they'd say it. If the guest understands you, they thank you and leave happy. Each guest gives you three tries.

## How it works

- **The scene** (`src/game/Game.tsx`, `src/game/game.css`) is one 1280×720 room scaled to fit. On phones it crops to the door and table. The door opening, walking, sitting, replying and leaving are all CSS transitions driven by a small phase machine.
- **Guests** (`src/game/guests.ts`, `src/game/GuestArt.tsx`) come in six varieties, each drawn as SVG with its own line, thank-you, confused reply and goodbye. To add a guest, add an entry plus a look and headwear in `GuestArt.tsx`.
- **The judge runs on the server** (`src/app/api/judge/route.ts`, `src/server/judge.ts`). The browser only records the mic (16 kHz, stopping when you go quiet) and POSTs the raw audio. Players download no models, and the browser's own speech-recognition download is never triggered. Both models run on onnxruntime-web's WebAssembly build inside Node, which keeps the function at about 190 MB, under Vercel's 250 MB limit.
  - **Accent**: [CommonAccent ECAPA](https://huggingface.co/Jzuluaga/accent-id-commonaccent_ecapa) (MIT), exported to ONNX (`models/accent.onnx`), plus a logistic-regression head (`models/accent-head.json`) over 7 accents: Indian, Nigerian, Scottish, Arabic, American, Aussie and English. The guest's accent needs ≥ 35%. On unseen speakers the right accent passes about 76% of the time per try, and a wrong one about 5%. The weakest pair is Nigerian versus Arabic.
  - **Words**: Whisper base.en (int8, `models/whisper/`) transcribes the attempt, and at least 60% of the line has to match (`src/game/judge.ts`).
  - One attempt takes about 4–5 s of CPU. `GET /api/judge` warms the models, and the game calls it when you open the door.
- **The fun layer**: a drumroll and Accent-o-meter while the guest thinks, guests roasting the accent you actually sounded like, a "Hear yourself" playback, first-try streak bonuses, confetti, synthesized sound effects (`src/game/sfx.ts`, no audio files) and an end-of-game rank.
- A first try is worth 100 points, a second 70, a third 40, plus 50 per streak level.
- Guests speak their replies aloud with a matching regional voice if the device has one.

### Retraining the accent head

`tools/accent/` has the scripts used: ONNX export (`export.py`, which the server uses in fp32 because int8 convolutions are 4× slower in WebAssembly), data fetchers and feature extraction. The head was trained on the Speech Accent Archive (**non-commercial licence**), the English Accent DataSet (VCTK/EDACC) and Nigerian Accented English (Common Voice). **Before running ads, retrain the head without the Speech Accent Archive.**

## Run

```bash
npm install
npm run dev        # http://localhost:3000, add ?speed=6 to fast-forward animations
npm run build && npm start
```

## Deploy

Import the repo on [Vercel](https://vercel.com/new). No settings are needed. The judge function needs about 1 GB of memory, and Vercel's default is fine. The mic needs HTTPS, which Vercel provides. Add `?guests=paaji,dolly` to the URL to pick the guests (handy for demos).

## Ads

Set `NEXT_PUBLIC_ADSENSE_CLIENT` (ca-pub-…) and `NEXT_PUBLIC_ADSENSE_SLOT` in Vercel's environment variables. A responsive banner then appears under the game. With neither set, no ad code loads.

## Tests

```bash
npm run build && npx next start -p 3000 &
node tests/e2e.mjs http://localhost:3000 /tmp/shots
```

The e2e test feeds real accented recordings into Chrome as the microphone (`--use-file-for-fake-audio-capture`), and the server judges them for real. The clips read a different paragraph, so the test swaps the server's transcript for the guest's line to isolate the accent. It checks that each speaker passes their own guest and fails other guests. Put held-out 16 kHz clips named `indian.wav`, `us.wav`, `scotland.wav`, `australia.wav`, `african.wav` and `arabic.wav` in `tests/audio/`. They aren't committed for licensing reasons.
