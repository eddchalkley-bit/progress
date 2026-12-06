// The app's living colour. One colour, "aura", follows how much of today's energy is left and
// glides between stops as readings come in: fresh aqua (plenty) > green > sun yellow > coral >
// red (over). Rest and recovery days go to a calm indigo. It is only ever a mood, never the
// only signal: every state also carries a word.
const STOPS = [
  [0.0, [255, 99, 99]],
  [0.22, [255, 146, 99]],
  [0.46, [255, 205, 70]],
  [0.72, [126, 214, 132]],
  [1.0, [64, 201, 204]],
];
const REST = [158, 156, 255];
const NEUTRAL = [150, 184, 230];

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const css = (c) => `rgb(${c[0]}, ${c[1]}, ${c[2]})`;

export function auraFor(energy, recovery) {
  if (recovery?.active || energy?.restDay) return { color: css(REST), key: 'rest', frac: null };
  if (!energy?.ready || !energy.budget) return { color: css(NEUTRAL), key: 'new', frac: null };
  const frac = Math.max(0, Math.min(1, (energy.budget - energy.used) / energy.budget));
  let lo = STOPS[0], hi = STOPS[STOPS.length - 1];
  for (let i = 0; i < STOPS.length - 1; i++) {
    if (frac >= STOPS[i][0] && frac <= STOPS[i + 1][0]) { lo = STOPS[i]; hi = STOPS[i + 1]; break; }
  }
  const t = hi[0] === lo[0] ? 0 : (frac - lo[0]) / (hi[0] - lo[0]);
  const key = energy.used > energy.budget ? 'over' : frac > 0.6 ? 'plenty' : frac > 0.3 ? 'steady' : 'low';
  return { color: css(mix(lo[1], hi[1], t)), key, frac };
}
