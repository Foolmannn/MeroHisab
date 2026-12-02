import { Link } from "react-router-dom";
import { MdFlag } from "react-icons/md";
import Panel from "../ui/Panel";
import Badge from "../ui/Badge";
import Money from "../ui/Money";
import Progress from "../ui/Progress";
import EmptyState from "../ui/EmptyState";
import {
  formatInsightMonth,
  goalStatus,
  rateSourceLabel,
} from "../../utils/insights";

export default function SavingsProjections({ savings }) {
  return (
    <Panel
      title="Savings projections"
      description="Estimated completion dates from your recent saving rate"
      bodyClassName="p-5"
    >
      {savings.goals.length > 0 ? (
        <div className="mb-5 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <span className="text-ink-soft">
            <span className="numeric font-medium text-ink">{savings.activeGoals}</span>{" "}
            active goals
          </span>
          <span className="text-ink-soft">
            Available monthly cash flow{" "}
            <Money
              amount={savings.monthlyCapacity}
              currency={savings.currency}
              className="font-medium text-ink"
            />
          </span>
        </div>
      ) : null}

      {savings.goals.length === 0 ? (
        <EmptyState
          icon={MdFlag}
          title="No goals to project"
          description="Create a savings goal to see when your current saving rate could reach it."
          action={
            <Link
              to="/savings"
              className="inline-flex h-10 items-center rounded-xl bg-accent-fill px-4 text-sm font-medium text-on-accent"
            >
              Open savings goals
            </Link>
          }
        />
      ) : (
        <ul className="space-y-5">
          {savings.goals.map((goal) => {
            const status = goalStatus(goal.status);
            return (
              <li key={goal.goalId} className="border-t border-hairline pt-5 first:border-t-0 first:pt-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-ink">{goal.name}</h3>
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-ink-soft">
                      {goal.projectedDate
                        ? `Projected completion ${formatInsightMonth(goal.projectedDate)}`
                        : goal.status === "completed"
                          ? "Target reached"
                          : "No completion projection yet"}
                      {goal.confidence ? ` · ${goal.confidence} confidence` : ""}
                    </p>
                  </div>
                  <span className="numeric text-sm font-medium text-ink">
                    {Math.round(goal.percentComplete)}%
                  </span>
                </div>

                <Progress
                  value={goal.percentComplete}
                  tone={goal.status === "completed" ? "income" : "accent"}
                  className="mt-3"
                  label={`${goal.name} savings progress`}
                />

                <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2 text-xs text-ink-soft">
                  <span>
                    <Money amount={goal.savedAmount} currency={savings.currency} /> of{" "}
                    <Money amount={goal.targetAmount} currency={savings.currency} />
                  </span>
                  {goal.requiredMonthly != null ? (
                    <span>
                      Needs <Money amount={goal.requiredMonthly} currency={savings.currency} />/month
                    </span>
                  ) : null}
                </div>

                <p className="mt-2 text-xs leading-5 text-ink-soft">{goal.rationale}</p>
                <p className="mt-1 text-xs text-ink-faint">
                  {rateSourceLabel(goal.rateSource)}
                  {goal.monthlyRate > 0 ? (
                    <>
                      {" · "}
                      <Money amount={goal.monthlyRate} currency={savings.currency} />/month
                    </>
                  ) : null}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
