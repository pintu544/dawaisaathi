import { useEffect, useMemo, useRef, useState } from 'react';
import {
  adherence, buildShareText, daysUntilExpiry, dateKey, DISCLAIMER_EN, DISCLAIMER_HI, expiryStatus, formatExpiry,
  refillEstimate, SLOT_EN, SLOT_HI, SLOTS, sortByExpiry, speechText, todaysDoses, weeklyStrip,
  type DoseRecord, type DoseSlot, type DoseStatus, type Medicine,
} from './lib/medicine';
import { extractFromImage, extractFromSample, type ExtractResult } from './lib/extract';
import { SAMPLES } from './lib/samples';

const STORAGE_KEY = 'dawaisaathi:v1';

interface Stored { medicines: Medicine[]; records: DoseRecord[] }

function load(): Stored {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Stored>;
      return {
        medicines: Array.isArray(p.medicines) ? p.medicines : [],
        records: Array.isArray(p.records) ? p.records : [],
      };
    }
  } catch { /* ignore corrupt storage */ }
  return { medicines: [], records: [] };
}

interface Draft {
  name: string; strength: string; expiryMonth: string; expiryYear: string;
  doseTimes: DoseSlot[]; quantity: string; note: string;
}

function toDraft(r: ExtractResult): Draft {
  const f = r.fields;
  return {
    name: f.name ?? '', strength: f.strength ?? '',
    expiryMonth: f.expiryMonth?.toString() ?? '', expiryYear: f.expiryYear?.toString() ?? '',
    doseTimes: f.doseTimes ?? [], quantity: f.quantity?.toString() ?? '', note: '',
  };
}

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `m${Date.now()}${Math.random().toString(36).slice(2)}`);

const BADGE = {
  expired: { cls: 'badge-red', hi: 'एक्सपायर हो चुकी', en: 'Expired' },
  'expiring-soon': { cls: 'badge-amber', hi: 'जल्द एक्सपायर', en: 'Expiring soon' },
  ok: { cls: 'badge-green', hi: 'ठीक है', en: 'OK' },
} as const;

