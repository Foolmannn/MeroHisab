import { useEffect, useRef, useState } from "react";
import { MdKeyboardCommandKey, MdAdd } from "react-icons/md";
import { useTransactions } from "../../contexts/TransactionContext";
import Button from "../ui/Button";

const EXAMPLES = [
  { key: "e", label: "Expense", example: "e-500-Food-Momo" },
  { key: "i", label: "Income", example: "i-50000-Salary-April" },
  { key: "l", label: "Lend", example: "l-500-Ram-Snack" },
  { key: "b", label: "Borrow", example: "b-500-Samir-Lunch" },
];

const TYPE_BY_KEY = { e: "expense", i: "income", l: "lend", b: "borrow" };

export default function QuickEntry() {
  const { addTransaction } = useTransactions();
  const [open, setOpen] = useState(false);
  const [command, setCommand] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    inputRef.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const close = () => {
    setOpen(false);
    setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    const parts = command.split("-").map((part) => part.trim());
    if (parts.length < 3) {
      setError("Write type-amount-name-note, for example e-500-Food-Momo.");
      return;
    }

    const type = TYPE_BY_KEY[parts[0].toLowerCase()];
    const amount = Number(parts[1]);

    if (!type) {
      setError("Start with e for expense, i for income, l for lend, or b for borrow.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("The amount must be a number greater than zero.");
      return;
    }

    const detail = parts[2];
    const note = parts.slice(3).join(" ");

    const today = new Date();
    const nextWeek = new Date();
    nextWeek.setDate(today.getDate() + 7);

    try {
      setSaving(true);
      setError("");
      await addTransaction({
        type,
        amount,
        date: today.toISOString().split("T")[0],
        note: note || detail,
        status: "Pending",
        ...(type === "lend" || type === "borrow"
          ? {
              person: detail,
              dueDate: nextWeek.toISOString().split("T")[0],
            }
          : { category: detail }),
      });
      setCommand("");
      close();
    } catch (submitError) {
      setError(submitError.message || "Could not save the entry.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-expanded={open}
        className="flex h-10 items-center gap-2 rounded-xl border border-hairline bg-surface px-3 text-sm text-ink-soft transition-colors hover:border-hairline-strong hover:text-ink cursor-pointer"
      >
        <MdKeyboardCommandKey className="h-[18px] w-[18px]" />
        <span className="hidden sm:inline">Quick entry</span>
      </button>

      {open ? (
        <>
          <div
            className="fixed inset-0 z-30 bg-canvas/70 lg:hidden"
            onClick={close}
          />
          <div className="fixed inset-x-0 bottom-0 z-40 rounded-t-2xl border-t border-hairline bg-surface p-5 lg:absolute lg:inset-x-auto lg:bottom-auto lg:right-0 lg:top-full lg:mt-2 lg:w-[440px] lg:rounded-2xl lg:border">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h3 className="text-[15px] font-semibold text-ink">Quick entry</h3>
                <p className="mt-0.5 text-xs text-ink-soft">
                  Type an entry as type-amount-name-note.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <input
                ref={inputRef}
                type="text"
                value={command}
                onChange={(event) => {
                  setCommand(event.target.value);
                  setError("");
                }}
                placeholder="e-500-Food-Momo"
                aria-label="Quick entry command"
                className="numeric h-12 w-full rounded-xl border border-hairline bg-sunken px-4 text-sm text-ink outline-none transition placeholder:text-ink-faint focus:border-accent focus:bg-surface"
              />

              {error ? (
                <p className="text-xs text-expense">{error}</p>
              ) : null}

              <div className="grid grid-cols-2 gap-2">
                {EXAMPLES.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setCommand(item.example);
                      setError("");
                      inputRef.current?.focus();
                    }}
                    className="rounded-xl border border-hairline bg-sunken px-3 py-2 text-left transition-colors hover:border-hairline-strong"
                  >
                    <span className="flex items-center gap-2">
                      <span className="numeric inline-flex h-5 w-5 items-center justify-center rounded-md bg-accent-soft text-[11px] font-medium text-accent-deep">
                        {item.key}
                      </span>
                      <span className="text-xs font-medium text-ink">{item.label}</span>
                    </span>
                    <span className="numeric mt-1 block truncate text-[11px] text-ink-faint">
                      {item.example}
                    </span>
                  </button>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button variant="ghost" onClick={close}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={saving}>
                  <MdAdd className="h-4 w-4" />
                  {saving ? "Saving…" : "Add entry"}
                </Button>
              </div>
            </form>
          </div>
        </>
      ) : null}
    </div>
  );
}
