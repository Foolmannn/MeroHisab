export default function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className = "",
}) {
  return (
    <div className={`px-6 py-12 text-center ${className}`}>
      {Icon ? (
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-sunken text-ink-faint">
          <Icon className="h-6 w-6" />
        </div>
      ) : null}
      {title ? (
        <p className="text-[15px] font-medium text-ink">{title}</p>
      ) : null}
      {description ? (
        <p className="mx-auto mt-1 max-w-sm text-sm text-ink-soft">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
