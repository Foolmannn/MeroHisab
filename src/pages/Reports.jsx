import { useCallback, useEffect, useMemo, useState } from "react";
import {
  MdTrendingUp,
  MdTrendingDown,
  MdFileDownload,
  MdAnalytics,
  MdAccountBalanceWallet,
  MdSwapHoriz,
} from "react-icons/md";
import { useTransactions } from "../contexts/TransactionContext";
import {
  getCategoryBreakdown,
  getMonthlyTrend,
  getPeriodSummary,
  listReportTransactions,
  rangeToDates,
} from "../services/reports";
import { useChartPalette } from "../lib/palette";
import PageShell from "../components/ui/PageShell";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import Button from "../components/ui/Button";
import Alert from "../components/ui/Alert";
import Badge from "../components/ui/Badge";
import Progress from "../components/ui/Progress";
import Spinner from "../components/ui/Spinner";
import EmptyState from "../components/ui/EmptyState";
import Money from "../components/ui/Money";
import FreeTierNotice from "../components/ui/FreeTierNotice";
import ForecastPanel from "../components/Insights/ForecastPanel";
import AnomaliesPanel from "../components/Insights/AnomaliesPanel";

const RANGES = [
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly", label: "Yearly" },
  { value: "all", label: "All time" },
];

const EMPTY_SUMMARY = {
  totalIncome: 0,
  totalExpense: 0,
  netBalance: 0,
  transactionCount: 0,
  borrowedTotal: 0,
  lentTotal: 0,
  borrowedOutstanding: 0,
  lentOutstanding: 0,
  loanRepaidTotal: 0,
};

