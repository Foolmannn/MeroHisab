import { useMemo, useState } from "react";
import { useTransactions } from "../contexts/TransactionContext";
import usePinPrompt from "../hooks/usePinPrompt";
import EditEntryModal from "../components/Layout/EditEntryModal";
import PageShell from "../components/ui/PageShell";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import Button from "../components/ui/Button";
import Alert from "../components/ui/Alert";
import EmptyState from "../components/ui/EmptyState";
import { MoneyInput, Select, Textarea } from "../components/ui/Field";
import Money from "../components/ui/Money";
import CategorySuggestion from "../components/Insights/CategorySuggestion";
import {
  MdCalendarToday,
  MdDeleteOutline,
  MdEdit,
  MdPayments,
} from "react-icons/md";

const EMPTY_FORM = {
  amount: "",
  category: "",
  date: new Date().toISOString().split("T")[0],
  note: "",
};

export default function AddIncome() {
  const {
    transactions,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    currency,
    categories,
  } = useTransactions();
  const { requestPin, pinPrompt } = usePinPrompt();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingEntry, setEditingEntry] = useState(null);

  const incomeCategories = useMemo(
    () => categories.filter((c) => c.kind === "income"),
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
        type: "income",
        amount: Number(form.amount),
        category: form.category,
        date: form.date,
        note: form.note,
        person: null,
      });

      setForm(EMPTY_FORM);
      setNotice("Income saved.");
    } catch (submitError) {
      setError(submitError.message || "Could not save the income.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (entry) => {
    requestPin({
      description: "Confirm your transaction PIN to edit this income entry.",
      onConfirm: () => setEditingEntry(entry),
    });
  };

  const handleDelete = (entry) => {
    requestPin({
      description: `Confirm your transaction PIN to delete "${
        entry.note || entry.category || "this income entry"
      }". This cannot be undone.`,
      confirmLabel: "Delete",
      onConfirm: async () => {
        try {
          await deleteTransaction(entry.id);
        } catch (deleteError) {
          setError(deleteError.message || "Could not delete the income entry.");
        }
      },
    });
  };

  const recentIncome = useMemo(
    () =>
      [...transactions]
        .filter((t) => t.type === "income")
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, 6),
    [transactions],
  );

  return (
    <PageShell>
      <PageHeader
        title="Add income"
        description="Record money that came in."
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
                  {incomeCategories.map((category) => (
                    <option key={category.id} value={category.name}>
                      {category.name}
                    </option>
                  ))}
                </Select>

                <div>
                  <label
                    htmlFor="income-date"
                    className="mb-1.5 block text-sm font-medium text-ink-soft"
                  >
                    Date
                  </label>
                  <div className="relative">
                    <MdCalendarToday className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                    <input
                      id="income-date"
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
                type="income"
                categories={incomeCategories}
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
                placeholder="Where did this come from?"
              />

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
                  {isSubmitting ? "Saving…" : "Save income"}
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
            title="Recent income"
            description="Your last few receipts"
            bodyClassName="px-2 pb-2"
          >
            {recentIncome.length > 0 ? (
              <ul className="divide-y divide-hairline">
                {recentIncome.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center gap-3 px-3 py-3"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-income-soft text-income">
                      <MdPayments className="h-4 w-4" />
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
                      tone="income"
                      className="shrink-0 text-sm font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => handleEdit(entry)}
                      aria-label="Edit income"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-faint transition-colors hover:bg-sunken hover:text-ink cursor-pointer"
                    >
                      <MdEdit className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(entry)}
                      aria-label="Delete income"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-faint transition-colors hover:bg-expense-soft hover:text-expense cursor-pointer"
                    >
                      <MdDeleteOutline className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={MdPayments}
                title="No income yet"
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
