import { describe, expect, it } from 'vitest';
import { fieldsFromLines, handler, resultFromAzure } from './handler.mjs';

const azure = (lines, conf = 0.95) => ({
  readResult: { blocks: [{ lines: lines.map((text) => ({ text, words: [{ text, confidence: conf }] })) }] },
});

describe('OCR field extraction (never invent)', () => {
  it('reads explicit fields from a strip label', () => {
    const r = resultFromAzure(azure([
      'Paracetamol', '500 mg Tablets IP', '10 Tablets',
      'MFG 01/2026', 'EXP 08/2027', 'Dose 1-0-1', 'XYZ Pharma Ltd',
    ]));
    expect(r).toMatchObject({
      name: 'Paracetamol', strength: '500 mg', quantity: 10,
      expiryMonth: 8, expiryYear: 2027, doseTimes: ['morning', 'night'],
    });
    expect(r.confidence).toBeLessThan(0.8); // always manual-check
  });
  it('bare date without EXP marker is not expiry (could be MFG)', () => {
    const f = fieldsFromLines(['Cetirizine', '01/2026']);
    expect(f.expiryMonth).toBeNull();
    expect(f.expiryYear).toBeNull();
  });
  it('two-digit EXP year expands, garbage stays null', () => {
    expect(fieldsFromLines(['EXP 03/28'])).toMatchObject({ expiryMonth: 3, expiryYear: 2028 });
    expect(resultFromAzure(azure(['!!!', '12345']))).toMatchObject({ name: null, confidence: 0 });
    expect(resultFromAzure(null).confidence).toBe(0);
    expect(resultFromAzure({}).confidence).toBe(0);
  });
  it('manufacturer line is not taken as name', () => {
    expect(fieldsFromLines(['ABC Laboratories Ltd', 'EXP 01/2028']).name).toBeNull();
  });
});

describe('OCR proxy handler (key stays server-side)', () => {
  const env = { AZURE_VISION_API_KEY: 'test-key-not-real', AZURE_VISION_ENDPOINT: 'https://example.cognitiveservices.azure.com/' };
  const event = {
    requestContext: { http: { method: 'POST' } },
    headers: { 'content-type': 'image/jpeg' },
    body: Buffer.from('fakejpeg').toString('base64'),
    isBase64Encoded: true,
  };
  it('forwards bytes with key header, returns fields, key not in response', async () => {
    let seen;
    const fetchImpl = async (url, init) => {
      seen = { url, init };
      return { ok: true, json: async () => azure(['Paracetamol', 'EXP 08/2027']) };
    };
    const r = await handler(event, { env, fetchImpl });
    expect(r.statusCode).toBe(200);
    expect(JSON.parse(r.body).name).toBe('Paracetamol');
    expect(r.body).not.toContain('test-key-not-real');
    expect(seen.url).toContain('/computervision/imageanalysis:analyze?api-version=2024-02-01&features=read');
    expect(seen.init.headers['Ocp-Apim-Subscription-Key']).toBe('test-key-not-real');
  });
  it('unconfigured / wrong type / upstream error fail closed without leaking', async () => {
    expect((await handler(event, { env: {}, fetchImpl: fetch })).statusCode).toBe(503);
    const bad = { ...event, headers: { 'content-type': 'text/plain' } };
    expect((await handler(bad, { env, fetchImpl: fetch })).statusCode).toBe(415);
    const fail = async () => ({ ok: false, json: async () => ({ secret: 'test-key-not-real' }) });
    const r = await handler(event, { env, fetchImpl: fail });
    expect(r.statusCode).toBe(502);
    expect(r.body).not.toContain('test-key-not-real');
  });
});
