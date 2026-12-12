export type DoseSlot = 'morning' | 'afternoon' | 'night';
export type DoseStatus = 'taken' | 'missed';
export type ExpiryStatus = 'expired' | 'expiring-soon' | 'ok';

export interface Medicine {
  id: string;
  name: string;
  strength: string;
  expiryMonth: number; // 1-12
  expiryYear: number;
  doseTimes: DoseSlot[];
  quantity: number;
  note: string;
}

export interface DoseRecord {
  medicineId: string;
  date: string; // YYYY-MM-DD (local)
  slot: DoseSlot;
  status: DoseStatus;
}

export interface TodayDose {
  medicine: Medicine;
  slot: DoseSlot;
  status: DoseStatus | 'pending';
}

export const SLOTS: DoseSlot[] = ['morning', 'afternoon', 'night'];
export const SLOT_HI: Record<DoseSlot, string> = { morning: 'सुबह', afternoon: 'दोपहर', night: 'रात' };
export const SLOT_EN: Record<DoseSlot, string> = { morning: 'Morning', afternoon: 'Afternoon', night: 'Night' };
export const SOON_DAYS = 30;
export const DISCLAIMER_HI = 'यह सिर्फ़ लेबल की जानकारी है। दवा के बारे में डॉक्टर/फार्मासिस्ट से पूछें।';
export const DISCLAIMER_EN = 'This is label information only. Ask a doctor or pharmacist about your medicine.';

const DAY_MS = 86_400_000;

export function dateKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function dayNumber(y: number, m0: number, d: number): number {
  return Math.round(Date.UTC(y, m0, d) / DAY_MS);
}

/** Whole days from today (local date) to the last day of the expiry month. Negative = already expired. */
export function daysUntilExpiry(med: Pick<Medicine, 'expiryMonth' | 'expiryYear'>, now: Date = new Date()): number {
  const lastDay = new Date(med.expiryYear, med.expiryMonth, 0).getDate();
  return dayNumber(med.expiryYear, med.expiryMonth - 1, lastDay) - dayNumber(now.getFullYear(), now.getMonth(), now.getDate());
}

export function expiryStatus(med: Pick<Medicine, 'expiryMonth' | 'expiryYear'>, now: Date = new Date()): ExpiryStatus {
  const days = daysUntilExpiry(med, now);
  if (days < 0) return 'expired';
  if (days <= SOON_DAYS) return 'expiring-soon';
  return 'ok';
}

export function formatExpiry(med: Pick<Medicine, 'expiryMonth' | 'expiryYear'>): string {
  return `${String(med.expiryMonth).padStart(2, '0')}/${med.expiryYear}`;
}

export function todaysDoses(medicines: Medicine[], records: DoseRecord[], now: Date = new Date()): TodayDose[] {
  const today = dateKey(now);
  const out: TodayDose[] = [];
  for (const slot of SLOTS) {
    for (const medicine of medicines) {
      if (!medicine.doseTimes.includes(slot)) continue;
      const rec = records.find((r) => r.medicineId === medicine.id && r.date === today && r.slot === slot);
      out.push({ medicine, slot, status: rec ? rec.status : 'pending' });
    }
  }
  return out;
}

export interface Adherence {
  taken: number;
  missed: number;
  percent: number | null;
}

/** Share of recorded doses marked taken over the last `days` days (including today). No records => percent null. */
export function adherence(records: DoseRecord[], now: Date = new Date(), days = 7): Adherence {
  const end = dayNumber(now.getFullYear(), now.getMonth(), now.getDate());
  let taken = 0;
  let missed = 0;
  for (const r of records) {
    const [y, m, d] = r.date.split('-').map(Number);
    const age = end - dayNumber(y, m - 1, d);
    if (age < 0 || age >= days) continue;
    if (r.status === 'taken') taken++;
    else if (r.status === 'missed') missed++;
  }
  const total = taken + missed;
  return { taken, missed, percent: total === 0 ? null : Math.round((taken / total) * 100) };
}

