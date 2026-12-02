import { useState } from "react";
import { useTransactions } from "../../contexts/TransactionContext";
import { SelectControl } from "../ui/Field";
import Panel from "../ui/Panel";
import MainChart from "../Charts/MainChart";

const RANGES = [
  { value: 7, label: "Last 7 days" },
  { value: 30, label: "Last 30 days" },
  { value: 90, label: "Last 3 months" },
];

export default function ChartSection() {
  const { transactions } = useTransactions();
  const [days, setDays] = useState(30);

  return (
    <Panel
      title="Spending trends"
      description="Money in and money out, day by day"
      action={
        <SelectControl
          value={days}
          onChange={(event) => setDays(Number(event.target.value))}
          aria-label="Chart period"
        >
          {RANGES.map((range) => (
            <option key={range.value} value={range.value}>
              {range.label}
            </option>
          ))}
        </SelectControl>
      }
      bodyClassName="px-1 pb-3 pt-4 sm:px-3"
    >
      <div className="h-64 w-full">
        {transactions?.length > 0 ? (
          <MainChart data={transactions} days={days} />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-ink-soft">
            No entries in this period yet.
          </div>
        )}
      </div>
    </Panel>
  );
}
