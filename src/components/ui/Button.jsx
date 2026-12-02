const VARIANT = {
  primary:
    "bg-accent-fill text-on-accent hover:bg-accent-deep border border-transparent",
  secondary:
    "bg-surface text-ink border border-hairline hover:border-hairline-strong hover:bg-sunken",
  ghost:
    "bg-transparent text-ink-soft border border-transparent hover:bg-sunken hover:text-ink",
  danger:
    "bg-transparent text-expense border border-expense hover:bg-expense-soft",
};

const SIZE = {
  sm: "h-9 px-3.5 text-sm rounded-lg gap-1.5",
  md: "h-11 px-4 text-sm rounded-xl gap-2",
  lg: "h-12 px-5 text-[15px] rounded-xl gap-2",
  icon: "h-9 w-9 rounded-lg justify-center",
};

export default function Button({
  variant = "secondary",
  size = "md",
  className = "",
  type = "button",
  children,
  ...rest
}) {
  return (
    <button
      type={type}
      className={`inline-flex items-center cursor-pointer font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${
        VARIANT[variant] || VARIANT.secondary
      } ${SIZE[size] || SIZE.md} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
