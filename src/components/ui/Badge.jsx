const TONE = {
  neutral: "bg-sunken text-ink-soft border-hairline",
  income: "bg-income-soft text-income border-transparent",
  expense: "bg-expense-soft text-expense border-transparent",
  warning: "bg-warning-soft text-warning border-transparent",
  accent: "bg-accent-soft text-accent-deep border-transparent",
};

export default function Badge({ tone = "neutral", className = "", children }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        TONE[tone] || TONE.neutral
      } ${className}`}
    >
      {children}
    </span>
  );
}
