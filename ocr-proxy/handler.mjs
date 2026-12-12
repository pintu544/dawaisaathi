// DawaiSaathi OCR proxy — AWS Lambda (Function URL) / Amplify Function.
// The Azure Vision key lives ONLY in this function's environment
// (AZURE_VISION_API_KEY + AZURE_VISION_ENDPOINT). The browser never sees it;
// the frontend only knows this proxy's public URL (VITE_OCR_ENDPOINT).
//
// Request:  POST raw image bytes, Content-Type image/jpeg|png|webp|bmp|gif
// Response: { name, strength, expiryMonth, expiryYear, doseTimes, quantity, confidence }
// Any field not explicitly read from the label stays null. Nothing is invented.
// The app always shows a confirm-and-edit screen before saving.

const MAX_BYTES = 4 * 1024 * 1024; // stay under Lambda Function URL payload limits
const TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/bmp', 'image/gif', 'image/tiff']);

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json',
};

const reply = (statusCode, obj) => ({ statusCode, headers: CORS, body: JSON.stringify(obj) });
const empty = () => ({
  name: null, strength: null, expiryMonth: null, expiryYear: null,
  doseTimes: null, quantity: null, confidence: 0,
});

/** Flatten Azure Image Analysis 4.0 read result into text lines + mean word confidence. */
export function linesFromAzure(data) {
  const blocks = data?.readResult?.blocks ?? data?.read?.blocks ?? [];
  const lines = [];
  const confs = [];
  for (const b of blocks) {
    for (const l of b?.lines ?? []) {
      if (typeof l?.text === 'string' && l.text.trim()) lines.push(l.text.trim());
      for (const w of l?.words ?? []) {
        if (typeof w?.confidence === 'number') confs.push(w.confidence);
      }
    }
  }
  return { lines, wordConfidence: confs.length ? confs.reduce((a, c) => a + c, 0) / confs.length : null };
}

const NOT_NAME = /\b(exp|expiry|mfg|mfd|batch|lot|mrp|price|manufactured|marketed|pharma|laborator|pvt|ltd|limited|india|tablets?|capsules?|strip|keep|store|dosage|warning|schedule|rx|ip|usp|bp)\b/i;

/** Conservative field extraction from OCR lines. Only explicit patterns count. */
export function fieldsFromLines(lines) {
  const f = empty();
  const text = lines.join('\n');

  // Expiry: only when an EXP/USE BY marker is present (never a bare date,
  // which could be the manufacturing date).
  const exp = text.match(/(?:exp(?:iry)?|use\s*by|best\s*before)[^0-9]{0,16}(0?[1-9]|1[0-2])\s*[/\-.]\s*(20\d{2}|\d{2})\b/i);
  if (exp) {
    f.expiryMonth = Number(exp[1]);
    const y = Number(exp[2]);
    f.expiryYear = y < 100 ? 2000 + y : y;
  }

  const strength = text.match(/\b(\d+(?:\.\d+)?)\s*(mg|mcg|µg|g|ml|iu)\b/i);
  if (strength) f.strength = `${strength[1]} ${strength[2].toLowerCase()}`;

  const qty = text.match(/\b(\d{1,4})\s*(?:tablets?|capsules?|tabs?|caps?)\b/i);
  if (qty) f.quantity = Number(qty[1]);

  const dose = text.match(/\b([01])\s*[-–]\s*([01])\s*[-–]\s*([01])\b/);
  if (dose) {
    const slots = ['morning', 'afternoon', 'night'].filter((_, i) => dose[i + 1] === '1');
    if (slots.length) f.doseTimes = slots;
  } else {
    const slots = [];
    if (/सुबह|morning/i.test(text)) slots.push('morning');
    if (/दोपहर|afternoon|noon/i.test(text)) slots.push('afternoon');
    if (/रात|night|bedtime/i.test(text)) slots.push('night');
    if (slots.length) f.doseTimes = slots;
  }

  // Name: first plausible label line — letters, not a marker/manufacturer line.
  for (const line of lines) {
    const clean = line.replace(/\s+(tablets?|capsules?)\s*(ip|usp|bp)?$/i, '').trim();
    if (clean.length < 3 || clean.length > 60) continue;
    if (!/[A-Za-z]{3}/.test(clean)) continue;
    if (NOT_NAME.test(clean)) continue;
    if (/^\d/.test(clean)) continue;
    f.name = clean;
    break;
  }
  return f;
}

export function resultFromAzure(data) {
  const { lines, wordConfidence } = linesFromAzure(data);
  const f = fieldsFromLines(lines);
  const found = ['name', 'strength', 'expiryMonth', 'doseTimes', 'quantity']
    .filter((k) => f[k] !== null).length;
  if (found === 0) return empty();
  // Cap below 0.8 so the app always treats OCR as needs-manual-check.
  const base = wordConfidence ?? found / 5;
  f.confidence = Math.min(0.75, Math.round(base * 100) / 100);
  return f;
}

export async function handler(event, deps = {}) {
  const env = deps.env ?? process.env;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const method = event?.requestContext?.http?.method ?? event?.httpMethod ?? 'POST';
  if (method === 'OPTIONS') return reply(204, {});
  if (method !== 'POST') return reply(405, { error: 'POST only' });

  const key = env.AZURE_VISION_API_KEY;
  const endpoint = (env.AZURE_VISION_ENDPOINT ?? '').replace(/\/+$/, '');
  if (!key || !endpoint) return reply(503, { error: 'OCR not configured' });

  const type = (event.headers?.['content-type'] ?? event.headers?.['Content-Type'] ?? '')
    .split(';')[0].trim().toLowerCase();
  if (!TYPES.has(type)) return reply(415, { error: 'Send raw image bytes (jpeg/png/webp/bmp/gif/tiff)' });

  const body = event.isBase64Encoded
    ? Buffer.from(event.body ?? '', 'base64')
    : Buffer.from(event.body ?? '', 'utf8');
  if (!body.length) return reply(400, { error: 'Empty body' });
  if (body.length > MAX_BYTES) return reply(413, { error: 'Image too large (max 4 MB)' });

  try {
    const res = await fetchImpl(
      `${endpoint}/computervision/imageanalysis:analyze?api-version=2024-02-01&features=read`,
      {
        method: 'POST',
        headers: { 'Ocp-Apim-Subscription-Key': key, 'Content-Type': type },
        body,
      },
    );
    if (!res.ok) return reply(502, { error: 'OCR service error' }); // never echo upstream body/key
    return reply(200, resultFromAzure(await res.json()));
  } catch {
    return reply(502, { error: 'OCR service unreachable' });
  }
}
