/** App mark in the current text colour, so it reads on white and on black. */
export function Logo() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <rect width="64" height="64" rx="14" fill="var(--ink)" />
      <path d="M16 44V30m10 14V22m10 22V27m10 17V16" stroke="var(--on-ink)" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}
