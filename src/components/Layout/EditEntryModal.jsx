import { useEffect, useState } from "react";
import Modal from "../ui/Modal";
import Button from "../ui/Button";
import Alert from "../ui/Alert";
import { MoneyInput, Select, TextInput, Textarea } from "../ui/Field";

function toForm(entry) {
  if (!entry) {
    return {
      amount: "",
      category: "",
      date: new Date().toISOString().split("T")[0],
      note: "",
      person: "",
      dueDate: "",
    };
  }

  return {
    amount: entry.amount != null ? String(entry.amount) : "",
    category: entry.category || "",
    date: entry.date || new Date().toISOString().split("T")[0],
    note: entry.note || "",
    person: entry.person || "",
    dueDate: entry.dueDate || entry.returnDate || "",
  };
}

export default function EditEntryModal({ entry, categories, currency, onClose, onSubmit }) {
  const isLoan = entry?.kind === "loan";
  const [form, setForm] = useState(() => toForm(entry));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (entry) {
      setForm(toForm(entry));
      setError("");
    }
  }, [entry]);

  const options = categories.filter((c) =>
    isLoan ? false : c.kind === entry?.type,
  );

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (!form.amount || Number(form.amount) <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }

    setIsSubmitting(true);
    try {
      const patch = {
        amount: Number(form.amount),
        date: form.date,
        note: form.note,
      };

      if (isLoan) {
        patch.person = form.person;
        if (entry.type === "borrow") patch.dueDate = form.dueDate || null;
        else patch.returnDate = form.dueDate || null;
      } else if (form.category) {
        patch.category = form.category;
      }

      await onSubmit(entry.id, patch);
      onClose();
    } catch (submitError) {
      setError(submitError.message || "Could not save changes.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      open={Boolean(entry)}
      onClose={onClose}
      title="Edit entry"
      description={isLoan ? "Update this loan entry." : "Update this transaction."}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <MoneyInput
          label="Amount"
          currency={currency}
          name="amount"
          value={form.amount}
          onChange={handleChange}
          step="0.01"
          min="0.01"
          required
          autoFocus
        />

        {isLoan ? (
          <TextInput
            label="Person"
            name="person"
            value={form.person}
            onChange={handleChange}
            required
          />
        ) : (
          <Select
            label="Category"
            name="category"
            value={form.category}
            onChange={handleChange}
          >
            <option value="">Select a category</option>
            {options.map((category) => (
              <option key={category.id} value={category.name}>
                {category.name}
              </option>
            ))}
          </Select>
        )}

        <div className={isLoan ? "grid grid-cols-1 gap-4 sm:grid-cols-2" : ""}>
          <TextInput
            label="Date"
            type="date"
            name="date"
            value={form.date}
            onChange={handleChange}
            required
          />
          {isLoan ? (
            <TextInput
              label={entry.type === "borrow" ? "Due date" : "Return date"}
              type="date"
              name="dueDate"
              value={form.dueDate}
              onChange={handleChange}
            />
          ) : null}
        </div>

        <Textarea
          label="Note"
          name="note"
          value={form.note}
          onChange={handleChange}
          rows={2}
          placeholder="Optional note"
        />

        {error ? <Alert tone="error">{error}</Alert> : null}

        <div className="mt-1 flex gap-2">
          <Button
            type="submit"
            variant="primary"
            disabled={isSubmitting}
            className="flex-1"
          >
            {isSubmitting ? "Saving…" : "Save changes"}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}