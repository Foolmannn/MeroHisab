import { useCallback, useEffect, useMemo, useState } from "react";
import {
  MdAdd,
  MdCalendarToday,
  MdDeleteOutline,
  MdEdit,
  MdFlag,
  MdSavings,
} from "react-icons/md";
import { useAuth } from "../contexts/AuthContext";
import { useTransactions } from "../contexts/TransactionContext";
import { useInsights } from "../contexts/InsightsContext";
import usePinPrompt from "../hooks/usePinPrompt";
import { formatInsightMonth, goalStatus } from "../utils/insights";
import {
  createContribution,
  createSavingsGoal,
  deleteContribution,
  deleteSavingsGoal,
  listContributions,
  listSavingsGoals,
  syncGoalStatus,
  updateContribution,
  updateSavingsGoal,
} from "../services/savings";
import PageShell from "../components/ui/PageShell";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import Button from "../components/ui/Button";
import Alert from "../components/ui/Alert";
import Badge from "../components/ui/Badge";
import Progress from "../components/ui/Progress";
import Spinner from "../components/ui/Spinner";
import EmptyState from "../components/ui/EmptyState";
import { MoneyInput, TextInput } from "../components/ui/Field";
import Money from "../components/ui/Money";

const EMPTY_GOAL = { name: "", targetAmount: "", targetDate: "" };
const EMPTY_CONTRIBUTION = {
  amount: "",
  date: new Date().toISOString().split("T")[0],
  note: "",
};

