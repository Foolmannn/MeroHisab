import { MdFavoriteBorder } from "react-icons/md";
import Panel from "../ui/Panel";
import Badge from "../ui/Badge";
import Progress from "../ui/Progress";
import EmptyState from "../ui/EmptyState";
import { useChartPalette } from "../../lib/palette";
import { healthGradeTone, healthScoreTone } from "../../utils/insights";

const RADIUS = 52;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function HealthScoreCard({ health }) {
  const palette = useChartPalette();
  const score = Math.max(0, Math.min(100, health.score || 0));
  const hasData = health.components.length > 0;
  const ringColor = !hasData
    ? palette.axis
    : score >= 70
      ? palette.income
      : score >= 55
        ? palette.series[2]
        : palette.expense;

  return (
    <Panel
      title="Financial health"
      description={`${health.periodMonths} complete months, explained component by component`}
      bodyClassName="p-5"
    >
      <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
        <div
          className="relative h-36 w-36 shrink-0"
          role="img"
          aria-label={`Financial health score ${Math.round(score)} out of 100, grade ${health.grade}`}
        >
          <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
            <circle
              cx="64"
              cy="64"
              r={RADIUS}
              fill="none"
              stroke={palette.grid}
              strokeWidth="10"
            />
            <circle
              cx="64"
              cy="64"
              r={RADIUS}
              fill="none"
              stroke={ringColor}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - score / 100)}
              className="transition-[stroke-dashoffset] duration-700 ease-out"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="numeric text-4xl font-semibold tracking-tight text-ink">
              {Math.round(score)}
            </span>
            <span className="text-xs text-ink-faint">out of 100</span>
          </div>
        </div>

        <div className="min-w-0 text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <Badge tone={healthGradeTone(health.grade)}>Grade {health.grade}</Badge>
            <span className="text-sm font-medium text-ink">{health.status}</span>
          </div>
          <p className="mt-2 max-w-md text-sm leading-6 text-ink-soft">
            {hasData
              ? "Each measure contributes to the score. When a measure has no data, its weight is shared across the others."
              : "Add a few months of income and expenses to calculate your score."}
          </p>
        </div>
      </div>

      {hasData ? (
        <ul className="mt-6 space-y-4 border-t border-hairline pt-5">
          {health.components.map((component) => (
            <li key={component.key}>
              <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-sm font-medium text-ink">
                  {component.label}
                  <span className="numeric ml-2 text-xs font-normal text-ink-faint">
                    {Math.round(component.weightUsed * 100)}% weight
                  </span>
                </span>
                <span className="numeric text-sm font-medium text-ink">
                  {Math.round(component.score)}
                </span>
              </div>
              <Progress
                value={component.score}
                tone={healthScoreTone(component.score)}
                label={`${component.label} score`}
              />
              <p className="mt-1.5 text-xs leading-5 text-ink-soft">
                {component.explanation}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={MdFavoriteBorder}
          title="Not enough history yet"
          description="Your health score will appear once complete monthly transactions are available."
        />
      )}
    </Panel>
  );
}
