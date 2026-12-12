# DawaiSaathi (दवाई साथी)

Hindi-first medicine-strip helper for elderly people and the family members who look after them. Built for the AWS "Amplify Your Ideas" hackathon, Social Good category.

It only transcribes label information. It gives no medical advice. Every screen carries the pharmacist disclaimer.

## What it does
- Pick one of 3 sample strips (expired, expiring soon, OK — dates relative to today so the demo always works) or upload a strip photo.
- Review and edit every field before saving. Unknown fields stay empty. Nothing is invented.
- Today's schedule (सुबह / दोपहर / रात) with one-tap लिया / छूटा, a 7-day strip, and % of *recorded* doses taken (unrecorded doses are not counted — stated on screen).
- Expired/expiring-soon alert banner; medicines sorted most-urgent first; expired medicines cannot be marked लिया.
- Refill estimate (labelled, assumes 1 tablet per dose; unknown quantity shows nothing) in the card and caregiver share; quantity decrements on लिया so it stays current.
- Larger-text toggle for elderly eyes, persisted on the device.
- Expiry badges with text and colour. Expiry counts to the end of the expiry month.
- सुनिए reads the medicine aloud (Web Speech, hi-IN), with a message if the device has no voice.
- Caregiver summary in Hindi and English: copy it or open WhatsApp (`wa.me`).
- Data stays in `localStorage` (`dawaisaathi:v1`). No login. The app shell works offline after the first load (service worker in production builds).

## Run
```bash
npm install --legacy-peer-deps   # see note below
npm run dev
npm test
npm run build
```
Node 20.19+ or 22.12+.

Note: with npm 10.9.4 a plain `npm install` failed here with `Cannot read properties of null (reading 'edgesOut')`. `.npmrc` sets `legacy-peer-deps=true`, which avoided it.

## Photo reading (Azure Vision via server-side proxy)
`ocr-proxy/` is a dependency-free Lambda that holds `AZURE_VISION_API_KEY` +
`AZURE_VISION_ENDPOINT` in its own environment and calls Azure Vision Read
(Image Analysis 4.0). The browser only knows the proxy's public URL:
set `VITE_OCR_ENDPOINT=<Lambda Function URL>` at build time. The app POSTs
raw image bytes and expects JSON:
```json
{ "name": "...", "strength": "...", "expiryMonth": 8, "expiryYear": 2027,
  "doseTimes": ["morning"], "quantity": 10, "confidence": 0.75 }
```
The key must never be a `VITE_` variable (those ship in the browser bundle).
Missing/invalid fields become unknown; expiry is read only next to an
EXP/USE BY marker; confidence is capped at 0.75 so the confirm screen always
asks the user to check. Without the variable, or on any error, all fields are
unknown with confidence 0 and the user types them in. See `ocr-proxy/README.md`.

## Layout
- `src/lib/medicine.ts` pure logic: expiry, today's doses, adherence, share text.
- `src/lib/extract.ts` sample parser and OCR client. `src/lib/samples.ts` sample strips.
- `src/App.tsx`, `src/styles.css` UI. `src/sw.js` offline worker, emitted by `vite.config.ts`.
- `amplify.yml` Amplify Hosting build. `DEPLOY.md` steps for the owner. `ARTICLE.md`, `VIDEO_SCRIPT.md` submission material.

## Status
Not deployed. See `DEPLOY.md`.
