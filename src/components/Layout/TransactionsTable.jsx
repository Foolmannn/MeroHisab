import { useMemo, useState } from "react";
import {
  MdShoppingBag,
  MdRestaurant,
  MdWork,
  MdRedeem,
  MdReceipt,
  MdHelpOutline,
  MdDeleteOutline,
  MdEdit,
  MdSwapHoriz,
} from "react-icons/md";
import { useNavigate } from "react-router-dom";
import { useTransactions } from "../../contexts/TransactionContext";
import usePinPrompt from "../../hooks/usePinPrompt";
import Panel from "../ui/Panel";
import Badge from "../ui/Badge";
import Money from "../ui/Money";
import EditEntryModal from "./EditEntryModal";

const getIcon = (category) => {
  const cat = category?.toLowerCase() || "";
  if (cat.includes("salary") || cat.includes("work")) return MdWork;
  if (cat.includes("grocery") || cat.includes("food")) return MdRestaurant;
  if (cat.includes("shopping")) return MdShoppingBag;
  if (cat.includes("gift")) return MdRedeem;
  if (cat.includes("bill")) return MdReceipt;
  return MdHelpOutline;
};

const LOAN_STATUS = {
  pending: "Pending",
  partially_repaid: "Partly paid",
  repaid: "Settled",
  cancelled: "Cancelled",
};

export default function TransactionsTable() {
  const { transactions, deleteTransaction, updateTransaction, categories, currency } =
    useTransactions();
  const navigate = useNavigate();
  const { requestPin, pinPrompt } = usePinPrompt();

  const [editingEntry, setEditingEntry] = useState(null);

  const handleDelete = (entry) => {
    const label =
      entry.kind === "loan" ? entry.person : entry.note || entry.category;

    requestPin({
      description: `Confirm your transaction PIN to delete "${
        label || "this entry"
      }". This cannot be undone.`,
      confirmLabel: "Delete",
      onConfirm: async () => {
        try {
          await deleteTransaction(entry.id);
        } catch (error) {
          window.alert(error.message || "Could not delete the entry.");
        }
      },
    });
  };

  const handleEdit = (entry) => {
    requestPin({
      description: "Confirm your transaction PIN to edit this entry.",
      onConfirm: () => setEditingEntry(entry),
    });
  };

  const recent = useMemo(
    () =>
      [...transactions]
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, 8),
    [transactions],
  );

  return (
    <Panel
      title="Recent activity"
      description={`${transactions.length} entries recorded`}
      bodyClassName="px-2 pb-2"
    >
      {recent.length > 0 ? (
        <ul className="divide-y divide-hairline">
          {recent.map((entry) => {
            const isLoan = entry.kind === "loan";

            if (isLoan) {
              return (
                <Row
                  key={entry.id}
                  icon={MdSwapHoriz}
                  title={entry.person}
                  subtitle={entry.type === "borrow" ? "Borrowed from" : "Lent to"}
                  date={entry.date}
                  badge={
                    <Badge
                      tone={
                        entry.loanStatus === "repaid"
                          ? "income"
                          : entry.loanStatus === "partially_repaid"
                            ? "warning"
                            : "neutral"
                      }
                    >
                      {LOAN_STATUS[entry.loanStatus] || "Pending"}
                    </Badge>
                  }
                  amount={entry.amount}
                  currency={currency}
                  onClick={() => navigate(`/loan/${entry.id}`)}
                  onEdit={() => handleEdit(entry)}
                  onDelete={() => handleDelete(entry)}
                />
              );
            }

            const isIncome = entry.type === "income";

            return (
              <Row
                key={entry.id}
                icon={getIcon(entry.category)}
                title={entry.note || entry.category || "Entry"}
                subtitle={entry.category}
                date={entry.date}
                amount={entry.amount}
                currency={currency}
                sign={isIncome ? "+" : "-"}
                tone={isIncome ? "income" : "expense"}
                onEdit={() => handleEdit(entry)}
                onDelete={() => handleDelete(entry)}
              />
            );
          })}
        </ul>
      ) : (
        <p className="px-5 py-12 text-center text-sm text-ink-soft">
          Nothing recorded yet. Add your first expense to get started.
        </p>
      )}

      {pinPrompt}

      <EditEntryModal
        entry={editingEntry}
        categories={categories}
        currency={currency}
        onClose={() => setEditingEntry(null)}
        onSubmit={updateTransaction}
      />
    </Panel>
  );
}

function Row({
  icon: Icon,
  title,
  subtitle,
  date,
  badge,
  amount,
  currency,
  sign,
  tone = "neutral",
  onClick,
  onEdit,
  onDelete,
}) {
  return (
    <li
      className={`flex items-center gap-3 px-3 py-3 transition-colors hover:bg-sunken/70 ${
        onClick ? "cursor-pointer" : ""
      }`}
      onClick={onClick}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sunken text-ink-soft">
        <Icon className="h-4 w-4" />
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink">{title}</p>
        <p className="truncate text-xs text-ink-soft">{subtitle}</p>
      </div>

      {badge ? <div className="hidden sm:block">{badge}</div> : null}

      <span className="numeric hidden shrink-0 text-xs text-ink-faint md:block">
        {date}
      </span>

      <Money
        amount={amount}
        currency={currency}
        sign={sign}
        tone={tone}
        className="shrink-0 text-sm font-medium"
      />

      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onEdit();
        }}
        aria-label="Edit entry"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-faint transition-colors hover:bg-sunken hover:text-ink"
      >
        <MdEdit className="h-[18px] w-[18px] cursor-pointer" />
      </button>

      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onDelete();
        }}
        aria-label="Delete entry"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-faint transition-colors hover:bg-expense-soft hover:text-expense"
      >
        <MdDeleteOutline className="h-[18px] w-[18px] cursor-pointer" />
      </button>
    </li>
  );
}