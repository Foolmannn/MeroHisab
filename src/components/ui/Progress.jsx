const FILL = {
  income: "bg-income",
  expense: "bg-expense",
  warning: "bg-warning",
  accent: "bg-accent",
  neutral: "bg-ink-faint",
};

export default function Progress({
  value = 0,
  tone = "accent",
  size = "sm",
  label,
  className = "",
}) {
  const percent = Math.max(0, Math.min(100, Number(value) || 0));
  const height = size === "md" ? "h-2.5" : "h-2";

  return (
    <div
      className={`w-full overflow-hidden rounded-full bg-sunken ${height} ${className}`}
      role="progressbar"
      aria-valuenow={Math.round(percent)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-500 ease-out ${
          FILL[tone] || FILL.accent
        }`}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
