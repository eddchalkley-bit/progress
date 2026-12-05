import { TargetChart, TargetLegend, windowSummary } from './Charts.jsx';
import { targetSpecs, statusOf, describe } from '../lib/targets.js';
import { fmtMinutes } from '../lib/time.js';
import WhatWorked from './WhatWorked.jsx';
import PageHeader from './PageHeader.jsx';
import { noticings } from '../lib/suggestions.js';
import { SpikesCard } from './Spikes.jsx';
import { RecoveryCard, BalanceCard } from './Recovery.jsx';
import EnergyCard from './EnergyCard.jsx';
import SleepCard from './SleepCard.jsx';
import NapCard from './NapCard.jsx';
import { SYMPTOMS, symptomWord, symptomRatings } from '../lib/analysis.js';
import { morningStability } from '../lib/stability.js';
import { todayModel, budgetHistory } from '../lib/dayLimits.js';
import { BudgetWeekCard } from './BudgetHistory.jsx';

const fmt = (v) => (v == null ? '–' : Math.round(v).toLocaleString('en-GB'));

function since(iso) {
  if (!iso) return 'never';
  const min = Math.round((Date.now() - new Date(iso)) / 60000);
  if (min < 2) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export function TargetCard({ spec, days, title, crash = false }) {
  const series = days.map((d) => ({ date: d.date, value: d[spec.key] ?? null, crash: crash && d.crash }));
  let latest = null;
  for (let i = series.length - 1; i >= 0; i--) if (series[i].value != null) { latest = series[i]; break; }
  const st = statusOf(latest?.value, spec);
  const c = windowSummary(series, spec);
  const off = c.warn + c.bad;
  return (
    <section className="card tcard">
      <div className="tcard-head">
        <div>
          <h3>{title || spec.label}</h3>
          <div className="tcard-value">{latest ? spec.fmt(latest.value) : '–'}<span className="unit">{spec.unit}</span></div>
          {spec.word && latest && <div className="tcard-word">{spec.word(latest.value)}</div>}
        </div>
        {st && <span className={`t-pill ${st}`}>{describe(latest.value, spec)}</span>}
      </div>
      <TargetChart series={series} spec={spec} />
      <p className="tcard-sum">Last {series.length} days: <b>{c.on + c.good}</b> on or better than target, <b className={off ? 'off' : ''}>{off}</b> off target.</p>
      <p className="muted small">{spec.note}</p>
    </section>
  );
}


// The one answer: how much is left today, in steps' worth, drawn inside the status card.
function HeroMeter({ e, recovery, steps = null, allowance = null }) {
  if (!e?.ready) return null;
  const k = e.stepsPerUnit;
  const show = (u) => (k ? fmt(Math.round((u * k) / 100) * 100) : fmt(u));
  const word = k ? 'steps’ worth' : 'energy units';
  if (e.restDay || recovery?.active) {
    const left = e.essentials - e.used;
    return (
      <div className="hm">
        <div className="hm-big">Rest day</div>
        <div className="hm-cap">{left >= 0
          ? `Essentials only: ${show(left)} ${word} left for eating, washing and the basics.`
          : `A little past the essentials (${show(e.used)} used). Rest where you can.`}</div>
      </div>
    );
  }
  const left = e.budget - e.used;
  const max = Math.max(e.crashLine, e.used, e.budget, 1) * 1.05;
  const pct = (v) => `${Math.min(100, (v / max) * 100)}%`;
  const over = e.used > e.budget;
  const stMax = Math.max(steps || 0, allowance || 0, 1) * 1.1;
  const stOver = allowance && steps > allowance;
  return (
    <div className="hm">
      {allowance && steps != null ? (
        <div className="hm-g">
          <div className="hm-g-top">
            <span>Steps</span>
            <b>{fmt(steps)}<small> of {fmt(allowance)}</small></b>
          </div>
          <div className="hm-track" role="img" aria-label={`${fmt(steps)} steps of a ${fmt(allowance)} step allowance`}>
            <div className={`hm-fill ${stOver ? 'over' : ''}`} style={{ width: `${Math.min(100, (steps / stMax) * 100)}%` }} />
            <div className="hm-tick" style={{ left: `${(allowance / stMax) * 100}%` }} />
          </div>
          <div className="hm-g-cap">{stOver ? `${fmt(steps - allowance)} over today’s step allowance` : `${fmt(allowance - steps)} steps left in today’s allowance`}</div>
        </div>
      ) : null}
      <div className="hm-g">
        <div className="hm-g-top">
          <span>Whole day</span>
          <b>{over ? 'Over budget' : show(left)}{!over && <small> {word} left</small>}</b>
        </div>
        <div className="hm-track" role="img" aria-label={`Used ${show(e.used)} of ${show(e.budget)} ${word}`}>
          <div className={`hm-fill ${over ? 'over' : ''}`} style={{ width: pct(e.used) }} />
          <div className="hm-tick" style={{ left: pct(e.budget) }} />
        </div>
        <div className="hm-g-cap">Steps, heart rate and stress together: {show(e.used)} used of {show(e.budget)}</div>
      </div>
    </div>
  );
}


// This morning: how settled your body is (stability score), with the three numbers behind it.
// One card instead of three (stability list, at-a-glance tiles, "why today's status"), so each
// reading appears once.
function MorningCard({ a, sleep: sl }) {
  const st = morningStability(a);
  const days = a.days, t = days[days.length - 1], y = days[days.length - 2] || {};
  const b = a.baseline;
  const tiles = [];
  const sleep = t.sleep_min;
  tiles.push({
    key: 'sleep', label: 'Sleep', value: sleep != null ? fmtMinutes(sleep) : '–',
    tone: sleep == null ? '' : sleep >= sl.need - 15 ? 'ok' : sleep >= sl.need - 60 ? 'warn' : 'bad',
    note: sleep == null ? 'No data yet' : sleep >= sl.need - 15 ? `Met your ${fmtMinutes(sl.need)}` : `${fmtMinutes(sl.need - sleep)} under need`,
  });
  const rhr = t.rhr ?? y.rhr;
  const rd = rhr != null && b.rhr != null ? rhr - b.rhr : null;
  tiles.push({
    key: 'rhr', label: 'Resting HR', value: rhr != null ? `${Math.round(rhr)}` : '–', unit: 'bpm',
    tone: rd == null ? '' : rd >= 5 ? 'bad' : rd >= 3 ? 'warn' : 'ok',
    note: rd == null ? 'Learning' : Math.abs(rd) < 3 ? 'Your normal' : `${rd > 0 ? '+' : '−'}${Math.abs(Math.round(rd))} vs normal`,
  });
  const hrv = t.hrv ?? y.hrv;
  const hp = hrv != null && b.hrv ? (hrv - b.hrv) / b.hrv : null;
  tiles.push({
    key: 'hrv', label: 'HRV', value: hrv != null ? `${Math.round(hrv)}` : '–', unit: 'ms',
    tone: hp == null ? '' : hp <= -0.2 ? 'bad' : hp <= -0.1 ? 'warn' : 'ok',
    note: hp == null ? 'Learning' : Math.abs(hp) < 0.1 ? 'Your normal' : `${hp > 0 ? '+' : '−'}${Math.abs(Math.round(hp * 100))}% vs normal`,
  });
  const tone = st ? (st.score >= 4 ? 'good' : st.score === 3 ? 'mid' : 'low') : '';
  // The tiles already show sleep, resting HR and HRV; only list what they don't (symptoms, a crash).
  const extra = st ? st.factors.filter((f) => !['sleep', 'rhr', 'hrv'].includes(f.key) && f.level !== 'ok') : [];
  return (
    <section className="card stab">
      <div className="card-head">
        <h3>This morning</h3>
        {st && <span className="muted small">stability · beta</span>}
      </div>
      {st && (
        <>
          <div className="stab-top">
            <div className={`stab-score ${tone}`}><span>{st.score}</span><small>/ 5</small></div>
            <div>
              <div className="stab-word">{st.word}</div>
              <div className="muted small">{st.score >= 4 ? 'Your body’s signals are close to normal.' : st.score === 3 ? 'A few signals are off your normal. Keep the day gentle.' : 'Several signals are off your normal. Plan a low-demand day.'}</div>
            </div>
          </div>
          <div className={`stab-pips ${tone}`} role="img" aria-label={`${st.score} out of 5`}>
            {[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= st.score ? 'on' : ''} />)}
          </div>
        </>
      )}
      <div className="m-tiles">
        {tiles.map((x) => (
          <div key={x.key} className={`m-tile ${x.tone}`}>
            <div className="g-label">{x.label}</div>
            <div className="m-value">{x.value}{x.unit && <span className="unit"> {x.unit}</span>}</div>
            <div className="g-note"><i className="g-dot" />{x.note}</div>
          </div>
        ))}
      </div>
      {extra.length > 0 && <ul className="stab-list">{extra.map((f) => <li key={f.key} className={f.level}>{f.text}</li>)}</ul>}
      <p className="muted small stab-foot">Against your own normal days, leaving crash days out. A guide, not a prediction: if it disagrees with how you feel, trust how you feel.{st?.partial ? ' Some signals are missing today.' : ''}</p>
    </section>
  );
}

