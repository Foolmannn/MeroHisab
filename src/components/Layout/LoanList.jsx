import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  MdSwapHoriz,
  MdChevronRight,
  MdDeleteOutline,
  MdEdit,
} from "react-icons/md";
import { useTransactions } from "../../contexts/TransactionContext";
import usePinPrompt from "../../hooks/usePinPrompt";
import EditEntryModal from "./EditEntryModal";
import Badge from "../ui/Badge";
import EmptyState from "../ui/EmptyState";
import Money from "../ui/Money";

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

/**
 * A loan's status is derived from its repayment ledger, so the list only
 * reflects it — recording or editing a repayment happens on the detail page.
 */
export default function LoanList({ direction }) {
  const {
    transactions,
    currency,
    categories,
    updateTransaction,
    deleteTransaction,
  } = useTransactions();
  const { requestPin, pinPrompt } = usePinPrompt();
  const navigate = useNavigate();
  const [editingEntry, setEditingEntry] = useState(null);

  const rows = useMemo(
    () =>
      [...transactions]
        .filter((t) => t.kind === "loan" && t.type === direction)
        .sort((a, b) => new Date(b.date) - new Date(a.date)),
    [transactions, direction],
  );

  const handleEdit = (loan) => {
    requestPin({
      description: `Confirm your transaction PIN to edit the ${
        direction === "borrow" ? "borrowing from" : "loan to"
      } ${loan.person}.`,
      onConfirm: () => setEditingEntry(loan),
    });
  };

  const handleDelete = (loan) => {
    requestPin({
      description: `Confirm your transaction PIN to delete the ${
        direction === "borrow" ? "borrowing from" : "loan to"
      } ${loan.person}. This cannot be undone.`,
      confirmLabel: "Delete",
      onConfirm: async () => {
        try {
          await deleteTransaction(loan.id);
        } catch (error) {
          window.alert(error.message || "Could not delete the loan.");
        }
      },
    });
  };

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={MdSwapHoriz}
        title={
          direction === "borrow" ? "Nothing borrowed yet" : "Nothing lent yet"
        }
        description={
          direction === "borrow"
            ? "Record money you owe and keep track of what you have paid back."
            : "Record money you have lent and keep track of what comes back."
        }
      />
    );
  }

  return (
    <>
      <ul className="divide-y divide-hairline">
        {rows.map((loan) => {
          const status = STATUS[direction][loan.loanStatus] || STATUS[direction].pending;
          const dueDate = direction === "borrow" ? loan.dueDate : loan.returnDate;

          return (
            <li
              key={loan.id}
              className="flex items-center gap-1 pr-2 transition-colors hover:bg-sunken/70"
            >
              <button
                type="button"
                onClick={() => navigate(`/loan/${loan.id}`)}
                className="flex min-w-0 flex-1 items-center gap-3 px-3 py-3 text-left cursor-pointer"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sunken text-ink-soft">
                  <MdSwapHoriz className="h-4 w-4" />
                </span>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">
                    {loan.person}
                  </p>
                  <p className="truncate text-xs text-ink-soft">
                    {loan.date}
                    {dueDate ? ` · due ${dueDate}` : ""}
                  </p>
                </div>

                <div className="hidden shrink-0 sm:block">
                  <Badge tone={status.tone}>{status.label}</Badge>
                </div>

                <Money
                  amount={loan.amount}
                  currency={currency}
                  className="shrink-0 text-sm font-medium"
                />

                <MdChevronRight className="h-4 w-4 shrink-0 text-ink-faint" />
              </button>

              <button
                type="button"
                onClick={() => handleEdit(loan)}
                aria-label="Edit loan"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-faint transition-colors hover:bg-sunken hover:text-ink cursor-pointer"
              >
                <MdEdit className="h-[18px] w-[18px]" />
              </button>

              <button
                type="button"
                onClick={() => handleDelete(loan)}
                aria-label="Delete loan"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-faint transition-colors hover:bg-expense-soft hover:text-expense cursor-pointer"
              >
                <MdDeleteOutline className="h-[18px] w-[18px]" />
              </button>
            </li>
          );
        })}
      </ul>

      {pinPrompt}

      <EditEntryModal
        entry={editingEntry}
        categories={categories}
        currency={currency}
        onClose={() => setEditingEntry(null)}
        onSubmit={updateTransaction}
      />
    </>
  );
}
