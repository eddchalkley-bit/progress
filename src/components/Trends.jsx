import { useState } from 'react';
import { fmtMinutes } from '../lib/time.js';

// "Is this getting better?" One panel, one shared time axis. Crash days run as a pale band
// through every chart, so you can see what happened to sleep, HRV and symptoms around each one.
const RANGES = [{ n: 14, label: '2 weeks' }, { n: 30, label: '30 days' }, { n: 90, label: '3 months' }];
const W = 340, PAD = 4;

const avg = (xs) => { const v = xs.filter((x) => x != null); return v.length ? v.reduce((p, c) => p + c, 0) / v.length : null; };

// `tol`: a change smaller than this is "about the same" — otherwise 53% vs 52% steady days, or 7h 33m vs
// 7h 39m of sleep, gets an arrow and a verdict it doesn't deserve.
function Delta({ cur, prev, fmt, goodWhen, tol = 0 }) {
  if (cur == null) return <span className="tr-delta">not enough data yet</span>;
  if (prev == null) return <span className="tr-delta">{' '}</span>;
  const d = cur - prev;
  const same = Math.abs(d) < 1e-9 || Math.abs(d) < tol || fmt(cur) === fmt(prev);
  const good = goodWhen === 'down' ? d < 0 : d > 0;
  const cls = same ? '' : good ? 'good' : 'bad';
  const arrow = same ? '→' : d > 0 ? '↑' : '↓';
  return <span className={`tr-delta ${cls}`}>{arrow} {same ? 'same as before' : `${good ? 'better' : 'worse'} than before`}</span>;
}

