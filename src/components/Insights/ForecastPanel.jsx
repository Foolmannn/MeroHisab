import { useMemo, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { MdShowChart } from "react-icons/md";
import { useTransactions } from "../../contexts/TransactionContext";
import useMlQuery from "../../hooks/useMlQuery";
import { getExpenseForecast } from "../../services/forecast";
import { getMlSource } from "../../lib/mlApi";
import { useChartPalette } from "../../lib/palette";
import { formatInsightMonth } from "../../utils/insights";
import Panel from "../ui/Panel";
import Alert from "../ui/Alert";
import Button from "../ui/Button";
import Spinner from "../ui/Spinner";
import EmptyState from "../ui/EmptyState";
import { MlWarmupHint } from "../ui/FreeTierNotice";
import { SelectControl } from "../ui/Field";

function ForecastTooltip({ active, payload, currency, palette }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;

  return (
    <div
      className="rounded-xl px-3 py-2 text-xs shadow-lg"
      style={{ backgroundColor: palette.tooltipBg, color: palette.tooltipText }}
    >
      <p className="mb-1 font-medium">{point.label}</p>
      {point.actual != null ? (
        <p className="numeric">Actual {currency}{Number(point.actual).toLocaleString()}</p>
      ) : null}
      {point.projected != null ? (
        <p className="numeric">Forecast {currency}{Number(point.projected).toLocaleString()}</p>
      ) : null}
      {point.bandBase != null ? (
        <p className="numeric opacity-80">
          Range {currency}{Number(point.bandBase).toLocaleString()}–{currency}
          {Number(point.bandBase + point.bandRange).toLocaleString()}
        </p>
      ) : null}
    </div>
  );
}

export default function ForecastPanel() {
  const { categories, currency } = useTransactions();
  const palette = useChartPalette();
  const [periods, setPeriods] = useState(3);
  const [categoryId, setCategoryId] = useState("");
  const source = getMlSource();

  const { data, meta, loading, slow, error, refresh } = useMlQuery({
    key: `forecast:${periods}:${categoryId}:${source}`,
    request: (signal) =>
      getExpenseForecast({ signal, periods, categoryId: categoryId || undefined }),
  });

  const chartData = useMemo(() => {
    if (!data) return [];
    const history = data.history.map((point) => ({
      month: point.month,
      label: formatInsightMonth(point.month),
      actual: point.amount,
      projected: null,
      bandBase: null,
      bandRange: null,
    }));
    const forecast = data.forecast.map((point) => ({
      month: point.month,
      label: formatInsightMonth(point.month),
      actual: null,
      projected: point.amount,
      bandBase: point.lower,
      bandRange: Math.max(0, point.upper - point.lower),
    }));

    // Join the two lines at the last observed month.
    if (history.length && forecast.length) {
      history[history.length - 1].projected = history[history.length - 1].actual;
    }
    return [...history, ...forecast];
  }, [data]);

  const expenseCategories = categories.filter((item) => item.kind === "expense");
  const hasForecast = data?.forecast?.length > 0;

  return (
    <Panel
      title="Expense forecast"
      description="Monthly history with a projected range"
      action={
        <div className="flex flex-wrap gap-2">
          <SelectControl
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            aria-label="Forecast category"
          >
            <option value="">All expenses</option>
            {expenseCategories.map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </SelectControl>
          <SelectControl
            value={periods}
            onChange={(event) => setPeriods(Number(event.target.value))}
            aria-label="Forecast periods"
          >
            <option value={3}>3 months</option>
            <option value={6}>6 months</option>
            <option value={12}>12 months</option>
          </SelectControl>
        </div>
      }
      bodyClassName="px-5 pb-5 pt-4"
    >
      {meta?.insufficientData ? (
        <Alert tone="info" className="mb-4">
          The forecast has limited history, so treat the range as approximate.
        </Alert>
      ) : null}

      {loading && !data ? (
        <div className="flex h-64 flex-col items-center justify-center">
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
      ) : !hasForecast ? (
        <EmptyState
          icon={MdShowChart}
          title="Not enough history to forecast"
          description="Keep recording monthly expenses and the projection will appear here."
        />
      ) : (
        <>
          <div className="h-64 w-full" aria-label="Expense history and forecast chart">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid stroke={palette.grid} vertical={false} />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: palette.axis, fontSize: 11 }}
                  minTickGap={20}
                  dy={8}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: palette.axis, fontSize: 11 }}
                  width={54}
                  tickFormatter={(value) =>
                    value >= 1000 ? `${Math.round(value / 1000)}k` : value
                  }
                />
                <Tooltip
                  cursor={{ stroke: palette.grid, strokeWidth: 1 }}
                  content={<ForecastTooltip currency={currency} palette={palette} />}
                />
                <Area
                  type="monotone"
                  dataKey="bandBase"
                  stackId="confidence"
                  stroke="none"
                  fill="transparent"
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="bandRange"
                  stackId="confidence"
                  stroke="none"
                  fill={palette.accent}
                  fillOpacity={0.14}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="actual"
                  stroke={palette.expense}
                  strokeWidth={2}
                  dot={false}
                  connectNulls={false}
                />
                <Line
                  type="monotone"
                  dataKey="projected"
                  stroke={palette.accent}
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  dot={{ r: 2.5, strokeWidth: 0, fill: palette.accent }}
                  connectNulls={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4 text-xs text-ink-soft">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-2">
                <span className="h-0.5 w-5" style={{ backgroundColor: palette.expense }} />
                Actual
              </span>
              <span className="flex items-center gap-2">
                <span
                  className="h-0 w-5 border-t-2 border-dashed"
                  style={{ borderColor: palette.accent }}
                />
                Forecast
              </span>
            </div>
            <span className="numeric">
              {data.model}
              {data.mae != null ? ` · typical error ${currency}${Math.round(data.mae).toLocaleString()}` : ""}
            </span>
          </div>
        </>
      )}
    </Panel>
  );
}
