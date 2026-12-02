const TONE = {
  error: "border-expense/40 bg-expense-soft text-expense",
  success: "border-income/40 bg-income-soft text-income",
  info: "border-hairline bg-sunken text-ink-soft",
};

export default function Alert({ tone = "info", className = "", children }) {
  return (
    <div
      role="status"
      className={`rounded-xl border px-4 py-3 text-sm ${
        TONE[tone] || TONE.info
      } ${className}`}
    >
      {children}
    </div>
  );
}