export function buildShareText(medicines: Medicine[], records: DoseRecord[], now: Date = new Date()): string {
  const adh = adherence(records, now);
  const lines: string[] = ['*दवाई साथी / DawaiSaathi*', dateKey(now), ''];
  if (medicines.length === 0) {
    lines.push('अभी कोई दवा नहीं जोड़ी गई। / No medicines added yet.');
  }
  medicines.forEach((m, i) => {
    const slots = m.doseTimes.length
      ? m.doseTimes.map((s) => `${SLOT_HI[s]}/${SLOT_EN[s]}`).join(', ')
      : 'समय तय नहीं / no time set';
    lines.push(`${i + 1}. ${m.name}${m.strength ? ' ' + m.strength : ''} - ${slots}`);
    lines.push(`   एक्सपायरी / Expiry: ${formatExpiry(m)}`);
    const st = expiryStatus(m, now);
    if (st === 'expired') {
      lines.push('   ⚠️ एक्सपायर हो चुकी है, इस्तेमाल न करें / EXPIRED, do not use');
    } else if (st === 'expiring-soon') {
      lines.push(`   ⚠️ जल्द एक्सपायर (${daysUntilExpiry(m, now)} दिन) / Expiring soon (${daysUntilExpiry(m, now)} days)`);
    }
    const refill = refillEstimate(m);
    if (refill?.low) {
      lines.push(`   ⚠️ गोलियाँ जल्द खत्म हो सकती हैं (अंदाज़न ${refill.daysLeft} दिन, 1 गोली/समय मानकर) / Tablets may run out soon (estimate ${refill.daysLeft} days, assuming 1 tablet per dose)`);
    }
  });
  lines.push('');
  lines.push(
    adh.percent === null
      ? 'पिछले 7 दिन: अभी कोई रिकॉर्ड नहीं / Last 7 days: no records yet'
      : `पिछले 7 दिन दर्ज खुराकों में से ली: ${adh.percent}% (${adh.taken} ली, ${adh.missed} छूटी; बिना दर्ज खुराकें गिनी नहीं गईं) / Last 7 days: ${adh.percent}% of recorded doses taken (${adh.taken} taken, ${adh.missed} missed; unrecorded doses not counted)`,
  );
  lines.push('');
  lines.push(DISCLAIMER_HI);
  lines.push(DISCLAIMER_EN);
  return lines.join('\n');
}

export function speechText(m: Medicine, now: Date = new Date()): string {
  const slots = m.doseTimes.length ? m.doseTimes.map((s) => SLOT_HI[s]).join(', ') : 'समय तय नहीं';
  const st = expiryStatus(m, now);
  const exp = st === 'expired' ? 'यह दवा एक्सपायर हो चुकी है। इस्तेमाल न करें।' : st === 'expiring-soon' ? 'यह दवा जल्द एक्सपायर होगी।' : '';
  return `${m.name} ${m.strength}. खाने का समय: ${slots}. एक्सपायरी ${m.expiryMonth} महीना ${m.expiryYear}. ${exp} डॉक्टर या फार्मासिस्ट से पूछें।`;
}

export interface RefillEstimate { daysLeft: number; low: boolean }
export const REFILL_LOW_DAYS = 7;

/**
 * Estimate only: assumes 1 tablet per scheduled dose and that `quantity`
 * is the count left on the strip. Unknown quantity or no schedule => null,
 * never a guessed number.
 */
export function refillEstimate(med: Pick<Medicine, 'quantity' | 'doseTimes'>): RefillEstimate | null {
  if (!Number.isFinite(med.quantity) || med.quantity <= 0 || med.doseTimes.length === 0) return null;
  const daysLeft = Math.floor(med.quantity / med.doseTimes.length);
  return { daysLeft, low: daysLeft <= REFILL_LOW_DAYS };
}

export interface DayStrip { date: string; taken: number; missed: number }

/** Last 7 days oldest -> today, recorded doses only. */
export function weeklyStrip(records: DoseRecord[], now: Date = new Date()): DayStrip[] {
  const out: DayStrip[] = [];
  for (let age = 6; age >= 0; age--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - age);
    const key = dateKey(d);
    const day = records.filter((r) => r.date === key);
    out.push({
      date: key,
      taken: day.filter((r) => r.status === 'taken').length,
      missed: day.filter((r) => r.status === 'missed').length,
    });
  }
  return out;
}

/** Most urgent first: expired, then expiring soon, then OK; by days to expiry inside each group. */
export function sortByExpiry(medicines: Medicine[], now: Date = new Date()): Medicine[] {
  const rank: Record<ExpiryStatus, number> = { expired: 0, 'expiring-soon': 1, ok: 2 };
  return [...medicines].sort((a, b) =>
    rank[expiryStatus(a, now)] - rank[expiryStatus(b, now)] || daysUntilExpiry(a, now) - daysUntilExpiry(b, now));
}
