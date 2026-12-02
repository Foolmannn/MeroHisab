import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useChartPalette } from "../../lib/palette";

export default function MainChart({ data, days }) {
  const palette = useChartPalette();

  const processData = () => {
    const dailyMap = {};
    const now = new Date();

    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(now.getDate() - i);
      const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      dailyMap[label] = { name: label, income: 0, spending: 0 };
    }

    data.forEach((t) => {
      const tDate = new Date(t.date);
      const label = tDate.toLocaleDateString("en-US", { month: "short", day: "numeric" });

      if (dailyMap[label]) {
        const amt = Number(t.amount || 0);
        if (t.type === "income" || t.type === "borrow") {
          dailyMap[label].income += amt;
        } else {
          dailyMap[label].spending += amt;
        }
      }
    });

    return Object.values(dailyMap);
  };

  const chartData = processData();

  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="fillIncome" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={palette.income} stopOpacity={0.16} />
            <stop offset="100%" stopColor={palette.income} stopOpacity={0} />
          </linearGradient>
          <linearGradient id="fillSpending" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={palette.expense} stopOpacity={0.16} />
            <stop offset="100%" stopColor={palette.expense} stopOpacity={0} />
          </linearGradient>
        </defs>

        <CartesianGrid stroke={palette.grid} vertical={false} />

        <XAxis
          dataKey="name"
          axisLine={false}
          tickLine={false}
          tick={{ fill: palette.axis, fontSize: 11 }}
          minTickGap={24}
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
          contentStyle={{
            backgroundColor: palette.tooltipBg,
            border: "none",
            borderRadius: 12,
            color: palette.tooltipText,
            fontSize: 12,
            padding: "8px 12px",
          }}
          labelStyle={{ color: palette.tooltipText, marginBottom: 4 }}
          itemStyle={{ color: palette.tooltipText }}
          formatter={(value, name) => [
            <span key={name} className="numeric">
              {Number(value).toLocaleString()}
            </span>,
            name === "income" ? "In" : "Out",
          ]}
        />

        <Area
          type="monotone"
          dataKey="income"
          stroke={palette.income}
          strokeWidth={2}
          fill="url(#fillIncome)"
          dot={false}
          activeDot={{ r: 3.5, strokeWidth: 0 }}
        />

        <Area
          type="monotone"
          dataKey="spending"
          stroke={palette.expense}
          strokeWidth={2}
          fill="url(#fillSpending)"
          dot={false}
          activeDot={{ r: 3.5, strokeWidth: 0 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
