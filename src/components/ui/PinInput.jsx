import { useId } from "react";

/**
 * A single 4-digit PIN field. Renders as one input with wide letter spacing
 * so it reads like four boxes while staying simple to wire up and autofill.
 */
export default function PinInput({
  label,
  value = "",
  onChange,
  invalid = false,
  autoFocus = false,
  className = "",
  id,
  ...rest
}) {
  const generated = useId();
  const inputId = id || generated;

  const handleChange = (event) => {
    const digits = event.target.value.replace(/\D/g, "").slice(0, 4);
    onChange?.(digits);
  };

  return (
    <div className={className}>
      {label ? (
        <label
          htmlFor={inputId}
          className="mb-1.5 block text-sm font-medium text-ink-soft"
        >
          {label}
        </label>
      ) : null}
      <input
        id={inputId}
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={4}
        placeholder="••••"
        value={value}
        onChange={handleChange}
        autoFocus={autoFocus}
        className={`numeric h-12 w-full rounded-xl border bg-sunken text-center text-lg tracking-[0.6em] text-ink outline-none transition placeholder:tracking-[0.3em] placeholder:text-ink-faint focus:bg-surface ${
          invalid
            ? "border-expense focus:border-expense"
            : "border-hairline focus:border-accent"
        }`}
        {...rest}
      />
    </div>
  );
}