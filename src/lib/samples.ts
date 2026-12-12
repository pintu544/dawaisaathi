import type { DoseSlot } from './medicine';

export interface SampleStrip {
  id: string;
  title: string;
  hint: string;
  tone: 'expired' | 'soon' | 'ok';
  labelText: string;
}

function mmYyyy(d: Date): string {
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}
function addMonths(now: Date, months: number): Date {
  return new Date(now.getFullYear(), now.getMonth() + months, 1);
}

/**
 * Sample expiry dates are relative to today so the demo always shows one
 * expired, one expiring-soon (this month, ≤30 days left) and one OK strip —
 * on the day the video is recorded and on judging day alike.
 */
export function getSamples(now: Date = new Date()): SampleStrip[] {
  const expired = mmYyyy(addMonths(now, -3));
  const soon = mmYyyy(now);
  const ok = mmYyyy(addMonths(now, 8));
  return [
    {
      id: 'sample-expired',
      title: 'पैरासिटामोल पट्टी',
      hint: `एक्सपायर (${expired})`,
      tone: 'expired',
      labelText: `Paracetamol Tablets IP\nStrength: 500 mg\nDose: 1-0-1\nQty: 10 tablets\nMFG ${mmYyyy(addMonths(now, -27))}  EXP ${expired}`,
    },
    {
      id: 'sample-soon',
      title: 'एम्लोडिपिन पट्टी',
      hint: `जल्द एक्सपायर (${soon})`,
      tone: 'soon',
      labelText: `Amlodipine Tablets IP\nStrength: 5 mg\nDose: 1-0-0\nQty: 15 tablets\nMFG ${mmYyyy(addMonths(now, -24))}  EXP ${soon}`,
    },
    {
      id: 'sample-ok',
      title: 'मेटफॉर्मिन पट्टी',
      hint: `ठीक है (${ok})`,
      tone: 'ok',
      labelText: `Metformin Hydrochloride Tablets IP\nStrength: 500 mg\nDose: 1-1-1\nQty: 20 tablets\nMFG ${mmYyyy(addMonths(now, -16))}  EXP ${ok}`,
    },
  ];
}

export const SAMPLES: SampleStrip[] = getSamples();

export const DOSE_ORDER: DoseSlot[] = ['morning', 'afternoon', 'night'];
