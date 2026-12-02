const TONE_CLASS = {
  neutral: "text-ink",
  income: "text-income",
  expense: "text-expense",
  accent: "text-accent-deep",
  warning: "text-warning",
  muted: "text-ink-soft",
};

/**
 * Renders a money amount in the mono face with tabular figures, so columns
 * of amounts line up on the decimal. The currency mark is held back a step
 * so the digits read first.
 */
export default function Money({
  amount,
  currency = "",
  sign = null,
  tone = "neutral",
  className = "",
}) {
  const value = Number(amount ?? 0);
  const prefix = sign === "positive" ? "+" : sign === "negative" ? "-" : value < 0 ? "-" : "";

  return (
    <span className={`numeric ${TONE_CLASS[tone] || TONE_CLASS.neutral} ${className}`}>
      {prefix}
      {currency ? (
        <>
          <span className="opacity-70">{currency}</span>{" "}
        </>
      ) : null}
      {Math.abs(value).toLocaleString()}
    </span>
  );
}