export default function Today({ a, data, onCheckIn, onRefresh, loading, onTag, onSync }) {
  const days = a.days;
  const t = days[days.length - 1];
  const y = days[days.length - 2];
  const last14 = days.slice(-14);
  const specs = targetSpecs(a);
  const b = a.baseline;
  const s = a.status;
  const env = a.envelope.steps;
  const lastSync = data?.syncs?.[0]?.at;


  // One budget for the whole app: see lib/dayLimits.js.
  const m = todayModel(a);
  const { plan, sleep, energy } = m;
  const week = budgetHistory(a, m, 7);
  const notes = noticings(a);

  const dateLabel = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const hasAm = t.morning != null;
  const hasPm = t.evening != null;
  const checkedIn = hasPm;
  const hour = new Date().getHours();
  const cta = !hasAm && !hasPm && hour < 14
    ? { mode: 'morning', title: 'Morning check-in', sub: 'How are you as the day starts? Takes 30 seconds', done: false }
    : !hasPm
      ? { mode: 'evening', title: hour < 17 ? 'End-of-day check-in' : 'How was today?', sub: hasAm ? 'Symptoms, screens and social — compared with this morning' : 'Log symptoms, screens and social — takes a minute', done: false, later: hour < 17 && hasAm }
      : { mode: 'evening', title: 'Checked in today', sub: 'Tap to update your check-in', done: true };
  const ydPm = y?.evening;
  const showWorked = s.level === 'amber' || s.level === 'red' || plan.recovery.active;

  return (
    <div className="screen">
      <PageHeader
        eyebrow={dateLabel}
        title={greeting()}
        right={(
          <button className="sync" onClick={() => { if (onSync) onSync(); else window.location.href = 'shortcuts://run-shortcut?name=Progress%20Sync'; }} disabled={loading} title="Sync now">
            <span className={`dot ${lastSync && Date.now() - new Date(lastSync) < 18 * 3600e3 ? 'fresh' : 'stale'}`} />
            {loading ? 'Refreshing…' : `Synced ${since(lastSync)} · Sync now`}
          </button>
        )}
      />

      {plan.recovery.active ? (
        <section className="status status-recovery">
          <div className="status-kicker">Recovery mode</div>
          <h2>{plan.recovery.justRecovered ? 'Coming back gently' : `Crash day ${plan.recovery.day}`}</h2>
          <p>{plan.recovery.typical && !plan.recovery.justRecovered ? `Your crashes have usually settled in about ${plan.recovery.typical} days. Rest is the treatment — it isn’t lost time.` : 'Go slowly for the next few days, even if you feel ready for more.'}</p>
          <ol className="phases">
            {plan.recovery.phases.map((ph) => (
              <li key={ph.id} className={ph.id === plan.recovery.phase ? 'now' : ''}>
                <strong>{ph.title}</strong>
                {ph.id === plan.recovery.phase && ph.text && <span>{ph.text}</span>}
              </li>
            ))}
          </ol>
          <HeroMeter e={energy} recovery={plan.recovery} steps={t.steps} allowance={plan.restDay ? null : plan.budget} />
        </section>
      ) : (
        <section className={`status status-${s.level}`}>
          <div className="status-kicker">{s.level === 'building' ? 'Getting started' : 'Today'}</div>
          <h2>{s.title}</h2>
          <p>{s.advice}</p>
          <HeroMeter e={energy} recovery={plan.recovery} steps={t.steps} allowance={plan.restDay ? null : plan.budget} />
          {s.reasons.length > 0 && (
            <details className="hero-why">
              <summary>Why {s.level === 'green' ? 'a steady day' : s.level === 'building' ? 'this' : 'this status'}?</summary>
              <ul>{s.reasons.map((r, i) => <li key={i} className={r.level}>{r.text}</li>)}</ul>
            </details>
          )}
        </section>
      )}

      {a.redFlag && <div className="flag-banner">{a.redFlag}</div>}

      <button className={`checkin-cta ${cta.done || cta.later ? 'done' : ''}`} onClick={() => onCheckIn(undefined, cta.mode)}>
        <div>
          <strong>{cta.later ? 'Morning check-in done' : cta.title}</strong>
          <span>{cta.later ? 'End-of-day check-in later — symptoms, screens and social' : cta.sub}</span>
        </div>
        <span className="chev">›</span>
      </button>
      {plan.tips.length > 0 && (
        <section className="card tip-card">
          <div className="card-head"><h3>For today</h3><span className="muted small">Rest breaks: {plan.restTarget}</span></div>
          <ul className="tips">{plan.tips.slice(0, 3).map((tip) => <li key={tip.id}>{tip.text}</li>)}</ul>
        </section>
      )}

      <MorningCard a={a} sleep={sleep} />

      <EnergyCard e={energy} recovery={plan.recovery} steps={t.steps} screens={plan.screens} onLogCrash={() => onCheckIn(undefined, 'evening')} />

      <details className="more">
        <summary>
          <span>Sleep, recovery and your last 7 days</span>
          <span className="muted small">what is behind today’s budget</span>
        </summary>
        <div className="more-body">
          <SleepCard s={sleep} energy={energy} />
          <NapCard s={sleep} energy={energy} />
          <RecoveryCard a={a} sleep={sleep} energy={energy} />
          {week ? <BudgetWeekCard a={a} rows={week} reference={m.reference} /> : <BalanceCard a={a} />}
        </div>
      </details>

      {(hasAm || hasPm) && <DayCompare t={t} y={y} />}
      {!y?.checkin && days.length > 1 && (
        <button className="link-btn" onClick={() => onCheckIn(y.date)}>Missed yesterday? Add yesterday’s check-in</button>
      )}

      <SpikesCard events={a.events} sessions={a.screenSessions} today={a.today} aboveToday={t.hr_above_min} ceiling={b.hrCeiling} onTag={onTag} onlyUntagged />

      {showWorked && (
        <section className="card">
          <div className="card-head"><h3>What’s worked before</h3></div>
          <WhatWorked a={a} level={plan.recovery.active ? 'red' : s.level} compact />
        </section>
      )}

      <details className="more">
        <summary>
          <span>More detail</span>
          <span className="muted small">patterns · heart-rate ceiling · last 14 days</span>
        </summary>
        <div className="more-body">
          {notes.length > 0 && (
            <section className="card">
              <div className="card-head"><h3>Things I’ve noticed</h3></div>
              <ul className="notices">
                {notes.map((n) => (
                  <li key={n.title} className={n.tone}>
                    <span className="n-icon" aria-hidden="true">{n.tone === 'good' ? '↗' : n.tone === 'watch' ? '!' : '·'}</span>
                    <div><strong>{n.title}</strong><p>{n.text}</p></div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {b.hrCeiling && (
            <section className="card hr-card">
              <div>
                <div className="signal-label">Heart-rate ceiling</div>
                <div className="signal-value">{b.hrCeiling}<span className="unit"> bpm</span></div>
              </div>
              <p className="muted small">Resting {Math.round(b.rhr)} + 15. Try not to spend more than a couple of minutes above it; if you do, rest until you’re back near {Math.round(b.rhr) + 10}.</p>
            </section>
          )}

          <div className="section-label">
            <h2>Last 14 days</h2>
            <p className="muted small">The line is where you should be. Tap a bar to see that day.</p>
            <TargetLegend />
          </div>
          {specs.steps && <TargetCard spec={specs.steps} days={last14.slice(0, -1)} title="Steps (full days)" />}
          {specs.rhr && <TargetCard spec={specs.rhr} days={last14} />}
          {specs.hrv && <TargetCard spec={specs.hrv} days={last14} />}
          {specs.symptom && <TargetCard spec={specs.symptom} days={last14} />}
        </div>
      </details>
    </div>
  );
}

// How you feel right now, in plain words, with each symptom shown on its own
// and compared with the previous check-in.
function DayCompare({ t, y }) {
  const am = symptomRatings(t, 'am');
  const pm = symptomRatings(t, 'pm');
  const yPm = symptomRatings(y, 'pm');
  // Latest check-in, and the one before it to compare against.
  const now = pm || am;
  if (!now) return null;
  const prev = pm ? am : yPm;
  const nowLabel = pm ? 'This evening' : 'This morning';
  const prevLabel = pm ? 'this morning' : 'last night';
  const score = pm ? t.evening : t.morning;
  const prevScore = pm ? t.morning : y?.evening;

  const rows = SYMPTOMS.map((s) => ({ ...s, v: now[s.key], p: prev?.[s.key] ?? null }))
    .filter((r) => r.v != null);
  const shown = rows.filter((r) => r.v > 0 || (r.p ?? 0) > 0).sort((a, b) => b.v - a.v);
  const clear = rows.filter((r) => r.v === 0 && !(r.p > 0)).map((r) => r.label.toLowerCase());

  let note = '';
  if (prevScore != null) {
    const d = score - prevScore;
    if (pm) note = d >= 1 ? 'Symptoms built up through the day — today asked a lot of you. Keep tonight quiet.'
      : d <= -1 ? 'Better than first thing — mornings seem to be your hardest time.'
      : 'Much the same as this morning.';
    else note = d >= 1 ? 'Worse than last night — go gently today.'
      : d <= -1 ? 'Better than last night — the rest helped.'
      : 'Much the same as last night.';
  }
  const top = shown[0];

  return (
    <section className="card day-compare">
      <div className="dc-head">
        <div>
          <div className="signal-label">How you feel · {nowLabel.toLowerCase()}</div>
          <div className="dc-word">{symptomWord(score)}</div>
        </div>
        <div className="dc-score"><b>{score.toFixed(1)}</b><span>/10</span></div>
      </div>
      <p className="dc-sub">
        {top && top.v > 0
          ? <>Mainly <b>{top.label.toLowerCase()}</b>{shown.length > 1 && shown[1].v > 0 ? <> and <b>{shown[1].label.toLowerCase()}</b></> : null}.</>
          : 'No symptoms logged.'}
        {note && <> {note}</>}
      </p>
      {shown.length > 0 && (
        <div className="dc-list">
          {shown.map((r) => {
            const d = r.p == null ? null : r.v - r.p;
            return (
              <div key={r.key} className="dc-item">
                <span className="dc-name">{r.label}</span>
                <span className="dc-bar"><i style={{ width: `${r.v * 10}%` }} className={r.v >= 6 ? 'hi' : r.v >= 3 ? 'mid' : ''} /></span>
                <span className="dc-num">{r.v}</span>
                <span className={`dc-delta ${d > 0 ? 'worse' : d < 0 ? 'better' : ''}`}>
                  {d == null ? '' : d === 0 ? 'same' : `${d > 0 ? '▲' : '▼'} ${Math.abs(d)}`}
                </span>
              </div>
            );
          })}
        </div>
      )}
      {clear.length > 0 && <p className="muted small">No {joinList(clear)}.</p>}
      <p className="muted small dc-key">Each symptom is rated 0 (none) to 10 (worst){prev ? `; arrows compare with ${prevLabel}` : ''}. The score is the average of all three.</p>
    </section>
  );
}

function joinList(xs) {
  return xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`;
}
