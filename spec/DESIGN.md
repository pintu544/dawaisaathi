# DawaiSaathi — DESIGN
Stack: Vite + React + TypeScript, static SPA (Amplify Hosting Gen2/Gen3 git deploy or manual dist upload). No backend required for demo; optional OCR endpoint via VITE_OCR_ENDPOINT.
State: React useState + localStorage (`dawaisaathi:v1`). Pure logic in src/lib/medicine.ts (testable): expiryStatus, daysUntilExpiry, todaysDoses, adherence, buildShareText, parseSample/extractMedicine abstraction in src/lib/extract.ts.
UI: single-column mobile-first (max 640px), warm cream background, deep teal + marigold accent (Indian pharmacy/trust palette, not generic SaaS blue), Devanagari-first headings, 20px base, 56px+ buttons, cards with 16px radius, status colors red/amber/green always paired with Hindi text label (never color-only). Sections: Header+disclaimer, Add (samples/upload), Confirm form, Today schedule + adherence ring/bar, My medicines (expiry badges, speak, delete), Caregiver share.
A11y: aria-labels Hindi+English, focus-visible rings, semantic buttons, prefers-reduced-motion respected (no essential animation).
Voice: speechSynthesis hi-IN, graceful fallback message if unavailable.
Files: src/App.tsx, src/lib/medicine.ts, src/lib/extract.ts, src/lib/samples.ts, src/styles.css, src/lib/medicine.test.ts, amplify.yml, index.html.
