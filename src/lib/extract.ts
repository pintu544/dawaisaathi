import { SLOTS, type DoseSlot } from './medicine';
import type { SampleStrip } from './samples';

export interface Extracted {
  name: string | null;
  strength: string | null;
  expiryMonth: number | null;
  expiryYear: number | null;
  doseTimes: DoseSlot[] | null;
  quantity: number | null;
}

export interface ExtractResult {
  fields: Extracted;
  /** 0..1. 0 means nothing was read. */
  confidence: number;
  needsManualEntry: boolean;
  source: 'sample' | 'ocr' | 'none';
  message?: string;
}

export const emptyFields = (): Extracted => ({
  name: null, strength: null, expiryMonth: null, expiryYear: null, doseTimes: null, quantity: null,
});

export function unknownResult(message: string): ExtractResult {
  return { fields: emptyFields(), confidence: 0, needsManualEntry: true, source: 'none', message };
}

/** Parse the printed label text of a sample strip. Fields not found stay null. */
export function extractFromSample(sample: Pick<SampleStrip, 'labelText'>): ExtractResult {
  const text = sample.labelText;
  const fields = emptyFields();
  const first = text.split('\n')[0]?.trim();
  if (first) fields.name = first.replace(/\s+(Tablets?|Capsules?)\s+IP$/i, '').replace(/\s+IP$/i, '').trim() || null;
  fields.strength = text.match(/Strength:\s*(.+)/i)?.[1].trim() ?? null;
  const exp = text.match(/EXP\s*:?\s*(\d{1,2})\s*[/-]\s*(\d{4})/i);
  if (exp) {
    const m = Number(exp[1]);
    if (m >= 1 && m <= 12) { fields.expiryMonth = m; fields.expiryYear = Number(exp[2]); }
  }
  const dose = text.match(/Dose:\s*([01])-([01])-([01])/i);
  if (dose) fields.doseTimes = SLOTS.filter((_, i) => dose[i + 1] === '1');
  const qty = text.match(/Qty:\s*(\d+)/i);
  if (qty) fields.quantity = Number(qty[1]);

  const found = Object.values(fields).filter((v) => v !== null).length;
  return { fields, confidence: found / 6, needsManualEntry: found < 6, source: 'sample' };
}

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}
function int(v: unknown, min: number, max: number): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null;
}

/** Parse an OCR endpoint JSON body. Anything missing or invalid stays null; nothing is invented. */
export function parseOcrResponse(data: unknown): ExtractResult {
  if (typeof data !== 'object' || data === null) return unknownResult('OCR जवाब समझ नहीं आया। कृपया खुद भरें।');
  const d = data as Record<string, unknown>;
  const src = (typeof d.fields === 'object' && d.fields !== null ? d.fields : d) as Record<string, unknown>;
  const fields = emptyFields();
  fields.name = str(src.name);
  fields.strength = str(src.strength);
  fields.expiryMonth = int(src.expiryMonth, 1, 12);
  fields.expiryYear = int(src.expiryYear, 2000, 2100);
  if (fields.expiryMonth === null || fields.expiryYear === null) { fields.expiryMonth = null; fields.expiryYear = null; }
  if (Array.isArray(src.doseTimes)) {
    const slots = SLOTS.filter((s) => (src.doseTimes as unknown[]).includes(s));
    fields.doseTimes = slots.length ? slots : null;
  }
  fields.quantity = int(src.quantity, 1, 10000);
  const found = Object.values(fields).filter((v) => v !== null).length;
  const c = typeof d.confidence === 'number' && d.confidence >= 0 && d.confidence <= 1 ? d.confidence : 0;
  const confidence = found === 0 ? 0 : c;
  return { fields, confidence, needsManualEntry: found < 6 || confidence < 0.8, source: found === 0 ? 'none' : 'ocr' };
}

/**
 * Send the photo as raw bytes to VITE_OCR_ENDPOINT — the public URL of the
 * ocr-proxy Lambda, which holds the Azure Vision key server-side. The key
 * must never be a VITE_ variable (those ship in the browser bundle).
 * Without an endpoint or on any failure: all unknown, manual entry.
 */
export async function extractFromImage(
  file: File,
  endpoint: string | undefined = import.meta.env.VITE_OCR_ENDPOINT,
  fetchImpl: typeof fetch = fetch,
): Promise<ExtractResult> {
  if (!endpoint) {
    return unknownResult('फ़ोटो से पढ़ने की सुविधा चालू नहीं है। कृपया जानकारी खुद भरें।');
  }
  try {
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': file.type || 'image/jpeg' },
      body: file,
    });
    if (!res.ok) return unknownResult('फ़ोटो पढ़ी नहीं जा सकी। कृपया जानकारी खुद भरें।');
    return parseOcrResponse(await res.json());
  } catch {
    return unknownResult('फ़ोटो पढ़ी नहीं जा सकी। कृपया जानकारी खुद भरें।');
  }
}
