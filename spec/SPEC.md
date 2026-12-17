# DawaiSaathi — SPEC
Event: AWS Amplify Your Ideas ($100k, Social Good category, due 15 Jan 2027 23:59 PST = 16 Jan 13:29 IST). Official: https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas
Scoring: 25% each innovation/originality, craft/execution, usefulness/impact, creativity/storytelling.

## Problem / audience (researched fit)
Elderly parents in Bihar/India manage multiple medicine strips with tiny English print, expiry dates in MM/YYYY, and dose timings told verbally by a pharmacist. Adult children live away (Mumbai etc.). Failure modes: expired strip reused, morning/evening dose swapped, missed dose invisible to caregiver, no Hindi explanation.
Audience constraints baked in: Hindi-first (Devanagari primary, English secondary), ≥20px base type, huge tap targets (≥56px), one primary action per screen, high contrast, no account/login, works offline after first load (localStorage), WhatsApp-style plain-text share (the channel families already use), voice readout for low-literacy users (Web Speech hi-IN), never medical advice — label transcription only + pharmacist disclaimer on every result.

## Product
1. Pick 1 of 3 realistic sample strips OR upload a strip photo.
2. Extraction: provider abstraction `extractMedicine()` — deterministic sample parser + optional OCR/LLM endpoint via `VITE_OCR_ENDPOINT` env (never invent: unknown fields stay "पता नहीं / Unknown", confidence shown, user confirms/edits before saving).
3. Confirm screen: name, strength, expiry (MM/YYYY), dose times (सुबह/दोपहर/रात chips), quantity.
4. Schedule: today's doses grouped, one-tap लिया (Taken) / छूटा (Missed), adherence % (7-day + today).
5. Expiry: expired = red banner, ≤30 days = amber warning, days-left computed.
6. Hindi voice: "सुनिए" button speaks name + timing + expiry in Hindi.
7. Caregiver share: copy/WhatsApp plain-text summary (medicines, expiry warnings, adherence).
8. Persistence: localStorage; sample seed optional; delete medicine.

## Measurable demo claim
3 sample strips → full schedule in <30 seconds; expiry alert fires on expired sample; adherence % updates live on Taken/Missed taps. All verifiable on the live URL without login or API key.

## Non-goals / safety
No diagnosis, no dosage recommendation, no drug-interaction advice, no substitution. Disclaimer: "यह सिर्फ़ लेबल की जानकारी है। दवा के बारे में डॉक्टर/फार्मासिस्ट से पूछें।" Extraction errors must be user-correctable before save.

## Acceptance
- vitest: expiry status/days, schedule generation, adherence %, share-text builder, sample extraction.
- `npm run build` + typecheck clean; static dist deployable to Amplify (amplify.yml).
- README, ARTICLE.md (500+ words), VIDEO_SCRIPT.md (<3 min), DEPLOY.md (exact the maintainer commands; no deploy done by agent).
