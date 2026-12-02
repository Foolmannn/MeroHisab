import { Link } from "react-router-dom";
import { MdAutoAwesome } from "react-icons/md";
import { useInsights } from "../../contexts/InsightsContext";
import Panel from "../ui/Panel";
import Badge from "../ui/Badge";
import Spinner from "../ui/Spinner";
import Money from "../ui/Money";
import {
  formatInsightMonth,
  goalStatus,
  healthGradeTone,
} from "../../utils/insights";

export default function InsightsWidget() {
  const { summary, loading, error, isDemo } = useInsights();

  if (loading && !summary) {
    return (
      <Panel title="AI insights" bodyClassName="flex justify-center p-5">
        <Spinner />
      </Panel>
    );
  }

  if (error || !summary) return null;

  const { health, patterns, savings } = summary;
  const hasData =
    health.components.length > 0 ||
    patterns.patterns.length > 0 ||
    savings.goals.length > 0;
  if (!hasData) return null;

  const attentionGoal =
    savings.goals.find((goal) =>
      ["at_risk", "overdue", "stalled"].includes(goal.status),
    ) || savings.goals.find((goal) => goal.status === "on_track");
  const goalState = attentionGoal ? goalStatus(attentionGoal.status) : null;

  return (
    <Panel
      title="AI insights"
      description={isDemo ? "Synthetic demo data" : "Latest analysis of your complete months"}
      action={
        <Link
          to="/insights"
          className="text-sm font-medium text-accent-deep transition-colors hover:text-accent"
        >
          Open insights
        </Link>
      }
      bodyClassName="p-5"
    >
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <div>
          <p className="flex items-center gap-1.5 text-xs text-ink-soft">
            <MdAutoAwesome className="h-3.5 w-3.5 text-accent" />
            Financial health
          </p>
          <div className="mt-2 flex items-center gap-2">
            <span className="numeric text-2xl font-semibold text-ink">
              {Math.round(health.score)}
            </span>
            <Badge tone={healthGradeTone(health.grade)}>{health.grade}</Badge>
          </div>
          <p className="mt-1 text-xs text-ink-soft">{health.status}</p>
        </div>

        <div className="sm:border-l sm:border-hairline sm:pl-5">
          <p className="text-xs text-ink-soft">Current spending pattern</p>
          <p className="mt-2 text-sm font-semibold text-ink">
            {patterns.currentPatternLabel || "Not enough history"}
          </p>
          {patterns.currentMonth ? (
            <p className="mt-1 text-xs text-ink-soft">
              {formatInsightMonth(patterns.currentMonth)} ·{" "}
              <Money
                amount={patterns.currentTotalExpense}
                currency={patterns.currency}
              />
            </p>
          ) : null}
        </div>

        <div className="sm:border-l sm:border-hairline sm:pl-5">
          <p className="text-xs text-ink-soft">Savings outlook</p>
          {attentionGoal ? (
            <>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <p className="truncate text-sm font-semibold text-ink">
                  {attentionGoal.name}
                </p>
                <Badge tone={goalState.tone}>{goalState.label}</Badge>
              </div>
              <p className="mt-1 text-xs text-ink-soft">
                {attentionGoal.projectedDate
                  ? `Projected ${formatInsightMonth(attentionGoal.projectedDate)}`
                  : "No completion projection yet"}
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-ink-soft">Create a goal to see a projection.</p>
          )}
        </div>
      </div>
    </Panel>
  );
}