export default function ReportsSection() {
  const { currency } = useTransactions();
  const palette = useChartPalette();
  const [range, setRange] = useState("monthly");
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [breakdown, setBreakdown] = useState([]);
  const [trend, setTrend] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const dates = useMemo(() => rangeToDates(range), [range]);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [summaryRows, breakdownRows, trendRows] = await Promise.all([
        getPeriodSummary(dates.start, dates.end),
        getCategoryBreakdown(dates.start, dates.end),
        getMonthlyTrend(6),
      ]);

      setSummary(summaryRows);
      setBreakdown(breakdownRows);
      setTrend(trendRows);
    } catch (err) {
      setError(err.message || "Could not load report data.");
    } finally {
      setLoading(false);
    }
  }, [dates.start, dates.end]);

  useEffect(() => {
    load();
  }, [load]);

  const exportToCSV = async () => {
    try {
      setError("");
      const rows = await listReportTransactions(dates.start, dates.end);

      if (rows.length === 0) {
        alert("There is nothing to export for this period.");
        return;
      }

      const escape = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
      const header = ["Date", "Category", "Description", "Amount", "Type"];
      const lines = rows.map((row) =>
        [
          row.date,
          row.category?.name || "Other",
          row.note || row.source || "",
          row.amount,
          row.type,
        ]
          .map(escape)
          .join(","),
      );

      const blob = new Blob([[header.join(","), ...lines].join("\n")], {
        type: "text/csv;charset=utf-8;",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `MeroHisab_Report_${range}_${dates.start}_to_${dates.end}.csv`;
      link.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || "Could not export the report.");
    }
  };

  const maxTrendValue = Math.max(
    1,
    ...trend.map((row) => Math.max(row.income, row.expense)),
  );

  return (
    <PageShell>
      <PageHeader
        title="Financial reports"
        description={`${dates.start} to ${dates.end}`}
        actions={
          <div className="flex rounded-xl border border-hairline bg-surface p-1 ">
            {RANGES.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setRange(option.value)}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-sm transition-colors ${
                  range === option.value
                    ? "bg-accent-soft font-medium text-accent-deep"
                    : "text-ink-soft hover:text-ink"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        }
        className="mb-6"
      />

      {error ? (
        <Alert tone="error" className="mb-4">
          {error}
        </Alert>
      ) : null}

      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Stat
            label="Total income"
            icon={MdTrendingUp}
            iconClass="bg-income-soft text-income"
            amount={summary.totalIncome}
            currency={currency}
          />
          <Stat
            label="Total expenses"
            icon={MdTrendingDown}
            iconClass="bg-expense-soft text-expense"
            amount={summary.totalExpense}
            currency={currency}
          />
          <Stat
            label="Net balance"
            icon={MdAnalytics}
            iconClass="bg-sunken text-ink-soft"
            amount={summary.netBalance}
            currency={currency}
            tone={summary.netBalance >= 0 ? "income" : "expense"}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Stat
            label="Borrowed, still owed"
            icon={MdAccountBalanceWallet}
            iconClass="bg-expense-soft text-expense"
            amount={summary.borrowedOutstanding}
            currency={currency}
            hint={`${summary.borrowedTotal.toLocaleString()} borrowed in this period`}
          />
          <Stat
            label="Lent, not yet returned"
            icon={MdSwapHoriz}
            iconClass="bg-accent-soft text-accent-deep"
            amount={summary.lentOutstanding}
            currency={currency}
            hint={`${summary.lentTotal.toLocaleString()} lent in this period`}
          />
          <Stat
            label="Repaid in this period"
            icon={MdTrendingUp}
            iconClass="bg-income-soft text-income"
            amount={summary.loanRepaidTotal}
            currency={currency}
          />
        </div>

        <div className="grid grid-cols-12 gap-4">
          <div className="col-span-12 lg:col-span-7">
            <Panel
              title="Last six months"
              description="Money in against money out"
              bodyClassName="px-5 pb-5 pt-6"
            >
              {trend.length === 0 ? (
                <div className="flex h-48 items-center justify-center text-sm text-ink-soft">
                  No trend data yet.
                </div>
              ) : (
                <div className="flex h-52 items-end gap-2 sm:gap-3">
                  {trend.map((row) => (
                    <div
                      key={row.month}
                      className="flex h-full flex-1 flex-col items-center justify-end gap-2"
                      title={`${row.month}: in ${row.income}, out ${row.expense}`}
                    >
                      <div className="flex h-full w-full items-end justify-center gap-1">
                        <div
                          className="w-3 rounded-t-sm sm:w-5"
                          style={{
                            height: `${(row.income / maxTrendValue) * 100}%`,
                            backgroundColor: palette.income,
                          }}
                        />
                        <div
                          className="w-3 rounded-t-sm sm:w-5"
                          style={{
                            height: `${(row.expense / maxTrendValue) * 100}%`,
                            backgroundColor: palette.expense,
                          }}
                        />
                      </div>
                      <span className="numeric shrink-0 text-[11px] text-ink-faint">
                        {new Date(`${row.month}T00:00:00`).toLocaleDateString(
                          undefined,
                          { month: "short" },
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-5 flex items-center gap-5 border-t border-hairline pt-4 text-sm">
                <span className="flex items-center gap-2 text-ink-soft">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: palette.income }}
                  />
                  In
                </span>
                <span className="flex items-center gap-2 text-ink-soft">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: palette.expense }}
                  />
                  Out
                </span>
              </div>
            </Panel>
          </div>

          <div className="col-span-12 lg:col-span-5">
            <Panel
              title="Spending by category"
              description="Where the money went in this period"
              action={
                <Button variant="ghost" size="sm" onClick={exportToCSV}>
                  <MdFileDownload className="h-4 w-4" />
                  Export CSV
                </Button>
              }
              bodyClassName="px-5 pb-5 pt-4"
            >
              {breakdown.length === 0 ? (
                <div className="flex h-48 items-center justify-center text-sm text-ink-soft">
                  No spending in this period.
                </div>
              ) : (
                <ul className="space-y-4">
                  {breakdown.slice(0, 8).map((row) => (
                    <li key={row.categoryId || row.categoryName}>
                      <div className="mb-1.5 flex items-baseline justify-between gap-3">
                        <span className="truncate text-sm text-ink">
                          {row.categoryName}
                        </span>
                        <span className="numeric shrink-0 text-sm text-ink-soft">
                          {row.total.toLocaleString()}
                        </span>
                      </div>
                      <Progress
                        value={row.percent}
                        tone="accent"
                        label={`${row.categoryName} share`}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <div className="col-span-12">
            <FreeTierNotice />
          </div>

          <div className="col-span-12 lg:col-span-7">
            <ForecastPanel />
          </div>

          <div className="col-span-12 lg:col-span-5">
            <AnomaliesPanel />
          </div>

          <div className="col-span-12">
            <Panel
              title="Transaction details"
              description={`${summary.transactionCount} transaction${summary.transactionCount === 1 ? "" : "s"} in this period`}
              bodyClassName="px-2 pb-2"
            >
              <TransactionTable
                start={dates.start}
                end={dates.end}
                currency={currency}
                loading={loading}
              />
            </Panel>
          </div>
        </div>
      </div>
    </PageShell>
  );
}

function Stat({ label, icon: Icon, iconClass, amount, currency, tone, hint }) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-2xl border border-hairline bg-surface p-5">
      <div className="min-w-0">
        <p className="text-sm text-ink-soft">{label}</p>
        <Money
          amount={amount}
          currency={currency}
          tone={tone}
          className="mt-1 block text-xl font-medium tracking-tight text-ink"
        />
        {hint ? <p className="mt-1 text-xs text-ink-faint">{hint}</p> : null}
      </div>
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconClass}`}
      >
        <Icon className="h-5 w-5" />
      </span>
    </div>
  );
}

function TransactionTable({ start, end, currency, loading }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    listReportTransactions(start, end)
      .then((data) => {
        if (active) setRows(data);
      })
      .catch((err) => {
        if (active) setError(err.message || "Could not load transactions.");
      });

    return () => {
      active = false;
    };
  }, [start, end]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Spinner />
      </div>
    );
  }

  if (error) {
    return <div className="py-6 text-center text-sm text-expense">{error}</div>;
  }

  if (rows.length === 0) {
    return (
      <EmptyState
        title="No transactions in this period"
        description="Pick a wider range to see more."
      />
    );
  }

  return (
    <div className="quiet-scroll max-h-96 overflow-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="sticky top-0 bg-surface text-xs text-ink-soft">
          <tr className="border-b border-hairline">
            <th className="px-3 py-2.5 text-left font-medium">Date</th>
            <th className="px-3 py-2.5 text-left font-medium">Category</th>
            <th className="px-3 py-2.5 text-left font-medium">Description</th>
            <th className="px-3 py-2.5 text-right font-medium">Amount</th>
            <th className="px-3 py-2.5 text-right font-medium">Type</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-hairline last:border-b-0">
              <td className="numeric px-3 py-3 whitespace-nowrap text-ink-soft">
                {row.date}
              </td>
              <td className="px-3 py-3 font-medium whitespace-nowrap text-ink">
                {row.category?.name || "Other"}
              </td>
              <td className="max-w-48 truncate px-3 py-3 text-ink-soft">
                {row.note || row.source || "—"}
              </td>
              <td className="px-3 py-3 text-right whitespace-nowrap">
                <Money
                  amount={row.amount}
                  currency={currency}
                  sign={row.type === "expense" ? "-" : "+"}
                  tone={row.type === "expense" ? "expense" : "income"}
                  className="font-medium"
                />
              </td>
              <td className="px-3 py-3 text-right whitespace-nowrap">
                <Badge tone={row.type === "income" ? "income" : "expense"}>
                  {row.type}
                </Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
