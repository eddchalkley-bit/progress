// Energy budget — one number for "how much of today have I used".
// Pure functions on top of analyse(): no extra data, tables or shortcuts needed.
//
// Units: EU (energy units).
//   Physical: 1 EU ≈ 10 kcal of active energy (or ≈ 250 steps when energy is missing).
//   Stress:   minutes with heart rate above your ceiling, plus the stress / mental-load
//             ratings from the end-of-day check-in when you've filled it in.
// Load counts across days because crashes usually lag 1–3 days, so today's budget and
// crash line both subtract what's still "carried" from the last two days.
import { median, percentile } from './analysis.js';

export const ENERGY = {
  kcalPerEU: 10,
  stepsPerEU: 250,          // fallback when active energy hasn't synced
  euPerMinAboveCeiling: 0.25, // was 0.5: ordinary sitting and eating can lift you over resting+15, so a minute counts for less
  euPerCheckinPoint: 4,     // stress / mental 0–3 each
  carry1: 0.5,              // share of yesterday's load still counting today
  carry2: 0.25,             // share of the day before
  window: 28,
  thresholdMargin: 0.9,     // crash line sits 10% under your typical pre-crash load
  defaultThresholdX: 1.35,  // until 2 crashes are logged: crash line = normal × this
  minCrashes: 2,
  amberAt: 0.85,            // amber zone starts at 85% of the crash line
  euPerNapMin: 0.15,        // rest credit: a nap takes this much off the day's load per minute asleep
  napCreditMax: 15,         // ...up to this many EU a day (about a 100 minute nap)
  // Essentials floor: eating, washing, getting dressed. Even on a rest day the budget never drops below this,
  // so breakfast can't put you "over". Learned from your quietest days, as a share of a usual single day.
  essentialsPct: 0.1,       // your quietest 10% of days show what just living costs you
  essentialsMin: 0.15,      // ...kept between 15%
  essentialsMax: 0.4,       // ...and 40% of a usual day
  essentialsDefault: 0.25,  // until there are enough days to learn it
};

// What a day of just the essentials costs you, in EU. Learned from your own quietest days.
export function essentialsFloor(a, baseline, k = ENERGY) {
  const usualSingle = baseline / (1 + k.carry1 + k.carry2);
  const days = a.days, t = days.length - 1;
  const quiet = [];
  for (let i = Math.max(0, t - k.window); i < t; i++) {
    const d = dayLoad(days[i], k);
    if (d.has && d.total > 0) quiet.push(d.total);
  }
  const learned = quiet.length >= 10 ? percentile(quiet, k.essentialsPct) : usualSingle * k.essentialsDefault;
  return Math.min(usualSingle * k.essentialsMax, Math.max(usualSingle * k.essentialsMin, learned));
}

// Rest is recovery, so a nap counts against the day's load (and carries into the next two days like load does).
// It lowers what you've used; it never raises the budget. Scaled by what your own data says about naps.
export function napCredit(d, k = ENERGY) {
  const min = d?.nap_min ?? 0;
  if (min < 10) return 0;
  const mult = k.napVerdict === 'helps' ? 1.5 : k.napVerdict === 'mixed' ? 0.6 : k.napVerdict === 'hurts' ? 0 : 1;
  return Math.min(k.napCreditMax, min * k.euPerNapMin) * mult;
}

export function dayLoad(d, k = ENERGY) {
  if (!d) return { physical: 0, stress: 0, hrStress: 0, checkinStress: 0, rest: 0, total: 0, has: false };
  const physical = d.energy != null ? d.energy / k.kcalPerEU : d.steps != null ? d.steps / k.stepsPerEU : 0;
  const hrStress = (d.hr_above_min ?? 0) * k.euPerMinAboveCeiling;
  const c = d.checkin;
  const checkinStress = c ? ((Number(c.stress) || 0) + (Number(c.mental) || 0)) * k.euPerCheckinPoint : 0;
  const stress = hrStress + checkinStress;
  const has = d.energy != null || d.steps != null || d.hr_above_min != null;
  const rest = has ? Math.min(napCredit(d, k), physical + stress) : 0;   // rest can't take a day below zero
  return { physical, stress, hrStress, checkinStress, rest, total: physical + stress - rest, has };
}

// Steps' worth per energy unit: your learned safe steps vs a typical day's load. Uses your NORMAL day, not today's
// budgets: today's energy budget shrinks with carried-over load while the step budget doesn't, so that ratio swings.
export function stepsPerUnit(e, plan, k = ENERGY) {
  if (!e?.ready || !(e.normal > 0) || !plan?.envReady || !plan.reference) return null;
  return plan.reference / (e.normal / (1 + k.carry1 + k.carry2));
}

