import { MdHourglassEmpty } from "react-icons/md";
import Alert from "./Alert";

/**
 * The ML service runs on a free host that sleeps when idle. This notice sets
 * expectations before a slow first request, and `MlWarmupHint` repeats it in
 * the smaller loading areas.
 */
export default function FreeTierNotice({ className = "", children }) {
  return (
    <Alert tone="info" className={className}>
      <p className="flex items-start gap-2">
        <MdHourglassEmpty
          className="mt-0.5 h-4 w-4 shrink-0"
          aria-hidden="true"
        />
        <span>
          {children || (
            <>
              AI features run on a free server that sleeps when idle. The first
              request after a break can take up to a minute to wake it — please
              be patient.
            </>
          )}
        </span>
      </p>
    </Alert>
  );
}

/** Compact version shown while a request is taking longer than usual. */
export function MlWarmupHint({ className = "" }) {
  return (
    <p className={`text-center text-xs leading-5 text-ink-faint ${className}`}>
      The free AI server may be waking up. This can take up to a minute.
    </p>
  );
}
