import { useState } from "react";
import { MdCheckCircleOutline, MdWarning } from "react-icons/md";
import { useTransactions } from "../../contexts/TransactionContext";
import useMlQuery from "../../hooks/useMlQuery";
import { getAnomalies } from "../../services/anomalies";
import { getMlSource } from "../../lib/mlApi";
import Panel from "../ui/Panel";
import Alert from "../ui/Alert";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import Money from "../ui/Money";
import Spinner from "../ui/Spinner";
import EmptyState from "../ui/EmptyState";
import { MlWarmupHint } from "../ui/FreeTierNotice";
import { SelectControl } from "../ui/Field";

function severityTone(severity) {
  if (severity === "high") return "expense";
  if (severity === "medium") return "warning";
  return "neutral";
}

export default function AnomaliesPanel() {
  const { currency } = useTransactions();
  const [lookbackDays, setLookbackDays] = useState(90);
  const source = getMlSource();

  const { data, meta, loading, slow, error, refresh } = useMlQuery({
    key: `anomalies:${lookbackDays}:${source}`,
    request: (signal) => getAnomalies({ signal, lookbackDays }),
  });

  return (
    <Panel
      title="Unusual spending"
      description="Transactions that stand out from your normal pattern"
      action={
        <SelectControl
          value={lookbackDays}
          onChange={(event) => setLookbackDays(Number(event.target.value))}
          aria-label="Anomaly lookback period"
        >
          <option value={30}>30 days</option>
          <option value={90}>90 days</option>
          <option value={365}>1 year</option>
        </SelectControl>
      }
      bodyClassName="px-5 pb-5 pt-4"
    >
      {meta?.insufficientData ? (
        <Alert tone="info" className="mb-4">
          More history will make unusual-spending detection more reliable.
        </Alert>
      ) : null}

      {loading && !data ? (
        <div className="flex h-56 flex-col items-center justify-center">
          <Spinner />
          {slow ? <MlWarmupHint className="mt-3 px-6" /> : null}
        </div>
      ) : error && !data ? (
        <div className="py-6">
          <Alert tone="error">{error.message}</Alert>
          <Button variant="secondary" size="sm" className="mt-3" onClick={refresh}>
            Try again
          </Button>
        </div>
      ) : data?.anomalies?.length ? (
        <>
          <ul className="divide-y divide-hairline">
            {data.anomalies.slice(0, 6).map((item) => (
              <li key={item.transactionId} className="py-3.5 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-ink">{item.categoryName}</p>
                      <Badge tone={severityTone(item.severity)}>
                        <MdWarning className="h-3 w-3" />
                        {item.severity}
                      </Badge>
                    </div>
                    <p className="numeric mt-0.5 text-xs text-ink-faint">{item.date}</p>
                  </div>
                  <Money
                    amount={item.amount}
                    currency={currency}
                    tone="expense"
                    className="shrink-0 text-sm font-medium"
                  />
                </div>
                <p className="mt-1.5 text-xs leading-5 text-ink-soft">{item.reason}</p>
              </li>
            ))}
          </ul>
          <p className="numeric mt-4 border-t border-hairline pt-3 text-xs text-ink-faint">
            Checked {data.checked} transactions over {data.lookbackDays} days.
          </p>
        </>
      ) : (
        <EmptyState
          icon={MdCheckCircleOutline}
          title="Nothing unusual found"
          description={
            data?.checked
              ? `All ${data.checked} checked transactions fit your recent spending pattern.`
              : "Unusual transactions will be flagged here once there is enough history."
          }
        />
      )}
    </Panel>
  );
}