export default function App() {
  const [{ medicines, records }, setData] = useState<Stored>(load);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [extract, setExtract] = useState<ExtractResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [toast, setToast] = useState('');
  const [large, setLarge] = useState(() => { try { return localStorage.getItem('dawaisaathi:large') === '1'; } catch { return false; } });
  const fileRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const now = new Date();

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ medicines, records })); } catch { /* storage full/blocked */ }
  }, [medicines, records]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => { if (draft) formRef.current?.querySelector('input')?.focus(); }, [extract]);

  useEffect(() => {
    document.documentElement.style.fontSize = large ? '25px' : '20px';
    try { localStorage.setItem('dawaisaathi:large', large ? '1' : '0'); } catch { /* ignore */ }
  }, [large]);

  const doses = useMemo(() => todaysDoses(medicines, records, new Date()), [medicines, records]);
  const adh = adherence(records, now);
  const shareText = buildShareText(medicines, records, now);
  const strip = weeklyStrip(records, now);
  const sortedMeds = sortByExpiry(medicines, now);
  const expiredCount = medicines.filter((m) => expiryStatus(m, now) === 'expired').length;
  const soonCount = medicines.filter((m) => expiryStatus(m, now) === 'expiring-soon').length;

  function startDraft(r: ExtractResult) {
    setExtract(r);
    setDraft(toDraft(r));
    setFormError('');
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    const r = await extractFromImage(file);
    setBusy(false);
    startDraft(r);
    if (fileRef.current) fileRef.current.value = '';
  }

  function save() {
    if (!draft) return;
    const month = Number(draft.expiryMonth);
    const year = Number(draft.expiryYear);
    const qty = draft.quantity.trim() === '' ? 0 : Number(draft.quantity);
    if (!draft.name.trim()) return setFormError('दवा का नाम लिखें। / Enter the medicine name.');
    if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 2000 || year > 2100)
      return setFormError('एक्सपायरी महीना (1-12) और साल सही लिखें। / Enter a valid expiry month and year.');
    if (!Number.isInteger(qty) || qty < 0) return setFormError('गिनती सही लिखें। / Enter a valid quantity.');
    const med: Medicine = {
      id: newId(), name: draft.name.trim(), strength: draft.strength.trim(),
      expiryMonth: month, expiryYear: year, doseTimes: SLOTS.filter((s) => draft.doseTimes.includes(s)),
      quantity: qty, note: draft.note.trim(),
    };
    setData((d) => ({ ...d, medicines: [...d.medicines, med] }));
    setDraft(null); setExtract(null);
    setToast('दवा सेव हो गई। / Medicine saved.');
  }

  function mark(medicineId: string, slot: DoseSlot, status: DoseStatus) {
    const date = dateKey(new Date());
    setData((d) => {
      const prev = d.records.find((r) => r.medicineId === medicineId && r.date === date && r.slot === slot);
      // Keep refill estimate current: 1 tablet per taken dose.
      // Quantity 0 = unknown, never adjusted into an invented count.
      const delta = prev?.status === status ? 0 : status === 'taken' ? -1 : prev?.status === 'taken' ? 1 : 0;
      return {
        medicines: d.medicines.map((m) => m.id === medicineId && m.quantity > 0
          ? { ...m, quantity: Math.max(0, m.quantity + delta) } : m),
        records: [...d.records.filter((r) => !(r.medicineId === medicineId && r.date === date && r.slot === slot)),
          { medicineId, date, slot, status }],
      };
    });
  }

  function remove(m: Medicine) {
    if (!window.confirm(`${m.name} हटाएँ? / Delete ${m.name}?`)) return;
    setData((d) => ({
      medicines: d.medicines.filter((x) => x.id !== m.id),
      records: d.records.filter((r) => r.medicineId !== m.id),
    }));
  }

  function speak(m: Medicine) {
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      setToast('इस फ़ोन पर आवाज़ उपलब्ध नहीं है। नीचे लिखा पढ़ें। / Voice not available on this device.');
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(speechText(m, new Date()));
    u.lang = 'hi-IN';
    const hi = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('hi'));
    if (hi) u.voice = hi;
    else setToast('हिंदी आवाज़ नहीं मिली, डिफ़ॉल्ट आवाज़ चलेगी। / No Hindi voice found; using default.');
    window.speechSynthesis.speak(u);
  }

  async function copyShare() {
    try {
      await navigator.clipboard.writeText(shareText);
      setToast('कॉपी हो गया। / Copied.');
    } catch {
      setToast('कॉपी नहीं हो पाया। नीचे का लिखा हुआ चुनकर कॉपी करें। / Copy failed; select the text below.');
    }
  }

  const toggleSlot = (s: DoseSlot) =>
    setDraft((d) => d && ({ ...d, doseTimes: d.doseTimes.includes(s) ? d.doseTimes.filter((x) => x !== s) : [...d.doseTimes, s] }));
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setDraft((d) => d && ({ ...d, [k]: e.target.value }));

  const lowConf = extract && extract.needsManualEntry;

  return (
    <div className="app">
      <header className="top">
        <h1>दवाई साथी <span lang="en">DawaiSaathi</span></h1>
        <p>दवा की पट्टी पढ़ें, समय याद रखें, परिवार को बताएँ।</p>
        <button type="button" className="btn btn-large-toggle" aria-pressed={large} onClick={() => setLarge((v) => !v)}>
          {large ? 'अक्षर छोटे करें Smaller text' : 'अक्षर बड़े करें Larger text'}
        </button>
      </header>

      <div className="disclaimer" role="note">
        <strong>{DISCLAIMER_HI}</strong>
        <span lang="en">{DISCLAIMER_EN}</span>
      </div>

      {toast && <div className="toast" role="status" aria-live="polite">{toast}</div>}

      {(expiredCount > 0 || soonCount > 0) && (
        <div className="alert" role="alert">
          {expiredCount > 0 && <p>⛔ {expiredCount} दवा एक्सपायर हो चुकी है — इस्तेमाल न करें। <span lang="en">{expiredCount} expired — do not use.</span></p>}
          {soonCount > 0 && <p>⚠️ {soonCount} दवा जल्द एक्सपायर होगी। <span lang="en">{soonCount} expiring soon.</span></p>}
        </div>
      )}

      <section aria-labelledby="add-h">
        <h2 id="add-h">दवा जोड़ें <span lang="en">Add medicine</span></h2>
        {medicines.length === 0 && !draft && (
          <div className="empty">
            <p><strong>अभी कोई दवा नहीं है।</strong> नीचे से एक नमूना पट्टी चुनें या अपनी पट्टी की फ़ोटो डालें।</p>
            <p lang="en">No medicines yet. Pick a sample strip below or upload a photo.</p>
          </div>
        )}
        <div className="samples">
          {SAMPLES.map((s) => (
            <button key={s.id} type="button" className={`sample sample-${s.tone}`} onClick={() => startDraft(extractFromSample(s))}
              aria-label={`${s.title} ${s.hint} sample strip`}>
              <span className="sample-title">{s.title}</span>
              <span className="sample-hint">{s.hint}</span>
              <pre aria-hidden="true">{s.labelText}</pre>
            </button>
          ))}
        </div>
        <input ref={fileRef} id="photo" type="file" accept="image/*" capture="environment" hidden
          onChange={(e) => void onFile(e.target.files?.[0])} />
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => fileRef.current?.click()}
          aria-label="पट्टी की फ़ोटो डालें Upload strip photo">
          {busy ? 'पढ़ रहे हैं…' : '📷 पट्टी की फ़ोटो डालें'}
        </button>
      </section>

      {draft && (
        <form ref={formRef} className="card form" onSubmit={(e) => { e.preventDefault(); save(); }} aria-labelledby="confirm-h">
          <h2 id="confirm-h">जाँचें और सेव करें <span lang="en">Confirm &amp; edit</span></h2>
          {extract && (
            <p className={lowConf ? 'note note-warn' : 'note'} role="status">
              {extract.source === 'none'
                ? (extract.message ?? 'कुछ पढ़ा नहीं गया। कृपया खुद भरें।')
                : `पढ़ने का भरोसा: ${Math.round(extract.confidence * 100)}%. ${lowConf ? 'कुछ जानकारी खाली है, खुद भरें।' : 'सेव करने से पहले मिलान कर लें।'}`}
            </p>
          )}
          <label>दवा का नाम <span lang="en">Name</span>
            <input value={draft.name} onChange={set('name')} placeholder="पता नहीं / Unknown" required />
          </label>
          <label>मात्रा <span lang="en">Strength</span>
            <input value={draft.strength} onChange={set('strength')} placeholder="पता नहीं / Unknown" />
          </label>
          <div className="row">
            <label>एक्सपायरी महीना <span lang="en">MM</span>
              <input inputMode="numeric" value={draft.expiryMonth} onChange={set('expiryMonth')} placeholder="MM" maxLength={2} />
            </label>
            <label>साल <span lang="en">YYYY</span>
              <input inputMode="numeric" value={draft.expiryYear} onChange={set('expiryYear')} placeholder="YYYY" maxLength={4} />
            </label>
          </div>
          <fieldset>
            <legend>कब लेनी है <span lang="en">When</span></legend>
            <div className="chips">
              {SLOTS.map((s) => (
                <button key={s} type="button" className={`chip ${draft.doseTimes.includes(s) ? 'on' : ''}`}
                  aria-pressed={draft.doseTimes.includes(s)} onClick={() => toggleSlot(s)}>
                  {SLOT_HI[s]} <span lang="en">{SLOT_EN[s]}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <label>पट्टी में गोलियाँ <span lang="en">Quantity</span>
            <input inputMode="numeric" value={draft.quantity} onChange={set('quantity')} placeholder="0" />
          </label>
          <label>नोट <span lang="en">Note</span>
            <input value={draft.note} onChange={set('note')} placeholder="जैसे: डॉक्टर ने जो बताया" />
          </label>
          {formError && <p className="error" role="alert">{formError}</p>}
          <button type="submit" className="btn btn-primary">सेव करें Save</button>
          <button type="button" className="btn btn-ghost" onClick={() => { setDraft(null); setExtract(null); }}>रद्द करें Cancel</button>
        </form>
      )}

      <section aria-labelledby="today-h">
        <h2 id="today-h">आज की दवाइयाँ <span lang="en">Today</span></h2>
        <div className="card adh" aria-live="polite">
          {adh.percent === null ? (
            <p>अभी कोई रिकॉर्ड नहीं। नीचे “लिया” या “छूटा” दबाएँ। <span lang="en">No records yet.</span></p>
          ) : (
            <>
              <p className="adh-num"><strong>{adh.percent}%</strong> दर्ज खुराकों में से ली (7 दिन) <span lang="en">of recorded doses taken</span></p>
              <p className="small">बिना दर्ज खुराकें गिनी नहीं गईं। <span lang="en">Unrecorded doses are not counted.</span></p>
              <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={adh.percent}
                aria-label={`Adherence ${adh.percent}%`}><div style={{ width: `${adh.percent}%` }} /></div>
              <p className="small">{adh.taken} ली, {adh.missed} छूटी</p>
            </>
          )}
        </div>
        <div className="strip" aria-label="Last 7 days">
          {strip.map((d) => (
            <span key={d.date} role="img" aria-label={`${d.date}: ${d.taken} taken, ${d.missed} missed`}
              className={`strip-day ${d.missed > 0 ? 'strip-missed' : d.taken > 0 ? 'strip-taken' : 'strip-none'}`}
              title={`${d.date}: ${d.taken} taken, ${d.missed} missed`}>
              {d.taken > 0 && d.missed > 0 ? '✔✖' : d.missed > 0 ? '✖' : d.taken > 0 ? '✔' : '·'}
            </span>
          ))}
          <span className="small">पिछले 7 दिन <span lang="en">Last 7 days</span></span>
        </div>
        {doses.length === 0 ? (
          <p className="small">आज के लिए कोई दवा तय नहीं है।</p>
        ) : SLOTS.map((slot) => {
          const items = doses.filter((d) => d.slot === slot);
          if (!items.length) return null;
          return (
            <div key={slot} className="slot">
              <h3>{SLOT_HI[slot]} <span lang="en">{SLOT_EN[slot]}</span></h3>
              {items.map(({ medicine: m, status }) => {
                const exp = expiryStatus(m, now);
                return (
                  <div key={m.id} className={`card dose dose-${status}`}>
                    <div className="dose-name">
                      <strong>{m.name}</strong> {m.strength}
                      {exp === 'expired' && <span className="badge badge-red">एक्सपायर - न लें</span>}
                    </div>
                    {status !== 'pending' && (
                      <p className="state">{status === 'taken' ? '✔ लिया Taken' : '✖ छूटा Missed'}</p>
                    )}
                    <div className="btns">
                      <button type="button" className="btn btn-take" aria-pressed={status === 'taken'} disabled={exp === 'expired'}
                        aria-label={exp === 'expired' ? `${m.name} एक्सपायर है, न लें Expired, do not take` : `${m.name} ${SLOT_HI[slot]} लिया Taken`}
                        onClick={() => mark(m.id, slot, 'taken')}>{exp === 'expired' ? 'एक्सपायर - न लें' : 'लिया'}</button>
                      <button type="button" className="btn btn-miss" aria-pressed={status === 'missed'}
                        aria-label={`${m.name} ${SLOT_HI[slot]} छूटा Missed`} onClick={() => mark(m.id, slot, 'missed')}>छूटा</button>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </section>

      <section aria-labelledby="meds-h">
        <h2 id="meds-h">मेरी दवाइयाँ <span lang="en">My medicines</span></h2>
        {medicines.length === 0 && <p className="small">ऊपर से दवा जोड़ें।</p>}
        {sortedMeds.map((m) => {
          const st = expiryStatus(m, now);
          const days = daysUntilExpiry(m, now);
          const b = BADGE[st];
          return (
            <article key={m.id} className={`card med med-${st}`}>
              <h3>{m.name} <span className="strength">{m.strength}</span></h3>
              <span className={`badge ${b.cls}`}>{st === 'expired' ? '⛔' : st === 'expiring-soon' ? '⚠️' : '✔'} {b.hi} <span lang="en">{b.en}</span></span>
              <p>एक्सपायरी: <strong>{formatExpiry(m)}</strong>{' '}
                {st === 'expired' ? `(${-days} दिन पहले)` : `(${days} दिन बाकी)`}</p>
              <p>समय: {m.doseTimes.length ? m.doseTimes.map((s) => SLOT_HI[s]).join(', ') : 'तय नहीं'}
                {m.quantity > 0 ? ` · ${m.quantity} गोलियाँ` : ''}</p>
              {(() => { const r = refillEstimate(m); return r ? (
                <p className={r.low ? 'refill refill-low' : 'refill'}>
                  {r.low ? '⚠️ ' : ''}गोलियाँ अंदाज़न {r.daysLeft} दिन चलेंगी (1 गोली/समय मानकर)
                  <span lang="en"> Estimate {r.daysLeft} days left, assuming 1 tablet per dose.</span>
                </p>) : null; })()}
              {m.note && <p className="small">नोट: {m.note}</p>}
              <div className="btns">
                <button type="button" className="btn btn-secondary" onClick={() => speak(m)}
                  aria-label={`${m.name} सुनिए Listen`}>🔊 सुनिए</button>
                <button type="button" className="btn btn-danger" onClick={() => remove(m)}
                  aria-label={`${m.name} हटाएँ Delete`}>हटाएँ</button>
              </div>
            </article>
          );
        })}
      </section>

      <section aria-labelledby="share-h">
        <h2 id="share-h">परिवार को भेजें <span lang="en">Caregiver share</span></h2>
        <textarea readOnly value={shareText} rows={10} aria-label="Share text" />
        <div className="btns">
          <button type="button" className="btn btn-primary" onClick={() => void copyShare()}>कॉपी करें Copy</button>
          <a className="btn btn-whatsapp" href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
            target="_blank" rel="noopener noreferrer">WhatsApp पर भेजें</a>
        </div>
      </section>

      <footer>
        <p>{DISCLAIMER_HI}</p>
        <p lang="en">Data stays on this phone (localStorage). No login.</p>
      </footer>
    </div>
  );
}
