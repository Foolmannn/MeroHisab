/**
 * The MeroHisab mark: a bound ledger page with a rising set of bars inside.
 * Drawn in currentColor so it inherits the terracotta accent on the warm
 * canvas, and so it stays crisp at any size.
 */
export function Mark({ className = "" }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M8 3.5h16a4 4 0 0 1 4 4v17a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-17a4 4 0 0 1 4-4Z" />
      <path d="M8 3.5v25" />
      <path d="M4 10h4M4 16h4M4 22h4" />
      <path d="M13 23v-6M17.5 23v-10M22 23v-14" />
    </svg>
  );
}

export default function Logo({ className = "", showWordmark = true }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <Mark className="h-7 w-7 shrink-0 text-accent" />
      {showWordmark ? (
        <span className="text-[17px] font-semibold leading-none tracking-tight text-ink">
          Mero Hisab
        </span>
      ) : null}
    </span>
  );
}
