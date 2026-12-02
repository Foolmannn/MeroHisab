import Card from "./Card";

/** A card with a titled header band and an optional action on the right. */
export default function Panel({
  title,
  description,
  action,
  children,
  bodyClassName = "",
  className = "",
}) {
  return (
    <Card className={`overflow-hidden ${className}`}>
      {title || action ? (
        <div className="flex items-start justify-between gap-4 border-b border-hairline px-5 py-4">
          <div className="min-w-0">
            {title ? (
              <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
            ) : null}
            {description ? (
              <p className="mt-0.5 text-xs text-ink-soft">{description}</p>
            ) : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}
      <div className={bodyClassName}>{children}</div>
    </Card>
  );
}
