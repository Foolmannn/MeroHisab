/** A leaf of paper laid on the canvas. Hairline border, no shadow. */
export default function Card({ className = "", children, ...rest }) {
  return (
    <div
      className={`rounded-2xl border border-hairline bg-surface ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
