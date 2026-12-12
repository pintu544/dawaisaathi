import { describe, expect, it } from 'vitest';
import {
  adherence, buildShareText, daysUntilExpiry, DISCLAIMER_HI, expiryStatus, todaysDoses,
  type DoseRecord, type Medicine,
} from './medicine';
import { getSamples } from './samples';
import { extractFromImage, extractFromSample, parseOcrResponse } from './extract';

const now = new Date(2027, 0, 10); // 10 Jan 2027
const med = (o: Partial<Medicine> = {}): Medicine => ({
  id: 'a', name: 'Metformin', strength: '500 mg', expiryMonth: 8, expiryYear: 2027,
  doseTimes: ['morning', 'night'], quantity: 10, note: '', ...o,
});

describe('expiry', () => {
  it('counts to end of expiry month', () => {
    expect(daysUntilExpiry({ expiryMonth: 1, expiryYear: 2027 }, now)).toBe(21);
    expect(daysUntilExpiry({ expiryMonth: 1, expiryYear: 2027 }, new Date(2027, 0, 31))).toBe(0);
  });
  it('classifies', () => {
    expect(expiryStatus({ expiryMonth: 9, expiryYear: 2026 }, now)).toBe('expired');
    expect(expiryStatus({ expiryMonth: 1, expiryYear: 2027 }, now)).toBe('expiring-soon');
    expect(expiryStatus({ expiryMonth: 1, expiryYear: 2027 }, new Date(2027, 1, 1))).toBe('expired');
    expect(expiryStatus({ expiryMonth: 8, expiryYear: 2027 }, now)).toBe('ok');
  });
});

describe('doses & adherence', () => {
  const recs: DoseRecord[] = [{ medicineId: 'a', date: '2027-01-10', slot: 'morning', status: 'taken' }];
  it('lists today doses with status', () => {
    const d = todaysDoses([med()], recs, now);
    expect(d.map((x) => [x.slot, x.status])).toEqual([['morning', 'taken'], ['night', 'pending']]);
  });
  it('null percent with no records', () => {
    expect(adherence([], now).percent).toBeNull();
  });
  it('computes percent within 7 days', () => {
    const r: DoseRecord[] = [
      ...recs,
      { medicineId: 'a', date: '2027-01-09', slot: 'night', status: 'missed' },
      { medicineId: 'a', date: '2026-12-01', slot: 'night', status: 'missed' }, // outside window
    ];
    expect(adherence(r, now)).toEqual({ taken: 1, missed: 1, percent: 50 });
  });
});

describe('share text', () => {
  it('has warnings, adherence and disclaimer', () => {
    const meds = [
      med({ id: 'e', name: 'Paracetamol', expiryMonth: 9, expiryYear: 2026 }),
      med({ id: 's', name: 'Amlodipine', expiryMonth: 1, expiryYear: 2027 }),
    ];
    const t = buildShareText(meds, [{ medicineId: 'e', date: '2027-01-10', slot: 'morning', status: 'taken' }], now);
    expect(t).toContain('EXPIRED');
    expect(t).toContain('Expiring soon');
    expect(t).toContain('100%');
    expect(t).toContain(DISCLAIMER_HI);
    expect(t).toContain('pharmacist');
  });
  it('says no records when empty', () => {
    expect(buildShareText([med()], [], now)).toContain('no records yet');
  });
});

describe('extraction', () => {
  it('parses the three samples', () => {
    const fixedNow = new Date(2026, 11, 12);
    const r = getSamples(fixedNow).map(extractFromSample);
    expect(r.map((x) => [x.fields.expiryMonth, x.fields.expiryYear])).toEqual([[9, 2026], [12, 2026], [8, 2027]]);
    expect(r.map((x) => expiryStatus({ expiryMonth: x.fields.expiryMonth!, expiryYear: x.fields.expiryYear! }, fixedNow)))
      .toEqual(['expired', 'expiring-soon', 'ok']);
    expect(r[2].fields.doseTimes).toEqual(['morning', 'afternoon', 'night']);
    expect(r[0].fields.name).toBe('Paracetamol');
    expect(r[0].needsManualEntry).toBe(false);
  });
  it('does not invent fields from a partial label', () => {
    const r = extractFromSample({ labelText: 'Some Tablet' });
    expect(r.fields.expiryYear).toBeNull();
    expect(r.fields.doseTimes).toBeNull();
    expect(r.needsManualEntry).toBe(true);
  });
  it('image without endpoint: unknown, confidence 0', async () => {
    const r = await extractFromImage(new File(['x'], 'a.jpg'), undefined);
    expect(r.confidence).toBe(0);
    expect(r.needsManualEntry).toBe(true);
    expect(Object.values(r.fields).every((v) => v === null)).toBe(true);
  });
  it('image with failing endpoint: unknown', async () => {
    const f = (async () => { throw new Error('net'); }) as unknown as typeof fetch;
    const r = await extractFromImage(new File(['x'], 'a.jpg'), 'https://x.test', f);
    expect(r.confidence).toBe(0);
    expect(r.needsManualEntry).toBe(true);
  });
  it('image with endpoint: posts FormData and keeps only valid fields', async () => {
    let body: unknown;
    const f = (async (_u: string, init: RequestInit) => {
      body = init.body;
      return new Response(JSON.stringify({ name: 'Zinc', expiryMonth: 13, expiryYear: 2028, confidence: 0.9 }));
    }) as unknown as typeof fetch;
    const r = await extractFromImage(new File(['x'], 'a.jpg'), 'https://x.test', f);
    expect(body).toBeInstanceOf(FormData);
    expect(r.fields.name).toBe('Zinc');
    expect(r.fields.expiryMonth).toBeNull();
    expect(r.fields.strength).toBeNull();
    expect(r.needsManualEntry).toBe(true);
  });
  it('rejects garbage OCR payload', () => {
    expect(parseOcrResponse('nope').confidence).toBe(0);
  });
});
