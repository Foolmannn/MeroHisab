import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MdWarning } from "react-icons/md";
import { useTransactions } from "../../contexts/TransactionContext";
import { getBudgetProgress, monthLabel, toMonthStart } from "../../services/budgets";
import Panel from "../ui/Panel";
import Progress from "../ui/Progress";
import Money from "../ui/Money";

export default function BudgetWidget() {
  const { currency } = useTransactions();
  const [budgets, setBudgets] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    getBudgetProgress(toMonthStart(null))
      .then((rows) => {
        if (active) setBudgets(rows);
      })
      .catch(() => {
        // The widget hides itself when budgets are unavailable.
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (loading || budgets.length === 0) return null;

  const overall = budgets.find((b) => !b.categoryId);
  const categoryBudgets = budgets.filter((b) => b.categoryId);
  const shown = overall
    ? [overall, ...categoryBudgets.slice(0, 4)]
    : categoryBudgets.slice(0, 5);

  return (
    <Panel
      title="Budgets"
      description={monthLabel(toMonthStart(null))}
      action={
        <Link
          to="/budgets"
          className="text-sm font-medium text-accent-deep transition-colors hover:text-accent"
        >
          Manage
        </Link>
      }
      bodyClassName="px-5 pb-5 pt-4"
    >
      <ul className="space-y-4">
        {shown.map((budget) => {
          const over = budget.spent > budget.amount;
          const near = !over && budget.percentUsed >= 80;

          return (
            <li key={budget.id}>
              <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <span className="flex min-w-0 items-center gap-1.5 text-sm text-ink">
                  {over ? (
                    <MdWarning className="h-3.5 w-3.5 shrink-0 text-expense" />
                  ) : null}
                  <span className="truncate">
                    {budget.categoryId ? budget.categoryName : "All spending"}
                  </span>
                </span>
                <span className="numeric shrink-0 text-xs text-ink-soft">
                  {budget.spent.toLocaleString()} / {budget.amount.toLocaleString()}
                </span>
              </div>
              <Progress
                value={budget.percentUsed}
                tone={over ? "expense" : near ? "warning" : "income"}
                label={`${budget.categoryName} budget used`}
              />
            </li>
          );
        })}
      </ul>

      {overall ? (
        <p className="mt-5 border-t border-hairline pt-4 text-xs text-ink-soft">
          <Money
            amount={Math.max(0, overall.amount - overall.spent)}
            currency={currency}
            className="font-medium text-ink"
          />{" "}
          left of the overall budget.
        </p>
      ) : null}
    </Panel>
  );
}
