import { useId } from "react";

const CONTROL =
  "w-full rounded-xl border border-hairline bg-sunken px-3.5 text-sm text-ink outline-none transition placeholder:text-ink-faint focus:border-accent focus:bg-surface disabled:opacity-60";

export function Field({ label, hint, htmlFor, children, className = "" }) {
  return (
    <div className={className}>
      {label ? (
        <label
          htmlFor={htmlFor}
          className="mb-1.5 block text-sm font-medium text-ink-soft"
        >
          {label}
        </label>
      ) : null}
      {children}
      {hint ? <p className="mt-1.5 text-xs text-ink-faint">{hint}</p> : null}
    </div>
  );
}

export function TextInput({ label, hint, className = "", id, ...rest }) {
  const generated = useId();
  const inputId = id || generated;

  return (
    <Field label={label} hint={hint} htmlFor={inputId} className={className}>
      <input
        id={inputId}
        className={`${CONTROL} h-11`}
        {...rest}
      />
    </Field>
  );
}

export function Textarea({ label, hint, className = "", id, rows = 3, ...rest }) {
  const generated = useId();
  const inputId = id || generated;

  return (
    <Field label={label} hint={hint} htmlFor={inputId} className={className}>
      <textarea
        id={inputId}
        rows={rows}
        className={`${CONTROL} resize-y py-2.5`}
        {...rest}
      />
    </Field>
  );
}

/** The select control without a label, for toolbars and filter rows. */
export function SelectControl({ className = "", children, ...rest }) {
  return (
    <div className={`relative ${className}`}>
      <select
        className={`${CONTROL} h-9 cursor-pointer appearance-none pr-9 text-sm`}
        {...rest}
      >
        {children}
      </select>
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
      >
        <path
          d="M5.5 8l4.5 4.5L14.5 8"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function Select({ label, hint, className = "", id, children, ...rest }) {
  const generated = useId();
  const inputId = id || generated;

  return (
    <Field label={label} hint={hint} htmlFor={inputId} className={className}>
      <SelectControl id={inputId} className="[&>select]:h-11" {...rest}>
        {children}
      </SelectControl>
    </Field>
  );
}

/** A money input with the currency mark sitting inside the left edge. */
export function MoneyInput({ label, hint, currency = "", className = "", id, ...rest }) {
  const generated = useId();
  const inputId = id || generated;

  return (
    <Field label={label} hint={hint} htmlFor={inputId} className={className}>
      <div className="relative">
        {currency ? (
          <span className="numeric pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-ink-faint">
            {currency}
          </span>
        ) : null}
        <input
          id={inputId}
          inputMode="decimal"
          className={`${CONTROL} numeric h-12 text-lg font-medium ${
            currency ? "pl-10" : ""
          }`}
          {...rest}
        />
      </div>
    </Field>
  );
}
