import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { MdArrowBack, MdAdd, MdCalendarToday, MdDeleteOutline, MdEdit } from "react-icons/md";
import { useAuth } from "../contexts/AuthContext";
import { useTransactions } from "../contexts/TransactionContext";
import usePinPrompt from "../hooks/usePinPrompt";
import {
  createLoanRepayment,
  deleteLoanRepayment,
  listLoanRepayments,
  syncLoanStatus,
  updateLoanRepayment,
} from "../services/loans";
import PageShell from "../components/ui/PageShell";
import Panel from "../components/ui/Panel";
import Button from "../components/ui/Button";
import Badge from "../components/ui/Badge";
import Alert from "../components/ui/Alert";
import Progress from "../components/ui/Progress";
import Spinner from "../components/ui/Spinner";
import EmptyState from "../components/ui/EmptyState";
import { MoneyInput } from "../components/ui/Field";
import Money from "../components/ui/Money";

const STATUS = {
  borrow: {
    pending: { label: "Pending", tone: "neutral" },
    partially_repaid: { label: "Partly paid", tone: "warning" },
    repaid: { label: "Paid", tone: "income" },
    cancelled: { label: "Cancelled", tone: "neutral" },
  },
  lend: {
    pending: { label: "Pending", tone: "neutral" },
    partially_repaid: { label: "Partly settled", tone: "warning" },
    repaid: { label: "Settled", tone: "income" },
    cancelled: { label: "Cancelled", tone: "neutral" },
  },
};

const EMPTY_FORM = {
  amount: "",
  date: new Date().toISOString().split("T")[0],
  note: "",
};

