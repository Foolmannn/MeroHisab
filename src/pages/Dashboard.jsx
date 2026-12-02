import PageShell from "../components/ui/PageShell";
import PageHeader from "../components/ui/PageHeader";
import SummaryCards from "../components/Layout/SummaryCards";
import ChartSection from "../components/Layout/ChartSection";
import CategoryChart from "../components/Layout/CategoryChart";
import TransactionsTable from "../components/Layout/TransactionsTable";
import BudgetWidget from "../components/Layout/BudgetWidget";
import InsightsWidget from "../components/Insights/InsightsWidget";

export default function Dashboard() {
  return (
    <PageShell>
      <PageHeader
        title="Dashboard"
        description="Everything you have spent, earned and still owe."
        className="mb-6"
      />

      <SummaryCards />

      <div className="mt-4 grid grid-cols-12 gap-4">
        <div className="col-span-12">
          <InsightsWidget />
        </div>

        <div className="col-span-12 lg:col-span-8">
          <ChartSection />
        </div>

        <div className="col-span-12 lg:col-span-4">
          <CategoryChart />
        </div>

        <div className="col-span-12 lg:col-span-4">
          <BudgetWidget />
        </div>

        <div className="col-span-12 lg:col-span-8">
          <TransactionsTable />
        </div>
      </div>
    </PageShell>
  );
}
