import { MdDonutLarge } from "react-icons/md";
import Panel from "../ui/Panel";
import Badge from "../ui/Badge";
import Money from "../ui/Money";
import EmptyState from "../ui/EmptyState";
import { useChartPalette } from "../../lib/palette";
import { formatInsightMonth } from "../../utils/insights";

export default function SpendingPatternsPanel({ patterns }) {
  const palette = useChartPalette();
  const patternColors = new Map(
    patterns.patterns.map((pattern, index) => [
      pattern.id,
      palette.series[index % palette.series.length],
    ]),
  );

  return (
    <Panel
      title="Spending patterns"
      description={`${patterns.monthsUsed} complete months grouped by category mix`}
      bodyClassName="p-5"
    >
      {patterns.currentPatternLabel ? (
        <div className="rounded-xl border border-accent/20 bg-accent-soft/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs text-ink-soft">
                {formatInsightMonth(patterns.currentMonth)} pattern
              </p>
              <p className="mt-1 text-lg font-semibold text-ink">
                {patterns.currentPatternLabel}
              </p>
            </div>
            <Money
              amount={patterns.currentTotalExpense}
              currency={patterns.currency}
              className="text-lg font-medium"
            />
          </div>
        </div>
      ) : null}

      {patterns.patterns.length === 0 ? (
        <EmptyState
          icon={MdDonutLarge}
          title="No spending pattern yet"
          description="Record expenses for a few complete months to reveal your recurring spending modes."
        />
      ) : (
        <>
          <ul className="mt-5 space-y-4">
            {patterns.patterns.map((pattern) => (
              <li key={pattern.id} className="border-t border-hairline pt-4 first:border-t-0 first:pt-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: patternColors.get(pattern.id) }}
                      />
                      <h3 className="text-sm font-semibold text-ink">{pattern.label}</h3>
                      <Badge>{pattern.monthsCount} months</Badge>
                    </div>
                    <p className="mt-1 text-xs leading-5 text-ink-soft">
                      {pattern.description}
                    </p>
                  </div>
                  <div className="text-right">
                    <Money
                      amount={pattern.averageMonthlySpend}
                      currency={patterns.currency}
                      className="text-sm font-medium"
                    />
                    <p className="text-xs text-ink-faint">monthly average</p>
                  </div>
                </div>

                <ul className="mt-3 space-y-2">
                  {pattern.topCategories.slice(0, 3).map((category) => (
                    <li key={category.categoryId} className="flex items-center gap-3 text-xs">
                      <span className="w-24 truncate text-ink-soft">
                        {category.categoryName}
                      </span>
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken">
                        <span
                          className="block h-full rounded-full"
                          style={{
                            width: `${Math.round(category.share * 100)}%`,
                            backgroundColor: patternColors.get(pattern.id),
                          }}
                        />
                      </span>
                      <span className="numeric w-9 text-right text-ink-soft">
                        {Math.round(category.share * 100)}%
                      </span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>

          {patterns.assignments.length > 0 ? (
            <div className="mt-5 border-t border-hairline pt-4">
              <p className="mb-2 text-xs text-ink-soft">Month-by-month pattern</p>
              <div className="flex flex-wrap gap-1.5">
                {patterns.assignments.map((assignment) => (
                  <span
                    key={assignment.month}
                    title={`${formatInsightMonth(assignment.month)}: ${
                      patterns.patterns.find((pattern) => pattern.id === assignment.patternId)
                        ?.label || "Unassigned"
                    }`}
                    aria-label={`${formatInsightMonth(assignment.month)} spending pattern`}
                    className="h-6 flex-1 rounded-md hover:cursor-pointer hover:opacity-80 font-mono text-center text-sm text-on-accent"
                    style={{
                      minWidth: "1.25rem",
                      backgroundColor:
                        patternColors.get(assignment.patternId) || palette.grid,
                    }}
                  >
                    {formatInsightMonth(assignment.month)}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}
    </Panel>
  );
}
