import { useTransactions } from "../../contexts/TransactionContext";
import Panel from "../ui/Panel";
import CategoryPieChart from "../Charts/CategoryPieChart";

export default function CategoryChart() {
  const { transactions, currency } = useTransactions();

  return (
    <Panel
      title="Top categories"
      description="Where the money went"
      bodyClassName="px-5 pb-5 pt-4"
      className="flex-1"
    >
      {transactions?.length > 0 ? (
        <CategoryPieChart data={transactions} currency={currency} />
      ) : (
        <div className="flex h-56 items-center justify-center text-sm text-ink-soft">
          No expenses recorded yet.
        </div>
      )}
    </Panel>
  );
}