export default function LoanDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { transactions, currency, refreshData } = useTransactions();
  const { requestPin, pinPrompt } = usePinPrompt();

  const [loan, setLoan] = useState(null);
  const [repayments, setRepayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const loadData = useCallback(async () => {
    if (!id) return;

    try {
      setLoading(true);
      setError("");

      const found = transactions.find((t) => t.id === id && t.kind === "loan");
      if (!found) {
        setError("Loan not found");
        return;
      }

      setLoan(found);
      const rows = await listLoanRepayments(id);
      setRepayments(rows);
    } catch (err) {
      setError(err.message || "Failed to load loan");
    } finally {
      setLoading(false);
    }
  }, [id, transactions]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totalRepaid = repayments.reduce(
    (sum, row) => sum + Number(row.amount),
    0,
  );
  const principal = Number(loan?.amount || 0);
  const remaining = Math.max(0, principal - totalRepaid);
  const progress = principal ? Math.min(100, (totalRepaid / principal) * 100) : 0;

  const openCreateForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
    setNotice("");
    setError("");
  };

  const openEditForm = (row) => {
    requestPin({
      description: "Confirm your transaction PIN to edit this repayment.",
      onConfirm: () => {
        setEditingId(row.id);
        setForm({
          amount: String(row.amount),
          date: row.date,
          note: row.note || "",
        });
        setShowForm(true);
        setNotice("");
        setError("");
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
      setError("Enter a repayment amount greater than zero.");
      return;
    }

    if (!editingId && amount - remaining > 0.005) {
      setError(
        `That is more than the remaining ${currency}${remaining.toLocaleString()}.`,
      );
      return;
    }

    try {
      setSaving(true);
      setError("");

      if (editingId) {
        await updateLoanRepayment(editingId, {
          amount,
          date: form.date,
          note: form.note,
        });
        setNotice("Repayment updated.");
      } else {
        await createLoanRepayment(user.id, {
          loanId: loan.id,
          amount,
          date: form.date,
          note: form.note,
        });
        setNotice("Repayment recorded.");
      }

      await syncLoanStatus(loan.id);
      closeForm();
      await refreshData({ runRecurring: false });
      await loadData();
    } catch (err) {
      setError(err.message || "Could not save the repayment.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (repaymentId) => {
    requestPin({
      description:
        "Confirm your transaction PIN to delete this repayment. This cannot be undone.",
      confirmLabel: "Delete",
      onConfirm: async () => {
        try {
          setError("");
          await deleteLoanRepayment(repaymentId);
          await syncLoanStatus(loan.id);
          setNotice("Repayment deleted.");
          await refreshData({ runRecurring: false });
          await loadData();
        } catch (err) {
          setError(err.message || "Could not delete the repayment.");
        }
      },
    });
  };

  const direction = loan?.type === "lend" ? "lend" : "borrow";
  const loanStatus = loan?.loanStatus || "pending";
  const status = STATUS[direction][loanStatus] || STATUS[direction].pending;

  if (loading && !loan) {
    return (
      <PageShell>
        <div className="flex h-64 items-center justify-center">
          <Spinner className="h-7 w-7" />
        </div>
      </PageShell>
    );
  }

  if (!loan) {
    return (
      <PageShell>
        <EmptyState
          title="Loan not found"
          description="It may have been deleted from your account."
          action={
            <Button variant="secondary" onClick={() => navigate(-1)}>
              Go back
            </Button>
          }
        />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-ink-soft transition-colors hover:text-ink"
      >
        <MdArrowBack className="h-4 w-4" />
        Back
      </button>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-ink lg:text-[28px]">
          {direction === "borrow" ? "Borrow detail" : "Lend detail"}
        </h1>
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>

      <div className="flex flex-col gap-4">
        <Panel bodyClassName="p-5 sm:p-6">
          <p className="text-sm text-ink-soft">
            {direction === "borrow" ? "Borrowed from" : "Lent to"}
          </p>
          <h2 className="mt-1 truncate text-xl font-semibold text-ink">
            {loan.person}
          </h2>

          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-3">
            <Figure label="Principal">
              <Money amount={principal} currency={currency} className="text-xl font-medium" />
            </Figure>
            <Figure label="Repaid">
              <Money
                amount={totalRepaid}
                currency={currency}
                tone="income"
                className="text-xl font-medium"
              />
            </Figure>
            <Figure label="Remaining">
              <Money
                amount={remaining}
                currency={currency}
                tone={remaining > 0 ? "expense" : "income"}
                className="text-xl font-medium"
              />
            </Figure>
          </div>

          <div className="mt-6">
            <div className="mb-1.5 flex items-baseline justify-between">
              <span className="text-sm text-ink-soft">Progress</span>
              <span className="numeric text-sm font-medium text-ink">
                {Math.round(progress)}%
              </span>
            </div>
            <Progress
              value={progress}
              size="md"
              tone={remaining === 0 ? "income" : "accent"}
              label="Repayment progress"
            />
          </div>

          <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-hairline pt-5 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-ink-soft">Date</dt>
              <dd className="mt-0.5 font-medium text-ink">{loan.date}</dd>
            </div>
            {loan.dueDate ? (
              <div>
                <dt className="text-ink-soft">Due date</dt>
                <dd className="mt-0.5 font-medium text-ink">{loan.dueDate}</dd>
              </div>
            ) : null}
            {loan.returnDate ? (
              <div>
                <dt className="text-ink-soft">Expected back</dt>
                <dd className="mt-0.5 font-medium text-ink">{loan.returnDate}</dd>
              </div>
            ) : null}
            <div>
              <dt className="text-ink-soft">Repayments</dt>
              <dd className="numeric mt-0.5 font-medium text-ink">
                {repayments.length}
              </dd>
            </div>
          </dl>

          {loan.note ? (
            <div className="mt-5 rounded-xl bg-sunken p-4">
              <p className="text-xs text-ink-soft">Note</p>
              <p className="mt-1 text-sm text-ink">{loan.note}</p>
            </div>
          ) : null}
        </Panel>

        {error ? <Alert tone="error">{error}</Alert> : null}
        {notice ? <Alert tone="success">{notice}</Alert> : null}

        <Panel
          title="Repayments"
          description={
            direction === "borrow" ? "Payments you have made" : "Payments you received"
          }
          action={
            <Button variant="primary" size="sm" onClick={openCreateForm}>
              <MdAdd className="h-4 w-4" />
              Add
            </Button>
          }
        >
          {showForm ? (
            <form
              onSubmit={handleSubmit}
              className="flex flex-col gap-4 border-b border-hairline bg-sunken/50 p-4 sm:flex-row sm:items-end"
            >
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

              <div className="sm:w-44">
                <label
                  htmlFor="repayment-date"
                  className="mb-1.5 block text-sm font-medium text-ink-soft"
                >
                  Date
                </label>
                <div className="relative">
                  <MdCalendarToday className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                  <input
                    id="repayment-date"
                    type="date"
                    value={form.date}
                    onChange={(event) =>
                      setForm({ ...form, date: event.target.value })
                    }
                    className="h-11 w-full rounded-xl border border-hairline bg-surface pl-10 pr-3.5 text-sm text-ink outline-none transition focus:border-accent"
                  />
                </div>
              </div>

              <div className="flex-1">
                <label
                  htmlFor="repayment-note"
                  className="mb-1.5 block text-sm font-medium text-ink-soft"
                >
                  Note
                </label>
                <input
                  id="repayment-note"
                  type="text"
                  value={form.note}
                  onChange={(event) =>
                    setForm({ ...form, note: event.target.value })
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
                  className="flex-1 sm:flex-none"
                >
                  {saving ? "Saving…" : editingId ? "Update" : "Add"}
                </Button>
                <Button variant="ghost" onClick={closeForm}>
                  Cancel
                </Button>
              </div>
            </form>
          ) : null}

          {repayments.length === 0 ? (
            <EmptyState
              title="No repayments yet"
              description="Add the first payment and the balance will update itself."
            />
          ) : (
            <ul className="divide-y divide-hairline">
              {repayments.map((row) => (
                <li
                  key={row.id}
                  className="flex items-center gap-3 px-5 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <Money
                      amount={row.amount}
                      currency={currency}
                      tone="income"
                      className="text-sm font-medium"
                    />
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-soft">
                      <MdCalendarToday className="h-3 w-3" />
                      {row.date}
                      {row.note ? ` · ${row.note}` : ""}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => openEditForm(row)}
                    aria-label="Edit repayment"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-faint transition-colors hover:bg-sunken hover:text-ink cursor-pointer"
                  >
                    <MdEdit className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(row.id)}
                    aria-label="Delete repayment"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-faint transition-colors hover:bg-expense-soft hover:text-expense cursor-pointer"
                  >
                    <MdDeleteOutline className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {repayments.length > 0 && remaining === 0 ? (
            <p className="border-t border-hairline px-5 py-4 text-sm font-medium text-income">
              This loan is fully {direction === "borrow" ? "paid" : "settled"}.
            </p>
          ) : null}
        </Panel>
      </div>

      {pinPrompt}
    </PageShell>
  );
}

function Figure({ label, children }) {
  return (
    <div>
      <p className="text-sm text-ink-soft">{label}</p>
      <div className="mt-1">{children}</div>
    </div>
  );
}
