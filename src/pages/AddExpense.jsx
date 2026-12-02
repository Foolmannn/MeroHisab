import { useMemo, useState } from "react";
import { useTransactions } from "../contexts/TransactionContext";
import usePinPrompt from "../hooks/usePinPrompt";
import EditEntryModal from "../components/Layout/EditEntryModal";
import PageShell from "../components/ui/PageShell";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import Button from "../components/ui/Button";
import Alert from "../components/ui/Alert";
import Toggle from "../components/ui/Toggle";
import EmptyState from "../components/ui/EmptyState";
import { MoneyInput, Select, Textarea } from "../components/ui/Field";
import Money from "../components/ui/Money";
import CategorySuggestion from "../components/Insights/CategorySuggestion";
import {
  MdCalendarToday,
  MdDeleteOutline,
  MdEdit,
  MdReceipt,
} from "react-icons/md";

const EMPTY_FORM = {
  amount: "",
  category: "",
  date: new Date().toISOString().split("T")[0],
  note: "",
  isRecurring: false,
  frequency: "monthly",
};

export default function AddExpense() {
  const {
    transactions,
    currency,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    categories,
  } = useTransactions();
  const { requestPin, pinPrompt } = usePinPrompt();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingEntry, setEditingEntry] = useState(null);

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.kind === "expense"),
    [categories],
  );

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.amount || Number(form.amount) <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }
    if (!form.category) {
      setError("Choose a category.");
      return;
    }

    setIsSubmitting(true);
    setError("");
    setNotice("");
    try {
      await addTransaction({
        type: "expense",
        amount: Number(form.amount),
        category: form.category,
        date: form.date,
        note: form.note,
        person: null,
        isRecurring: form.isRecurring,
        frequency: form.frequency,
      });

      setForm(EMPTY_FORM);
      setNotice("Expense saved.");
    } catch (submitError) {
      setError(submitError.message || "Could not save the expense.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (entry) => {
    requestPin({
      description: "Confirm your transaction PIN to edit this expense.",
      onConfirm: () => setEditingEntry(entry),
    });
  };

  const handleDelete = (entry) => {
    requestPin({
      description: `Confirm your transaction PIN to delete "${
        entry.note || entry.category || "this expense"
      }". This cannot be undone.`,
      confirmLabel: "Delete",
      onConfirm: async () => {
        try {
          await deleteTransaction(entry.id);
        } catch (deleteError) {
          setError(deleteError.message || "Could not delete the expense.");
        }
      },
    });
  };

  const recentExpenses = useMemo(
    () =>
      [...transactions]
        .filter((t) => t.type === "expense")
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, 6),
    [transactions],
  );

  return (
    <PageShell>
      <PageHeader
        title="Add expense"
        description="Record what you spent today."
        className="mb-6"
      />

      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-12 lg:col-span-7">
          <Panel bodyClassName="p-5 sm:p-6">
            <form onSubmit={handleSubmit} className="flex flex-col gap-5">
              <MoneyInput
                label="Amount"
                currency={currency}
                name="amount"
                value={form.amount}
                onChange={handleChange}
                placeholder="0.00"
                step="0.01"
                min="0.01"
                required
                autoFocus
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Select
                  label="Category"
                  name="category"
                  value={form.category}
                  onChange={handleChange}
                  required
                >
                  <option value="">Select a category</option>
                  {expenseCategories.map((category) => (
                    <option key={category.id} value={category.name}>
                      {category.name}
                    </option>
                  ))}
                </Select>

                <div>
                  <label
                    htmlFor="expense-date"
                    className="mb-1.5 block text-sm font-medium text-ink-soft"
                  >
                    Date
                  </label>
                  <div className="relative">
                    <MdCalendarToday className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                    <input
                      id="expense-date"
                      type="date"
                      name="date"
                      value={form.date}
                      onChange={handleChange}
                      className="h-11 w-full rounded-xl border border-hairline bg-sunken pl-10 pr-3.5 text-sm text-ink outline-none transition focus:border-accent focus:bg-surface"
                    />
                  </div>
                </div>
              </div>

              <CategorySuggestion
                note={form.note}
                amount={form.amount}
                type="expense"
                categories={expenseCategories}
                value={form.category}
                onApply={(category) =>
                  setForm((previous) => ({ ...previous, category }))
                }
              />

              <Textarea
                label="Note"
                name="note"
                value={form.note}
                onChange={handleChange}
                rows={3}
                placeholder="What was this for?"
              />

              <div className="rounded-xl border border-hairline bg-sunken/60 p-4">
                <Toggle
                  checked={form.isRecurring}
                  onChange={(checked) =>
                    setForm((prev) => ({ ...prev, isRecurring: checked }))
                  }
                  label="Repeat this expense"
                  description="It will be added automatically each period."
                />

                {form.isRecurring ? (
                  <div className="mt-4 border-t border-hairline pt-4">
                    <Select
                      label="Frequency"
                      name="frequency"
                      value={form.frequency}
                      onChange={handleChange}
                      className="max-w-[220px]"
                    >
                      <option value="daily">Every day</option>
                      <option value="weekly">Every week</option>
                      <option value="monthly">Every month</option>
                    </Select>
                  </div>
                ) : null}
              </div>

              {error ? <Alert tone="error">{error}</Alert> : null}
              {notice ? <Alert tone="success">{notice}</Alert> : null}

              <div className="flex gap-2">
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={isSubmitting}
                  className="flex-1"
                >
                  {isSubmitting ? "Saving…" : "Save expense"}
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => {
                    setForm(EMPTY_FORM);
                    setError("");
                    setNotice("");
                  }}
                >
                  Clear
                </Button>
              </div>
            </form>
          </Panel>
        </div>

        <div className="col-span-12 lg:col-span-5">
          <Panel
            title="Recent expenses"
            description="Your last few purchases"
            bodyClassName="px-2 pb-2"
          >
            {recentExpenses.length > 0 ? (
              <ul className="divide-y divide-hairline">
                {recentExpenses.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center gap-3 px-3 py-3"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sunken text-ink-soft">
                      <MdReceipt className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">
                        {entry.category}
                      </p>
                      <p className="truncate text-xs text-ink-soft">
                        {entry.date}
                      </p>
                    </div>
                    <Money
                      amount={entry.amount}
                      currency={currency}
                      tone="expense"
                      className="shrink-0 text-sm font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => handleEdit(entry)}
                      aria-label="Edit expense"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-faint transition-colors hover:bg-sunken hover:text-ink cursor-pointer"
                    >
                      <MdEdit className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(entry)}
                      aria-label="Delete expense"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-faint transition-colors hover:bg-expense-soft hover:text-expense cursor-pointer"
                    >
                      <MdDeleteOutline className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={MdReceipt}
                title="No expenses yet"
                description="Anything you record will be listed here."
              />
            )}
          </Panel>
        </div>
      </div>

      {pinPrompt}

      <EditEntryModal
        entry={editingEntry}
        categories={categories}
        currency={currency}
        onClose={() => setEditingEntry(null)}
        onSubmit={updateTransaction}
      />
    </PageShell>
  );
}
