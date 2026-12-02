import { MdAutoAwesome } from "react-icons/md";
import useCategorySuggestion from "../../hooks/useCategorySuggestion";

const MIN_CONFIDENCE = 0.25;

/** An optional suggestion; never changes the form until Apply is pressed. */
export default function CategorySuggestion({
  note,
  amount,
  type = "expense",
  categories,
  value,
  onApply,
}) {
  const { suggestion } = useCategorySuggestion({ note, amount, type });

  // Once the user has chosen, their explicit choice always wins.
  if (value || !suggestion?.categoryName) return null;
  if (suggestion.confidence < MIN_CONFIDENCE) return null;

  const category =
    categories.find((item) => item.id === suggestion.categoryId) ||
    categories.find(
      (item) =>
        item.name.toLowerCase() === suggestion.categoryName.toLowerCase(),
    );
  if (!category) return null;

  return (
    <div className="-mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-accent/20 bg-accent-soft/50 px-3 py-2.5 text-sm">
      <MdAutoAwesome className="h-4 w-4 shrink-0 text-accent-deep" />
      <p className="min-w-0 flex-1 text-ink-soft">
        Suggested from your note:{" "}
        <span className="font-medium text-ink">{category.name}</span>{" "}
        <span className="numeric text-xs text-ink-faint">
          {Math.round(suggestion.confidence * 100)}% match
        </span>
      </p>
      <button
        type="button"
        onClick={() => onApply(category.name)}
        className="rounded-lg px-2.5 py-1 text-sm font-medium text-accent-deep transition-colors hover:bg-accent-soft"
      >
        Apply
      </button>
    </div>
  );
}
