// Two rings, like a fitness-ring but for pacing: outer = the whole day (steps, heart rate and
// stress together) against your budget, inner = steps against your step allowance. A ring that
// passes 100% starts a second, lighter lap so "over" is visible without a red alarm.
const R_OUT = 108, R_IN = 78, W = 22;

function Ring({ r, value, cls }) {
  const lap1 = Math.min(1, Math.max(0, value)) * 100;
  const lap2 = Math.min(1, Math.max(0, value - 1)) * 100;
  return (
    <g transform="rotate(-90 130 130)" fill="none" strokeLinecap="round" strokeWidth={W}>
      <circle className="rg-track" cx="130" cy="130" r={r} pathLength="100" />
      {lap1 > 0.5 && <circle className={`rg-arc ${cls}`} cx="130" cy="130" r={r} pathLength="100" strokeDasharray={`${lap1} 100`} />}
      {lap2 > 0.5 && <circle className={`rg-arc lap2 ${cls}`} cx="130" cy="130" r={r} pathLength="100" strokeDasharray={`${lap2} 100`} />}
    </g>
  );
}

export default function Rings({ day, steps, label, children }) {
  return (
    <div className="rg">
      <svg viewBox="0 0 260 260" role="img" aria-label={label}>
        <Ring r={R_OUT} value={day} cls="day" />
        {steps != null && <Ring r={R_IN} value={steps} cls="steps" />}
      </svg>
      <div className="rg-centre">{children}</div>
    </div>
  );
}
