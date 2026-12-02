import { useState } from "react";
import { useTransactions } from "../contexts/TransactionContext";
import PageShell from "../components/ui/PageShell";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import Button from "../components/ui/Button";
import Alert from "../components/ui/Alert";
import { MoneyInput, Textarea } from "../components/ui/Field";
import LoanList from "../components/Layout/LoanList";
import { MdCalendarToday, MdPerson } from "react-icons/md";

const EMPTY_FORM = {
  person: "",
  amount: "",
  date: new Date().toISOString().split("T")[0],
  dueDate: "",
  note: "",
};

export default function BorrowSection() {
  const { addTransaction, currency } = useTransactions();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.person.trim()) {
      setError("Enter who you borrowed from.");
      return;
    }
    if (!form.amount || Number(form.amount) <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }

    setIsSubmitting(true);
    setError("");
    setNotice("");
    try {
      await addTransaction({
        type: "borrow",
        amount: Number(form.amount),
        person: form.person.trim(),
        date: form.date,
        dueDate: form.dueDate,
        note: form.note,
        status: "Pending",
      });

      setForm(EMPTY_FORM);
      setNotice("Borrowing recorded.");
    } catch (submitError) {
      setError(submitError.message || "Could not save the borrowing.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PageShell>
      <PageHeader
        title="Borrow"
        description="Record money you owe, then log each repayment as it happens."
        className="mb-6"
      />

      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-12 lg:col-span-7">
          <Panel bodyClassName="p-5 sm:p-6">
            <form onSubmit={handleSubmit} className="flex flex-col gap-5">
              <MoneyInput
                label="Amount borrowed"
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

              <div>
                <label
                  htmlFor="borrow-person"
                  className="mb-1.5 block text-sm font-medium text-ink-soft"
                >
                  Borrowed from
                </label>
                <div className="relative">
                  <MdPerson className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                  <input
                    id="borrow-person"
                    type="text"
                    name="person"
                    value={form.person}
                    onChange={handleChange}
                    placeholder="Name"
                    required
                    className="h-11 w-full rounded-xl border border-hairline bg-sunken pl-10 pr-3.5 text-sm text-ink outline-none transition placeholder:text-ink-faint focus:border-accent focus:bg-surface"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="borrow-date"
                    className="mb-1.5 block text-sm font-medium text-ink-soft"
                  >
                    Date
                  </label>
                  <div className="relative">
                    <MdCalendarToday className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                    <input
                      id="borrow-date"
                      type="date"
                      name="date"
                      value={form.date}
                      onChange={handleChange}
                      className="h-11 w-full rounded-xl border border-hairline bg-sunken pl-10 pr-3.5 text-sm text-ink outline-none transition focus:border-accent focus:bg-surface"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="borrow-due"
                    className="mb-1.5 block text-sm font-medium text-ink-soft"
                  >
                    Due date
                  </label>
                  <div className="relative">
                    <MdCalendarToday className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                    <input
                      id="borrow-due"
                      type="date"
                      name="dueDate"
                      value={form.dueDate}
                      onChange={handleChange}
                      className="h-11 w-full rounded-xl border border-hairline bg-sunken pl-10 pr-3.5 text-sm text-ink outline-none transition focus:border-accent focus:bg-surface"
                    />
                  </div>
                </div>
              </div>

              <Textarea
                label="Note"
                name="note"
                value={form.note}
                onChange={handleChange}
                rows={3}
                placeholder="What is it for?"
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
                  {isSubmitting ? "Saving…" : "Save borrowing"}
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
            title="Borrow history"
            description="Open a loan to record a repayment"
            bodyClassName="px-2 pb-2"
          >
            <LoanList direction="borrow" />
          </Panel>
        </div>
      </div>
    </PageShell>
  );
}
