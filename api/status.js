// GET /api/status — a short text summary for the Apple Watch "Progress Status" shortcut.
// Add ?format=json for the full object.
import { guard, own, loadAll, TZ, fail } from './_lib.js';
import { analyse } from '../src/lib/analysis.js';
import { localDate } from '../src/lib/time.js';
import { dayPlan } from '../src/lib/suggestions.js';
import { analyseSleep } from '../src/lib/sleep.js';
import { todayModel } from '../src/lib/dayLimits.js';
import { recoveryFor } from '../src/lib/recovery.js';
import { fmtClock } from '../src/lib/time.js';

export default async function handler(req, res) {
  const who = await guard(req, res, ['GET']);
  if (!who) return;
  try {
    const data = await loadAll(who, 120);
    const a = analyse(data, localDate(new Date(), TZ));
    if (req.query?.format === 'json') return res.status(200).json(a.status);
    const { plan, sleep, energy, spu } = todayModel(a);
    const r100 = (n) => (Math.round(n / 100) * 100).toLocaleString('en-GB');
    const rec = recoveryFor(a.days, a.days.length - 1);
    const extra = [];
    if (rec) extra.push(`Recovery ${rec.score}% of your normal`);
    if (energy.ready && spu) extra.push(plan.restDay ? `Rest day: nothing to spend today (used ${r100(energy.used * spu)} steps' worth)` : `Energy: ${r100(energy.used * spu)} of ${r100(energy.budget * spu)} steps' worth used · crash line ${r100(energy.crashLine * spu)}`);
    else if (energy.ready) extra.push(`Energy: ${energy.used} of ${energy.budget} units used · crash line ${energy.crashLine}`);
    else if (plan.budget) extra.push(`Today: ~${plan.budget.toLocaleString('en-GB')} steps (${(plan.steps || 0).toLocaleString('en-GB')} so far)`);
    if (sleep.targetBed != null) extra.push(`Bed by ${fmtClock(sleep.targetBed)} tonight`);
    if (plan.tips[0]) extra.push(plan.tips[0].text);
    // ?format=card — the small summary Harbour shows on its Today screen
    if (req.query?.format === 'card') {
      const { level, title, advice, reasons } = a.status;
      const t = a.days[a.days.length - 1] || {};
      const k = energy.ready ? spu : null;                       // show energy in steps' worth when we can
      const conv = (u) => (u == null ? null : k ? Math.round((u * k) / 100) * 100 : Math.round(u));
      const restDay = energy.ready && energy.budget <= Math.max(3, 0.1 * (energy.normal || 0));
      return res.status(200).json({
        level, title, advice, reasons: reasons || [], lines: extra,
        steps: {
          today: t.steps ?? plan.steps ?? null,
          usual: a.baseline?.steps != null ? Math.round(a.baseline.steps) : null,
          allowance: plan.restDay || restDay ? null : plan.budget ?? null,
          restDay: Boolean(plan.restDay || restDay),
        },
        energy: energy.ready ? {
          unit: k ? 'steps' : 'units',
          used: conv(energy.used), budget: conv(energy.budget), crashLine: conv(energy.crashLine),
          usual: conv(energy.usualDay), byNow: conv(energy.byNow), status: energy.status,
        } : null,
        recovery: rec ? rec.score : null,
        sleep: {
          last: sleep.last?.sleep ?? null, need: sleep.need ?? null, score: sleep.score ?? null,
          bedBy: sleep.targetBed != null ? fmtClock(sleep.targetBed) : null,
        },
        body: { rhr: t.rhr ?? null, rhrNormal: a.baseline?.rhr ?? null, hrv: t.hrv ?? null, hrvNormal: a.baseline?.hrv ?? null },
        tips: (plan.tips || []).slice(0, 3).map((x) => x.text),
        syncedAt: data.syncs?.[0]?.at ?? null,
        // today's check-in, so Harbour can show what's due and prefill its form
        checkin: (() => {
          const c = t.checkin || {};
          const pick = (keys) => Object.fromEntries(keys.map((k) => [k, c[k] ?? null]));
          return {
            date: t.date || null,
            am: Boolean(c.am_at) || ['am_fatigue', 'am_mental_fatigue', 'am_brain_fog'].some((k) => c[k] != null),
            pm: ['fatigue', 'mental_fatigue', 'brain_fog'].some((k) => c[k] != null),
            values: pick(['am_fatigue', 'am_mental_fatigue', 'am_brain_fog', 'am_rested', 'fatigue', 'mental_fatigue', 'brain_fog',
              'pem', 'phone_hours', 'laptop_hours', 'social', 'mental', 'stress', 'rests', 'food', 'notes']),
          };
        })(),
        at: new Date().toISOString(),
      });
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.status(200).send([a.statusText.split('\nBudget:')[0], ...extra].join('\n'));
  } catch (err) {
    fail(res, err);
  }
}
