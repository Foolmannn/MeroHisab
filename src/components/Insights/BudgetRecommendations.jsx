import { useState } from "react";
import { MdAutoAwesome } from "react-icons/md";
import { useAuth } from "../../contexts/AuthContext";
import { useTransactions } from "../../contexts/TransactionContext";
import useMlQuery from "../../hooks/useMlQuery";
import { getMlSource } from "../../lib/mlApi";
import { getBudgetRecommendations } from "../../services/budgetRecommendations";
import { monthLabel, upsertBudget } from "../../services/budgets";
import Panel from "../ui/Panel";
import Alert from "../ui/Alert";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import Money from "../ui/Money";
import Spinner from "../ui/Spinner";
import EmptyState from "../ui/EmptyState";
import { MlWarmupHint } from "../ui/FreeTierNotice";

export default function BudgetRecommendations({ month, onApplied }) {
  const { user } = useAuth();
  const { notifyDataChanged } = useTransactions();
  const source = getMlSource();
  const [applying, setApplying] = useState(null);
  const [applyError, setApplyError] = useState("");
  const [notice, setNotice] = useState("");

  const { data, meta, loading, slow, error, refresh } = useMlQuery({
    key: `budget-recommendations:${month}:${source}`,
    request: (signal) => getBudgetRecommendations({ signal, month }),
  });

  const applyOne = async (recommendation) => {
    if (!user) return;
    setApplying(recommendation.categoryId);
    setApplyError("");
    setNotice("");
    try {
      await upsertBudget(user.id, {
        month,
        categoryId: recommendation.categoryId,
        amount: recommendation.recommendedAmount,
      });
      setNotice(`${recommendation.categoryName} budget applied.`);
      await onApplied();
      notifyDataChanged();
    } catch (applyFailure) {
      setApplyError(applyFailure.message || "Could not apply the recommendation.");
    } finally {
      setApplying(null);
    }
  };

  const applyAll = async () => {
    if (!user || recommendations.length === 0) return;
    if (!window.confirm(`Apply all recommended budgets for ${monthLabel(month)}?`)) {
      return;
    }

    setApplying("all");
    setApplyError("");
    setNotice("");
    try {
      // Sequential writes keep the existing find-then-upsert budget service safe.
      for (const recommendation of recommendations) {
        await upsertBudget(user.id, {
          month,
          categoryId: recommendation.categoryId,
          amount: recommendation.recommendedAmount,
        });
      }
      setNotice("Recommended budgets applied.");
      await onApplied();
      notifyDataChanged();
    } catch (applyFailure) {
      setApplyError(
        `${applyFailure.message || "Could not apply every recommendation."} Budgets already applied were kept.`,
      );
    } finally {
      setApplying(null);
    }
  };

  const recommendations = (data?.recommendations || []).filter(
    (recommendation) => recommendation.recommendedAmount > 0,
  );

  return (
    <Panel
      title="Recommended budgets"
      description={`Model suggestions for ${monthLabel(month)}, based on your historical spending`}
      action={
        recommendations.length > 0 ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={applyAll}
            disabled={applying !== null}
          >
            {applying === "all" ? "Applying…" : "Apply all"}
          </Button>
        ) : null
      }
      bodyClassName="p-5"
    >
      {meta?.insufficientData ? (
        <Alert tone="info" className="mb-4">
          These suggestions use limited history and will improve with more complete months.
        </Alert>
      ) : null}
      {data?.capped ? (
        <Alert tone="info" className="mb-4">
          The total was capped so recommended spending does not exceed recent income.
        </Alert>
      ) : null}
      {applyError ? <Alert tone="error" className="mb-4">{applyError}</Alert> : null}
      {notice ? <Alert tone="success" className="mb-4">{notice}</Alert> : null}

      {loading && !data ? (
        <div className="flex flex-col items-center justify-center py-8">
          <Spinner />
          {slow ? <MlWarmupHint className="mt-3 px-6" /> : null}
        </div>
      ) : error && !data ? (
        <div>
          <Alert tone="error">{error.message}</Alert>
          <Button variant="secondary" size="sm" className="mt-3" onClick={refresh}>
            Try again
          </Button>
        </div>
      ) : recommendations.length === 0 ? (
        <EmptyState
          icon={MdAutoAwesome}
          title="No recommendations yet"
          description="A few complete months of categorized expenses are enough to suggest category budgets."
        />
      ) : (
        <>
          <ul className="divide-y divide-hairline">
            {recommendations.map((recommendation) => {
              const unchanged =
                recommendation.currentBudgetExists && recommendation.delta === 0;
              return (
                <li key={recommendation.categoryId} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-ink">
                          {recommendation.categoryName}
                        </h3>
                        <Badge tone={recommendation.confidence === "high" ? "income" : "neutral"}>
                          {recommendation.confidence} confidence
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs leading-5 text-ink-soft">
                        {recommendation.rationale}
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={applying !== null || unchanged}
                      onClick={() => applyOne(recommendation)}
                    >
                      {applying === recommendation.categoryId
                        ? "Applying…"
                        : unchanged
                          ? "Applied"
                          : "Apply"}
                    </Button>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                    <span className="text-ink-soft">
                      Recommended{" "}
                      <Money
                        amount={recommendation.recommendedAmount}
                        currency={data.currency}
                        className="font-medium text-ink"
                      />
                    </span>
                    <span className="text-ink-faint">
                      {recommendation.currentBudgetExists ? (
                        <>
                          Current <Money amount={recommendation.currentAmount} currency={data.currency} />
                        </>
                      ) : (
                        "No budget set"
                      )}
                    </span>
                    {recommendation.currentBudgetExists && recommendation.delta !== 0 ? (
                      <span
                        className={`numeric font-medium ${
                          recommendation.delta > 0 ? "text-income" : "text-expense"
                        }`}
                      >
                        {recommendation.delta > 0 ? "+" : ""}
                        {recommendation.delta.toLocaleString()}
                      </span>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 border-t border-hairline pt-3 text-xs text-ink-soft">
            Total recommended{" "}
            <Money
              amount={data.totalRecommended}
              currency={data.currency}
              className="font-medium text-ink"
            />
          </p>
        </>
      )}
    </Panel>
  );
}
