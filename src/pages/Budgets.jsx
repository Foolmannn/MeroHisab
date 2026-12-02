import { useCallback, useEffect, useMemo, useState } from "react";
import { MdArrowBack, MdArrowForward, MdDeleteOutline, MdEdit, MdWarning } from "react-icons/md";
import { useAuth } from "../contexts/AuthContext";
import { useTransactions } from "../contexts/TransactionContext";
import usePinPrompt from "../hooks/usePinPrompt";
import {
  deleteBudget,
  getBudgetProgress,
  monthLabel,
  shiftMonth,
  toMonthStart,
  upsertBudget,
} from "../services/budgets";
import PageShell from "../components/ui/PageShell";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import Button from "../components/ui/Button";
import Alert from "../components/ui/Alert";
import Badge from "../components/ui/Badge";
import Progress from "../components/ui/Progress";
import Spinner from "../components/ui/Spinner";
import EmptyState from "../components/ui/EmptyState";
import { MoneyInput, Select } from "../components/ui/Field";
import Money from "../components/ui/Money";
import BudgetRecommendations from "../components/Insights/BudgetRecommendations";

const EMPTY_FORM = { amount: "", categoryId: "" };

export default function Budgets() {
  const { user } = useAuth();
  const { categories, currency, notifyDataChanged } = useTransactions();
  const { requestPin, pinPrompt } = usePinPrompt();

  const [month, setMonth] = useState(() => toMonthStart(null));
  const [budgets, setBudgets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.kind === "expense"),
    [categories],
  );

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const rows = await getBudgetProgress(month);
      setBudgets(rows);
    } catch (err) {
      setError(err.message || "Could not load budgets.");
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    load();
  }, [load]);

  const overall = budgets.find((b) => !b.categoryId);
  const overallSpent = overall ? overall.spent : 0;
  const overallBudget = overall ? overall.amount : 0;
  const overallPercent = overallBudget
    ? Math.min(100, (overallSpent / overallBudget) * 100)
    : 0;

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
    setError("");
    setNotice("");
  };

  const openEdit = (budget) => {
    requestPin({
      description: "Confirm your transaction PIN to edit this budget.",
      onConfirm: () => {
        setEditingId(budget.id);
        setForm({
          amount: String(budget.amount),
          categoryId: budget.categoryId || "",
        });
        setShowForm(true);
        setError("");
        setNotice("");
      },
    });
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    const amount = Number(form.amount);
    if (!amount || amount <= 0) {
      setError("Enter a budget amount greater than zero.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      await upsertBudget(user.id, {
        month,
        categoryId: form.categoryId || null,
        amount,
      });

      setNotice("Budget saved.");
      closeForm();
      await load();
      notifyDataChanged();
    } catch (err) {
      setError(err.message || "Could not save the budget.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (budget) => {
    requestPin({
      description: `Confirm your transaction PIN to delete the ${
        budget.categoryName || "overall"
      } budget. This cannot be undone.`,
      confirmLabel: "Delete",
      onConfirm: async () => {
        try {
          setError("");
          await deleteBudget(budget.id);
          setNotice("Budget deleted.");
          await load();
          notifyDataChanged();
        } catch (err) {
          setError(err.message || "Could not delete the budget.");
        }
      },
    });
  };

  const atCurrentMonth = month >= toMonthStart(null);

  return (
    <PageShell>
      <PageHeader
        title="Budgets"
        description="Set a limit per category and watch the month unfold."
        actions={
          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="icon"
              onClick={() => setMonth(shiftMonth(month, -1))}
              aria-label="Previous month"
            >
              <MdArrowBack className="h-4 w-4" />
            </Button>
            <span className="numeric min-w-[9rem] rounded-xl border border-hairline bg-surface px-3 py-2 text-center text-sm font-medium text-ink">
              {monthLabel(month)}
            </span>
            <Button
              variant="secondary"
              size="icon"
              onClick={() => setMonth(shiftMonth(month, 1))}
              disabled={atCurrentMonth}
              aria-label="Next month"
            >
              <MdArrowForward className="h-4 w-4" />
            </Button>
          </div>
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
              <p className="text-sm text-ink-soft">Overall spending</p>
              <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
                <Money
                  amount={overallSpent}
                  currency={currency}
                  className="text-3xl font-medium tracking-tight text-ink"
                />
                {overallBudget > 0 ? (
                  <Money
                    amount={overallBudget}
                    currency={currency}
                    className="text-base text-ink-faint"
                  />
                ) : null}
              </p>
            </div>
            <Button variant="primary" onClick={openCreate}>
              {editingId ? "Edit budget" : "Set a budget"}
            </Button>
          </div>

          <div className="mt-5">
            <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span className="text-ink-soft">
                {overallBudget > 0
                  ? `${Math.round(overallPercent)}% of the overall budget used`
                  : "No overall budget set for this month"}
              </span>
              {overallBudget > 0 ? (
                <span
                  className={`numeric font-medium ${
                    overallPercent > 100 ? "text-expense" : "text-ink"
                  }`}
                >
                  {currency}
                  {Math.max(0, overallBudget - overallSpent).toLocaleString()} left
                </span>
              ) : null}
            </div>
            <Progress
              value={overallPercent}
              size="md"
              tone={overallPercent > 100 ? "expense" : "accent"}
              label="Overall budget used"
            />
          </div>
        </Panel>

        {showForm ? (
          <Panel
            title={editingId ? "Edit budget" : `New budget for ${monthLabel(month)}`}
            bodyClassName="p-5"
          >
            <form
              onSubmit={handleSubmit}
              className="flex flex-col gap-4 sm:flex-row sm:items-end"
            >
              <Select
                label="Category"
                value={form.categoryId}
                onChange={(event) =>
                  setForm({ ...form, categoryId: event.target.value })
                }
                className="flex-1"
              >
                <option value="">All spending</option>
                {expenseCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </Select>

              <MoneyInput
                label="Amount"
                currency={currency}
                value={form.amount}
                onChange={(event) =>
                  setForm({ ...form, amount: event.target.value })
                }
                placeholder="0.00"
                step="0.01"
                min="0.01"
                required
                className="sm:max-w-[220px]"
              />

              <div className="flex gap-2">
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving ? "Saving…" : "Save"}
                </Button>
                <Button variant="ghost" onClick={closeForm}>
                  Cancel
                </Button>
              </div>
            </form>
          </Panel>
        ) : null}


        <Panel title="Budget breakdown" bodyClassName="px-5 pb-2">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Spinner />
            </div>
          ) : budgets.length === 0 ? (
            <EmptyState
              title={`No budgets for ${monthLabel(month)}`}
              description="Set a limit and your spending will be measured against it."
            />
          ) : (
            <ul className="divide-y divide-hairline">
              {budgets.map((budget) => {
                const isOverall = !budget.categoryId;
                const over = budget.spent > budget.amount;
                const near = !over && budget.percentUsed >= 80;

                return (
                  <li key={budget.id} className="py-4">
                    <div className="mb-2 flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-medium text-ink">
                            {isOverall ? "All spending" : budget.categoryName}
                          </p>
                          {over ? (
                            <Badge tone="expense">
                              <MdWarning className="h-3 w-3" />
                              Over budget
                            </Badge>
                          ) : near ? (
                            <Badge tone="warning">Near limit</Badge>
                          ) : null}
                        </div>
                        <p className="numeric mt-0.5 text-xs text-ink-soft">
                          {budget.spent.toLocaleString()} of{" "}
                          {budget.amount.toLocaleString()} spent
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`numeric text-sm font-medium ${
                            over ? "text-expense" : "text-ink"
                          }`}
                        >
                          {Math.round(budget.percentUsed)}%
                        </span>
                        <button
                          type="button"
                          onClick={() => openEdit(budget)}
                          aria-label="Edit budget"
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-faint transition-colors hover:bg-sunken hover:text-ink cursor-pointer"
                        >
                          <MdEdit className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(budget)}
                          aria-label="Delete budget"
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-faint transition-colors hover:bg-expense-soft hover:text-expense cursor-pointer"
                        >
                          <MdDeleteOutline className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <Progress
                      value={budget.percentUsed}
                      tone={over ? "expense" : near ? "warning" : "accent"}
                      label={`${budget.categoryName} budget used`}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
        <BudgetRecommendations month={month} onApplied={load} />

      </div>

      {pinPrompt}
    </PageShell>
  );
}