/**
 * a:      result of analyse()
 * factor: today's capacity multiplier (dayPlan's factor: green 1, amber 0.7, red 0.5, recovery lower)
 * frac:   share of the waking day gone (dayPlan's hourFrac) — used for the "even pace" marker
 * potential: what last night's sleep and overnight recovery did to today's capacity
 *            (analyseSleep().potential, ×your normal, 0.7–1.1)
 * napVerdict: analyseSleep().nap.verdict — how much rest credit a nap earns (see napCredit)
 */
export function energyBudget(a, factor = 1, frac = null, potential = 1, k = ENERGY, napVerdict = undefined) {
  if (napVerdict !== undefined) k = { ...k, napVerdict };
  const days = a.days, t = days.length - 1;
  const flags = a.crashes?.flags || [];
  const L = (i) => (i >= 0 ? dayLoad(days[i], k).total : 0);
  const W = (i) => L(i) + k.carry1 * L(i - 1) + k.carry2 * L(i - 2);

  // Your normal: weighted load on settled days (no crash that day or the next two).
  const normal = [];
  for (let i = Math.max(2, t - k.window); i < t; i++) {
    if (!dayLoad(days[i], k).has) continue;
    if (flags[i] || flags[i + 1] || flags[i + 2]) continue;
    normal.push(W(i));
  }
  const baseline = median(normal);

  // Crash line, learned from the load running into each crash (the onset day and the day before).
  const onsets = [];
  for (let i = 1; i < t; i++) if (flags[i] && !flags[i - 1]) onsets.push(Math.max(W(i), W(i - 1)));
  const crashLoads = onsets.filter((x) => x > 0);
  const learned = crashLoads.length >= k.minCrashes;

  const ready = baseline != null && normal.length >= 5;
  if (!ready) {
    return { ready: false, daysNeeded: Math.max(0, 5 - normal.length), today: dayLoad(days[t], k) };
  }

  let crashW = learned ? percentile(crashLoads, 0.25) * k.thresholdMargin : baseline * k.defaultThresholdX;
  if (crashW < baseline * 1.05) crashW = baseline * 1.05; // never put the crash line under your normal

  const carry = k.carry1 * L(t - 1) + k.carry2 * L(t - 2);
  const today = dayLoad(days[t], k);
  const used = today.total;
  // A poor night lowers both today's budget and how much you can take before crashing.
  // A great night raises your potential, but the budget doesn't rise past your normal:
  // banking a good night is what builds the baseline.
  const sleepCap = Math.min(1, potential);
  const potentialEU = baseline * potential - carry;
  const rawBudget = Math.max(0, baseline * Math.min(factor, sleepCap) - carry);
  // Never budget below the essentials: a rest day still has breakfast in it.
  const essentials = essentialsFloor(a, baseline, k);
  const restDay = rawBudget < essentials;
  const budget = Math.max(rawBudget, essentials);
  const crashRaw = crashW * Math.min(1.05, potential) - carry;
  const atCrashLine = crashRaw <= essentials;             // the last two days alone took you to the line
  // Essentials are unavoidable, so the crash line always sits a margin above them; atCrashLine carries the warning.
  const crashLine = Math.max(budget * (restDay ? 1.25 : 1.05), crashRaw);
  const amberLine = Math.max(budget, crashLine * k.amberAt);
  const byNow = frac != null && frac > 0.05 && frac < 1 ? budget * frac : null;

  let status = 'green';
  if (used >= crashLine) status = 'red';
  else if (used >= amberLine || used > budget) status = 'amber';

  // Paying back: how much of today's carried-over load is still carried tomorrow if you keep to the essentials
  // (or what you've already used, if that's more). Rest days are when the carry clears.
  const carryTomorrow = k.carry1 * Math.max(used, essentials) + k.carry2 * L(t - 1);
  const cleared = Math.max(0, carry - carryTomorrow);

  const r = Math.round;
  return {
    ready: true,
    used: r(used), physical: r(today.physical), stress: r(today.stress), hrStress: r(today.hrStress), checkinStress: r(today.checkinStress), hrMin: Math.round(days[t]?.hr_above_min ?? 0), rest: r(today.rest),
    budget: r(budget), crashLine: r(crashLine), amberLine: r(amberLine),
    byNow: byNow != null ? r(byNow) : null,
    carry: r(carry), normal: r(baseline), factor, potential, potentialEU: r(Math.max(0, potentialEU)),
    sleepDelta: r(baseline * (potential - 1)),
    status, learned, crashesLogged: crashLoads.length,
    yesterday: r(L(t - 1)),
    essentials: r(essentials), restDay, atCrashLine,
    rawBudget: r(rawBudget), carryTomorrow: r(carryTomorrow), cleared: r(cleared),
  };
}