// `target` is either one number (a flat line) or a per-day array (a stepped line), so each day
// can be drawn against the usual it was actually judged by. `band` shades a range around it.
function Strip({ title, note, days, flags, value, max, min = 0, tone, target, band, fmtVal, ticks, last, H = 78 }) {
  const n = days.length;
  const LAB = ticks ? 22 : 0;
  const x0 = PAD + LAB, span = W - PAD - x0;
  const slot = span / n;
  const bw = Math.max(2, Math.min(14, slot * 0.7));
  const top = 8, base = H - 8;
  const vals = days.map(value);
  const y = (v) => base - ((Math.min(max, Math.max(min, v)) - min) / (max - min)) * (base - top);
  const x = (i) => x0 + slot * i + slot / 2;
  const tAt = (i) => (Array.isArray(target) ? target[i] : target);
  // Stepped path through each day's target, broken where there isn't one.
  const path = (get) => {
    let d = '', open = false;
    for (let i = 0; i < n; i++) {
      const v = get(i);
      if (v == null) { open = false; continue; }
      const xa = x0 + slot * i, xb = xa + slot, yy = y(v);
      d += open ? `L${xa},${yy}L${xb},${yy}` : `M${xa},${yy}L${xb},${yy}`;
      open = true;
    }
    return d;
  };
  const bandPath = () => {
    if (!band) return '';
    let d = '';
    for (let i = 0; i < n; i++) {
      const t = tAt(i);
      if (t == null) continue;
      const lo = y(Math.max(min, t - band)), hi = y(Math.min(max, t + band));
      d += `M${x0 + slot * i},${hi}H${x0 + slot * (i + 1)}V${lo}H${x0 + slot * i}Z`;
    }
    return d;
  };
  return (
    <section className="card tr-strip">
      <div className="card-head"><h3>{title}</h3><span className="tr-last">{last}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title} over the last ${n} days. ${note}`}>
        {flags.map((f, i) => f ? <rect key={`c${i}`} className="tr-crash" x={x(i) - slot / 2} y={0} width={slot} height={H} /> : null)}
        {ticks && ticks.map((t) => (
          <g key={`t${t}`}>
            <line className="tr-grid" x1={x0} x2={W - PAD} y1={y(t)} y2={y(t)} />
            <text className="tr-tick" x={x0 - 5} y={y(t) + 3.5} textAnchor="end">{fmtVal ? fmtVal(t) : t}</text>
          </g>
        ))}
        {band && <path className="tr-band" d={bandPath()} />}
        <line className="tr-base" x1={x0} x2={W - PAD} y1={base} y2={base} />
        {vals.map((v, i) => v == null ? null : (
          <rect key={i} className={`tr-bar ${tone(v, i)}`} x={x(i) - bw / 2} y={y(v)} width={bw} height={Math.max(2.5, base - y(v))} rx={Math.min(3, bw / 2)} />
        ))}
        {target != null && <path className="tr-target" d={path(tAt)} fill="none" />}
      </svg>
      <p className="muted small tr-note">{note}</p>
    </section>
  );
}

export default function Trends({ a }) {
  const [range, setRange] = useState(30);
  const all = a.days;
  const total = all.length;
  const n = Math.min(range, total);
  const cur = all.slice(total - n);
  const prev = all.slice(Math.max(0, total - 2 * n), total - n);
  const flagsAll = a.crashes.flags;
  const curFlags = cur.map((_, i) => Boolean(flagsAll[total - n + i]));
  const prevFlags = prev.map((_, i) => Boolean(flagsAll[Math.max(0, total - 2 * n) + i]));
  const b = a.baseline;
  const enough = n >= 7;
  // Each day is judged against its own usual at the time (the calm-day baseline, crash days
  // left out), the same rule the crash detector and the 4-week blocks use. Falls back to
  // today's usual where a day has none.
  const sbAll = a.symBase || [];
  const usualAt = (idx) => sbAll[idx] ?? b.symptom;
  const curStart = total - n, prevStart = Math.max(0, total - 2 * n);
  const curUsual = cur.map((_, i) => usualAt(curStart + i));
  const prevUsual = prev.map((_, i) => usualAt(prevStart + i));

  const crashes = curFlags.filter(Boolean).length;
  // Separate crashes (runs of crash days) in the window, so "8 crash days" and "2 crashes" read as one fact.
  const episodes = curFlags.filter((f, i) => f && !curFlags[i - 1] && !curFlags[i - 2]).length;
  const crashesPrev = prev.length >= Math.min(n, 7) ? prevFlags.filter(Boolean).length : null;
  const sym = avg(cur.map((d) => d.symptom)), symPrev = avg(prev.map((d) => d.symptom));
  const sleep = avg(cur.map((d) => d.sleep_min)), sleepPrev = avg(prev.map((d) => d.sleep_min));
  const hrv = avg(cur.map((d) => d.hrv)), hrvPrev = avg(prev.map((d) => d.hrv));
  const steady = (ds, fl, us) => {
    const logged = ds.map((d, i) => ({ d, f: fl[i], u: us[i] })).filter((x) => x.d.symptom != null && x.u != null);
    return logged.length ? logged.filter((x) => !x.f && x.d.symptom <= x.u + 1).length / logged.length : null;
  };
  const st = steady(cur, curFlags, curUsual), stPrev = prev.length ? steady(prev, prevFlags, prevUsual) : null;
  // Symptom scale: zoom to the data instead of the full 0–10, so a 1–2 day isn't a sliver.
  const symPeak = Math.max(0, ...cur.map((d) => d.symptom ?? 0), ...curUsual.map((u) => (u ?? 0) + 1));
  const symMax = Math.min(10, Math.max(4, Math.ceil(symPeak + 0.5)));
  const symTicks = symMax <= 5 ? [0, 1, 2, 3, 4, 5].filter((t) => t <= symMax) : [0, 2, 4, 6, 8, 10].filter((t) => t <= symMax);
  const pct = (v) => (v == null ? '–' : `${Math.round(v * 100)}%`);

  if (total < 5) return null;
  const lastVal = (k, f) => { for (let i = cur.length - 1; i >= 0; i--) if (cur[i][k] != null) return f(cur[i][k]); return '–'; };

  return (
    <div className="trends">
      <div className="section-label">
        <h2>Is it getting better?</h2>
        <p className="muted small">Compared with the {n} days before. Pale red bands mark crash days.</p>
      </div>
      <div className="segmented three" role="tablist" aria-label="Time range">
        {RANGES.map((r) => <button key={r.n} role="tab" aria-selected={range === r.n} className={range === r.n ? 'on' : ''} onClick={() => setRange(r.n)}>{r.label}</button>)}
      </div>

      <section className="card tr-summary">
        <div className="tr-tiles">
          <div className="tr-tile">
            <span>Crash days</span>
            <strong>{crashes}{episodes > 0 && <small> in {episodes} {episodes === 1 ? 'crash' : 'crashes'}</small>}</strong>
            {enough && <Delta cur={crashes} prev={crashesPrev} fmt={String} goodWhen="down" tol={Math.max(1, n / 15)} />}
          </div>
          <div className="tr-tile">
            <span>Steady days</span>
            <strong>{pct(st)}</strong>
            {enough && <Delta cur={st} prev={stPrev} fmt={pct} goodWhen="up" tol={0.05} />}
          </div>
          <div className="tr-tile">
            <span>Symptoms (0–10)</span>
            <strong>{sym == null ? '–' : sym.toFixed(1)}</strong>
            {enough && <Delta cur={sym} prev={symPrev} fmt={(v) => v.toFixed(1)} goodWhen="down" tol={0.3} />}
          </div>
          <div className="tr-tile">
            <span>Average sleep</span>
            <strong>{sleep == null ? '–' : fmtMinutes(sleep)}</strong>
            {enough && <Delta cur={sleep} prev={sleepPrev} fmt={(v) => String(Math.round(v / 10))} goodWhen="up" tol={15} />}
          </div>
        </div>
        <p className="muted small tr-foot">Steady means no crash and symptoms within a point of your usual. With long COVID, progress is slow and uneven, so fewer crash days and more steady days matter more than doing more.</p>
      </section>

      <Strip title="Symptoms" H={150}
        note="Average of your logged symptoms each day (0–10, lower is better). The line is your usual at the time and the shaded band is within a point of it. Orange days were above the band."
        days={cur} flags={curFlags} value={(d) => d.symptom} max={symMax} ticks={symTicks} target={curUsual} band={1}
        tone={(v, i) => (curUsual[i] != null && v > curUsual[i] + 1 ? 'warn' : 'on')} last={lastVal('symptom', (v) => `${v.toFixed(1)} today`)} />
      <Strip title="Sleep" note="Hours asleep each night. Orange nights were well under your usual."
        days={cur} flags={curFlags} value={(d) => (d.sleep_min != null ? d.sleep_min / 60 : null)} max={10} target={b.sleep != null ? b.sleep / 60 : null}
        tone={(v) => (b.sleep != null && v * 60 < b.sleep * 0.85 ? 'warn' : 'on')} last={lastVal('sleep_min', (v) => fmtMinutes(v))} />
      <Strip title="Heart-rate variability" note="Higher means your body is coping better. Orange days were below your normal, shown by the line."
        days={cur} flags={curFlags} value={(d) => d.hrv} min={0} max={Math.max(60, ...cur.map((d) => d.hrv || 0)) * 1.1} target={b.hrv}
        tone={(v) => (b.hrv != null && v < b.hrv * 0.9 ? 'warn' : 'on')} last={lastVal('hrv', (v) => `${Math.round(v)} ms`)} />
    </div>
  );
}
