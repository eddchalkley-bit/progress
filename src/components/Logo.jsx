// The Progress mark: two rings that fill as you go, on ink. Same two rings as the Today screen:
// outer = your whole day, inner = your steps. Both stop short of closing, on purpose.
export function LogoMark({ size = 36, title }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <rect width="64" height="64" rx="18" fill="#0D1A33" />
      <g transform="rotate(-90 32 32)" fill="none" strokeWidth="7" strokeLinecap="round">
        <circle cx="32" cy="32" r="19" stroke="#46D3C8" pathLength="100" strokeDasharray="72 100" />
        <circle cx="32" cy="32" r="9" stroke="#FFD23F" pathLength="100" strokeDasharray="55 100" />
      </g>
    </svg>
  );
}

export function Logo({ size = 32 }) {
  return (
    <div className="logo" aria-label="Progress">
      <LogoMark size={size} />
      <span className="wordmark">Progress</span>
    </div>
  );
}
