import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { useChartPalette } from "../../lib/palette";

export default function CategoryPieChart({ data, currency }) {
  const palette = useChartPalette();

  const processData = () => {
    const categories = {};
    let total = 0;

    data
      .filter((t) => t.type === "expense" || t.type === "lend")
      .forEach((t) => {
        const cat = t.category || "Other";
        const amt = Number(t.amount || 0);
        categories[cat] = (categories[cat] || 0) + amt;
        total += amt;
      });

    return {
      chartData: Object.keys(categories).map((name) => ({
        name,
        value: categories[name],
      })),
      total,
    };
  };

  const { chartData, total } = processData();

  return (
    <div className="flex h-full flex-col">
      <div className="relative mx-auto h-[200px] w-full max-w-[260px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartData}
              cx="50%"
              cy="50%"
              innerRadius={62}
              outerRadius={86}
              paddingAngle={2}
              dataKey="value"
              stroke="none"
              isAnimationActive={false}
            >
              {chartData.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={palette.series[index % palette.series.length]}
                />
              ))}
            </Pie>
            <Tooltip
              wrapperStyle={{ zIndex: 20 }}
              allowEscapeViewBox={{ x: true, y: true }}
              contentStyle={{
                backgroundColor: palette.tooltipBg,
                color: palette.tooltipText,
                border: "none",
                borderRadius: 12,
                fontSize: 12,
                padding: "8px 12px",
              }}
              itemStyle={{ color: palette.tooltipText }}
              formatter={(value) => [
                <span className="numeric">
                  {currency}
                  {Number(value).toLocaleString()}
                </span>,
                "Spent",
              ]}
            />
          </PieChart>
        </ResponsiveContainer>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="numeric text-xl font-medium text-ink">
            {currency}
            {total.toLocaleString()}
          </span>
          <span className="mt-0.5 text-xs text-ink-soft">Total spent</span>
        </div>
      </div>

      {chartData.length > 0 ? (
        <ul className="mt-5 space-y-2">
          {chartData.map((entry, index) => {
            const percentage =
              total > 0 ? ((entry.value / total) * 100).toFixed(0) : 0;

            return (
              <li
                key={entry.name}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{
                      backgroundColor: palette.series[index % palette.series.length],
                    }}
                  />
                  <span className="truncate text-ink-soft">{entry.name}</span>
                </span>
                <span className="numeric shrink-0 text-ink">{percentage}%</span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