export default function Savings() {
  const { user } = useAuth();
  const { currency, notifyDataChanged } = useTransactions();
  const { summary } = useInsights();
  const { requestPin, pinPrompt } = usePinPrompt();
  const predictions = useMemo(
    () =>
      new Map(
        (summary?.savings.goals || []).map((goal) => [goal.goalId, goal]),
      ),
    [summary],
  );

  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  const [showGoalForm, setShowGoalForm] = useState(false);
  const [goalForm, setGoalForm] = useState(EMPTY_GOAL);
  const [editingGoalId, setEditingGoalId] = useState(null);

  const [expandedGoalId, setExpandedGoalId] = useState(null);
  const [contributions, setContributions] = useState([]);
  const [contributionForm, setContributionForm] = useState(EMPTY_CONTRIBUTION);
  const [showContributionForm, setShowContributionForm] = useState(false);
  const [editingContributionId, setEditingContributionId] = useState(null);

  const load = useCallback(async ({ invalidate = false } = {}) => {
    try {
      setLoading(true);
      setError("");
      const rows = await listSavingsGoals();
      setGoals(rows);
      if (invalidate) notifyDataChanged();
      return rows;
    } catch (err) {
      setError(err.message || "Could not load savings goals.");
      return [];
    } finally {
      setLoading(false);
    }
  }, [notifyDataChanged]);

  useEffect(() => {
    load();
  }, [load]);

  const loadContributions = async (goalId) => {
    try {
      const rows = await listContributions(goalId);
      setContributions(rows);
    } catch (err) {
      setError(err.message || "Could not load contributions.");
    }
  };

  const toggleGoal = async (goal) => {
    if (expandedGoalId === goal.id) {
      setExpandedGoalId(null);
      setContributions([]);
      setShowContributionForm(false);
      return;
    }

    setExpandedGoalId(goal.id);
    setContributionForm(EMPTY_CONTRIBUTION);
    setShowContributionForm(false);
    setEditingContributionId(null);
    await loadContributions(goal.id);
  };

  const openCreateGoal = () => {
    setEditingGoalId(null);
    setGoalForm(EMPTY_GOAL);
    setShowGoalForm(true);
    setError("");
    setNotice("");
  };

  const closeGoalForm = () => {
    setShowGoalForm(false);
    setEditingGoalId(null);
    setGoalForm(EMPTY_GOAL);
  };

  const openGoalEdit = (goal) => {
    requestPin({
      description: "Confirm your transaction PIN to edit this savings goal.",
      onConfirm: () => {
        setEditingGoalId(goal.id);
        setGoalForm({
          name: goal.name,
          targetAmount: String(goal.targetAmount),
          targetDate: goal.targetDate || "",
        });
        setShowGoalForm(true);
        setError("");
        setNotice("");
      },
    });
  };

  const handleGoalSubmit = async (event) => {
    event.preventDefault();

    const target = Number(goalForm.targetAmount);
    if (!goalForm.name.trim()) {
      setError("Give the goal a name.");
      return;
    }
    if (!target || target <= 0) {
      setError("Enter a target amount greater than zero.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const fields = {
        name: goalForm.name.trim(),
        targetAmount: target,
        targetDate: goalForm.targetDate || null,
      };

      if (editingGoalId) {
        await updateSavingsGoal(editingGoalId, fields);
        await syncGoalStatus(editingGoalId);
        setNotice("Savings goal updated.");
      } else {
        await createSavingsGoal(user.id, fields);
        setNotice("Savings goal created.");
      }

      closeGoalForm();
      await load({ invalidate: true });
    } catch (err) {
      setError(
        err.message ||
          (editingGoalId
            ? "Could not update the goal."
            : "Could not create the goal."),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleContributionSubmit = async (event) => {
    event.preventDefault();

    const amount = Number(contributionForm.amount);
    if (!amount || amount <= 0) {
      setError("Enter a contribution amount greater than zero.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      if (editingContributionId) {
        await updateContribution(editingContributionId, {
          amount,
          date: contributionForm.date,
          note: contributionForm.note,
        });
        setNotice("Contribution updated.");
      } else {
        await createContribution(user.id, {
          goalId: expandedGoalId,
          amount,
          date: contributionForm.date,
          note: contributionForm.note,
        });
        setNotice("Contribution added.");
      }

      await syncGoalStatus(expandedGoalId);
      setContributionForm(EMPTY_CONTRIBUTION);
      setShowContributionForm(false);
      setEditingContributionId(null);
      await loadContributions(expandedGoalId);
      await load({ invalidate: true });
    } catch (err) {
      setError(err.message || "Could not save the contribution.");
    } finally {
      setSaving(false);
    }
  };

  const openContributionEdit = (row) => {
    requestPin({
      description: "Confirm your transaction PIN to edit this contribution.",
      onConfirm: () => {
        setEditingContributionId(row.id);
        setContributionForm({
          amount: String(row.amount),
          date: row.date,
          note: row.note || "",
        });
        setShowContributionForm(true);
      },
    });
  };

  const handleDeleteContribution = (contributionId) => {
    requestPin({
      description:
        "Confirm your transaction PIN to delete this contribution. This cannot be undone.",
      confirmLabel: "Delete",
      onConfirm: async () => {
        try {
          setError("");
          await deleteContribution(contributionId);
          await syncGoalStatus(expandedGoalId);
          setNotice("Contribution deleted.");
          await loadContributions(expandedGoalId);
          await load({ invalidate: true });
        } catch (err) {
          setError(err.message || "Could not delete the contribution.");
        }
      },
    });
  };

  const handleDeleteGoal = (goal) => {
    requestPin({
      description: `Confirm your transaction PIN to delete "${goal.name}" and all of its contributions. This cannot be undone.`,
      confirmLabel: "Delete",
      onConfirm: async () => {
        try {
          setError("");
          await deleteSavingsGoal(goal.id);
          setNotice("Savings goal deleted.");
          if (expandedGoalId === goal.id) {
            setExpandedGoalId(null);
            setContributions([]);
          }
          await load({ invalidate: true });
        } catch (err) {
          setError(err.message || "Could not delete the goal.");
        }
      },
    });
  };

  const { activeGoals, totalTarget, totalSaved, totalPercent } = useMemo(() => {
    const active = goals.filter((g) => g.status === "active");
    const target = active.reduce((sum, g) => sum + g.targetAmount, 0);
    const saved = active.reduce((sum, g) => sum + g.contributed, 0);
    return {
      activeGoals: active,
      totalTarget: target,
      totalSaved: saved,
      totalPercent: target ? Math.min(100, (saved / target) * 100) : 0,
    };
  }, [goals]);

  return (
    <PageShell>
      <PageHeader
        title="Savings goals"
        description="Set a target and watch it fill up."
        actions={
          <Button variant="primary" onClick={openCreateGoal}>
            <MdAdd className="h-4 w-4" />
            New goal
          </Button>
        }
        className="mb-6"
      />

      {error ? (
        <Alert tone="error" className="mb-4">
          {error}
        </Alert>
      ) : null}
      {notice ? (
        <Alert tone="success" className="mb-4">
          {notice}
        </Alert>
      ) : null}

      <div className="flex flex-col gap-4">
        <Panel bodyClassName="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm text-ink-soft">
                Saved across {activeGoals.length} active goal
                {activeGoals.length === 1 ? "" : "s"}
              </p>
              <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
                <Money
                  amount={totalSaved}
                  currency={currency}
                  className="text-3xl font-medium tracking-tight text-ink"
                />
                {totalTarget > 0 ? (
                  <Money
                    amount={totalTarget}
                    currency={currency}
                    className="text-base text-ink-faint"
                  />
                ) : null}
              </p>
            </div>
            <Badge tone="accent">
              <MdSavings className="h-3.5 w-3.5" />
              {Math.round(totalPercent)}% complete
            </Badge>
          </div>

          <Progress
            value={totalPercent}
            size="md"
            tone="accent"
            className="mt-5"
            label="Overall savings progress"
          />
        </Panel>

        {showGoalForm ? (
          <Panel
            title={editingGoalId ? "Edit savings goal" : "New savings goal"}
            bodyClassName="p-5"
          >
            <form
              onSubmit={handleGoalSubmit}
              className="flex flex-col gap-4 sm:flex-row sm:items-end"
            >
              <TextInput
                label="Goal name"
                value={goalForm.name}
                onChange={(event) =>
                  setGoalForm({ ...goalForm, name: event.target.value })
                }
                placeholder="Emergency fund"
                required
                className="flex-1"
              />

              <MoneyInput
                label="Target amount"
                currency={currency}
                value={goalForm.targetAmount}
                onChange={(event) =>
                  setGoalForm({ ...goalForm, targetAmount: event.target.value })
                }
                placeholder="0.00"
                step="0.01"
                min="0.01"
                required
                className="sm:max-w-[220px]"
              />

              <div className="sm:w-44">
                <label
                  htmlFor="goal-target-date"
                  className="mb-1.5 block text-sm font-medium text-ink-soft"
                >
                  Target date
                </label>
                <input
                  id="goal-target-date"
                  type="date"
                  value={goalForm.targetDate}
                  onChange={(event) =>
                    setGoalForm({ ...goalForm, targetDate: event.target.value })
                  }
                  className="h-11 w-full rounded-xl border border-hairline bg-sunken px-3.5 text-sm text-ink outline-none transition focus:border-accent focus:bg-surface"
                />
              </div>

              <div className="flex gap-2">
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving
                    ? "Saving…"
                    : editingGoalId
                      ? "Update goal"
                      : "Save"}
                </Button>
                <Button variant="ghost" onClick={closeGoalForm}>
                  Cancel
                </Button>
              </div>
            </form>
          </Panel>
        ) : null}

        {loading ? (
          <Panel>
            <div className="flex items-center justify-center py-12">
              <Spinner />
            </div>
          </Panel>
        ) : goals.length === 0 ? (
          <Panel>
            <EmptyState
              icon={MdFlag}
              title="No savings goals yet"
              description="Create a goal and every contribution will be tracked against it."
            />
          </Panel>
        ) : (
          <div className="flex flex-col gap-4">
            {goals.map((goal) => {
              const isOpen = expandedGoalId === goal.id;
              const complete = goal.percentComplete >= 100;
              const prediction = predictions.get(goal.id);
              const predictionStatus = prediction
                ? goalStatus(prediction.status)
                : null;

              return (
                <Panel key={goal.id}>
                  <div className="p-5">
                    <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="truncate text-[15px] font-semibold text-ink">
                            {goal.name}
                          </h2>
                          {goal.status === "completed" ? (
                            <Badge tone="income">Completed</Badge>
                          ) : goal.status === "cancelled" ? (
                            <Badge tone="neutral">Cancelled</Badge>
                          ) : null}
                        </div>
                        {goal.targetDate ? (
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-soft">
                            <MdCalendarToday className="h-3 w-3" />
                            Target {goal.targetDate}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <Button variant="secondary" size="sm" onClick={() => toggleGoal(goal)}>
                          {isOpen ? "Hide" : "Contribute"}
                        </Button>
                        <button
                          type="button"
                          onClick={() => openGoalEdit(goal)}
                          aria-label="Edit goal"
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-faint transition-colors hover:bg-sunken hover:text-ink cursor-pointer"
                        >
                          <MdEdit className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteGoal(goal)}
                          aria-label="Delete goal"
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-faint transition-colors hover:bg-expense-soft hover:text-expense cursor-pointer"
                        >
                          <MdDeleteOutline className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2 text-sm">
                      <span className="numeric text-ink-soft">
                        {goal.contributed.toLocaleString()} of{" "}
                        {goal.targetAmount.toLocaleString()}
                      </span>
                      <span
                        className={`numeric font-medium ${
                          complete ? "text-income" : "text-ink"
                        }`}
                      >
                        {Math.round(goal.percentComplete)}%
                      </span>
                    </div>

                    <Progress
                      value={goal.percentComplete}
                      tone={complete ? "income" : "accent"}
                      label={`${goal.name} progress`}
                    />

                    <p className="mt-2 text-xs text-ink-soft">
                      {currency}
                      {goal.remaining.toLocaleString()} to go ·{" "}
                      {goal.contributionCount} contribution
                      {goal.contributionCount === 1 ? "" : "s"}
                    </p>

                    {prediction && goal.status === "active" ? (
                      <p className="mt-3 rounded-lg bg-sunken px-3 py-2 text-xs leading-5 text-ink-soft">
                        <span className="font-medium text-ink">Projection: </span>
                        {prediction.projectedDate
                          ? formatInsightMonth(prediction.projectedDate)
                          : "not enough saving activity"}
                        {" · "}
                        <span className="font-medium text-ink">
                          {predictionStatus.label}
                        </span>
                        {" · "}
                        {prediction.confidence} confidence
                      </p>
                    ) : null}
                  </div>

                  {isOpen ? (
                    <div className="border-t border-hairline">
                      <div className="flex items-center justify-between px-5 py-3">
                        <h3 className="text-sm font-semibold text-ink">
                          Contributions
                        </h3>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            setContributionForm(EMPTY_CONTRIBUTION);
                            setEditingContributionId(null);
                            setShowContributionForm(!showContributionForm);
                          }}
                        >
                          <MdAdd className="h-4 w-4" />
                          Add
                        </Button>
                      </div>

                      {showContributionForm ? (
                        <form
                          onSubmit={handleContributionSubmit}
                          className="flex flex-col gap-4 border-y border-hairline bg-sunken/50 p-4 sm:flex-row sm:items-end"
                        >
                          <MoneyInput
                            label="Amount"
                            currency={currency}
                            value={contributionForm.amount}
                            onChange={(event) =>
                              setContributionForm({
                                ...contributionForm,
                                amount: event.target.value,
                              })
                            }
                            placeholder="0.00"
                            step="0.01"
                            min="0.01"
                            required
                            className="sm:max-w-[200px]"
                          />

                          <div className="sm:w-40">
                            <label
                              htmlFor="contribution-date"
                              className="mb-1.5 block text-sm font-medium text-ink-soft"
                            >
                              Date
                            </label>
                            <input
                              id="contribution-date"
                              type="date"
                              value={contributionForm.date}
                              onChange={(event) =>
                                setContributionForm({
                                  ...contributionForm,
                                  date: event.target.value,
                                })
                              }
                              className="h-11 w-full rounded-xl border border-hairline bg-surface px-3.5 text-sm text-ink outline-none transition focus:border-accent"
                            />
                          </div>

                          <div className="flex-1">
                            <label
                              htmlFor="contribution-note"
                              className="mb-1.5 block text-sm font-medium text-ink-soft"
                            >
                              Note
                            </label>
                            <input
                              id="contribution-note"
                              type="text"
                              value={contributionForm.note}
                              onChange={(event) =>
                                setContributionForm({
                                  ...contributionForm,
                                  note: event.target.value,
                                })
                              }
                              placeholder="Optional"
                              className="h-11 w-full rounded-xl border border-hairline bg-surface px-3.5 text-sm text-ink outline-none transition placeholder:text-ink-faint focus:border-accent"
                            />
                          </div>

                          <div className="flex gap-2">
                            <Button
                              type="submit"
                              variant="primary"
                              disabled={saving}
                            >
                              {editingContributionId ? "Update" : "Add"}
                            </Button>
                            <Button
                              variant="ghost"
                              onClick={() => {
                                setShowContributionForm(false);
                                setEditingContributionId(null);
                              }}
                            >
                              Cancel
                            </Button>
                          </div>
                        </form>
                      ) : null}

                      {contributions.length === 0 ? (
                        <EmptyState
                          title="No contributions yet"
                          description="Add the first one to start tracking this goal."
                        />
                      ) : (
                        <ul className="divide-y divide-hairline">
                          {contributions.map((row) => (
                            <li
                              key={row.id}
                              className="flex items-center gap-3 px-5 py-3"
                            >
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-income-soft text-income">
                                <MdSavings className="h-4 w-4" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <Money
                                  amount={row.amount}
                                  currency={currency}
                                  tone="income"
                                  className="text-sm font-medium"
                                />
                                <p className="mt-0.5 truncate text-xs text-ink-soft">
                                  {row.date}
                                  {row.note ? ` · ${row.note}` : ""}
                                </p>
                              </div>

                              <button
                                type="button"
                                onClick={() => openContributionEdit(row)}
                                aria-label="Edit contribution"
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-faint transition-colors hover:bg-sunken hover:text-ink cursor-pointer"
                              >
                                <MdEdit className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteContribution(row.id)}
                                aria-label="Delete contribution"
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-faint transition-colors hover:bg-expense-soft hover:text-expense cursor-pointer"
                              >
                                <MdDeleteOutline className="h-4 w-4" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ) : null}
                </Panel>
              );
            })}
          </div>
        )}
      </div>

      {pinPrompt}
    </PageShell>
  );
}
