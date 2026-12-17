# OCR proxy (Azure Vision, key server-side only)

The browser must never hold the Azure Vision key. This Lambda is the only
place it lives.

```
Browser ──raw image bytes──▶ Lambda Function URL ──Ocp-Apim-Subscription-Key──▶ Azure Vision Read
        ◀── fields JSON ────  (AZURE_VISION_API_KEY + AZURE_VISION_ENDPOINT env)
```

## Deploy (after the maintainer approval; needs AWS account unblocked)
1. Lambda console → Create function → Node.js 20 → paste `handler.mjs`
   (handler `handler.handler`), or zip this folder and upload.
   Amplify Gen 2 alternative: `amplify/functions/ocr/` with the same code —
   not added here because this repo is static Amplify Hosting and a Gen 2
   backend changes the whole deploy; the standalone Function URL keeps the
   submitted static app untouched.
2. Function environment variables (server-side only):
   - `AZURE_VISION_API_KEY` — from Doppler `muse/dev` (same name). Never a `VITE_` variable.
   - `AZURE_VISION_ENDPOINT` — `https://<resource>.cognitiveservices.azure.com`
     (Azure portal → Vision resource → Keys and Endpoint). **Not in Doppler yet — the maintainer to add.**
3. Enable Function URL (auth: NONE, CORS POST from the Amplify origin).
   Abuse guard: the 4 MB cap + Azure F0/S1 quota; tighten CORS origin to the
   live Amplify URL once known.
4. Amplify Hosting env: `VITE_OCR_ENDPOINT=<Function URL>` (public URL, no key), redeploy.
5. Verify: upload a real strip photo → confirm screen pre-filled, unknown
   fields empty, nothing saved until Confirm. Also test with the proxy down:
   app must fall back to manual entry.

## Contract
- `POST` raw image bytes, `Content-Type: image/jpeg|png|webp|bmp|gif|tiff`, ≤ 4 MB.
- `200` → `{name, strength, expiryMonth, expiryYear, doseTimes, quantity, confidence}`;
  unread fields are `null`; confidence capped at 0.75 so the app always asks
  the user to check. Expiry is read only next to an EXP/USE BY marker (a bare
  date could be MFG). No medical advice, transcription only.
- Errors are generic (`503` unconfigured, `415` type, `413` size, `502`
  upstream) and never echo the key or Azure's response body.
