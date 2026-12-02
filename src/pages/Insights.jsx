import { MdAutoAwesome, MdRefresh } from "react-icons/md";
import { useInsights } from "../contexts/InsightsContext";
import { isPreviewMode } from "../lib/mlApi";
import PageShell from "../components/ui/PageShell";
import PageHeader from "../components/ui/PageHeader";
import Panel from "../components/ui/Panel";
import Button from "../components/ui/Button";
import Alert from "../components/ui/Alert";
import EmptyState from "../components/ui/EmptyState";
import FreeTierNotice from "../components/ui/FreeTierNotice";
import HealthScoreCard from "../components/Insights/HealthScoreCard";
import SpendingPatternsPanel from "../components/Insights/SpendingPatternsPanel";
import SavingsProjections from "../components/Insights/SavingsProjections";

function InsightsSkeleton() {
  return (
    <div className="grid grid-cols-12 gap-4" aria-label="Loading AI insights">
      {[
        "xl:col-span-12",
        "xl:col-span-7",
        "xl:col-span-5",
      ].map((width, index) => (
        <Panel key={width} className={`col-span-12 ${width}`}>
          <div className="animate-pulse p-5">
            <div className="h-4 w-40 rounded bg-sunken" />
            <div className="mt-5 h-24 rounded-xl bg-sunken" />
            <div className="mt-4 space-y-3">
              <div className="h-3 rounded bg-sunken" />
              <div className="h-3 w-5/6 rounded bg-sunken" />
              {index === 0 ? <div className="h-3 w-2/3 rounded bg-sunken" /> : null}
            </div>
          </div>
        </Panel>
      ))}
    </div>
  );
}

export default function Insights() {
  const { summary, meta, loading, slow, error, isDemo, refresh } = useInsights();
  const preview = isPreviewMode();

  return (
    <PageShell>
      <PageHeader
        title="AI insights"
        description="Your financial health, spending patterns and savings outlook, calculated from complete months."
        actions={
          <Button variant="secondary" onClick={refresh} disabled={loading} className="cursor-pointer">
            <MdRefresh className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        }
        className="mb-6"
      />

      <div className="mb-4 space-y-3">
        {isDemo ? (
          <Alert tone="info">
            Demo data is on. These insights use synthetic transactions, not your
            account. Open the app with <span className="numeric">?demo=0</span> to
            return to live data.
          </Alert>
        ) : null}
        {meta?.insufficientData ? (
          <Alert tone="info">
            Some insights need more history. Add complete months of transactions,
            budgets or savings contributions to make them more reliable.
          </Alert>
        ) : null}
        {!preview ? <FreeTierNotice /> : null}
        {error && summary ? (
          <Alert tone="error">
            Showing the last available insights. {error.message}
          </Alert>
        ) : null}
      </div>

      {preview ? (
        <Panel>
          <EmptyState
            icon={MdAutoAwesome}
            title="Insights are disabled in preview mode"
            description="Open the signed-in app with the ML service running to see live analysis."
          />
        </Panel>
      ) : null}

      {!preview && loading && !summary ? (
        <>
          <InsightsSkeleton />
          <p className="mt-3 text-center text-xs text-ink-faint">
            {slow
              ? "Still analyzing. The free AI server may be waking up — this can take up to a minute."
              : "Analyzing your complete months — this can take a few seconds the first time."}
          </p>
        </>
      ) : null}

      {!preview && error && !summary && !loading ? (
        <Panel>
          <EmptyState
            icon={MdAutoAwesome}
            title="Insights are unavailable"
            description={error.message}
            action={
              <Button variant="primary" onClick={refresh}>
                Try again
              </Button>
            }
          />
        </Panel>
      ) : null}

      {summary ? (
        <>
          <div className="grid grid-cols-12 gap-4">
            <div className="col-span-12">
              <HealthScoreCard health={summary.health} />
            </div>
            <div className="col-span-12 xl:col-span-7">
              <SpendingPatternsPanel patterns={summary.patterns} />
            </div>
            <div className="col-span-12 xl:col-span-5">
              <SavingsProjections savings={summary.savings} />
            </div>
          </div>

          {meta?.warnings?.length ? (
            <details className="mt-4 rounded-xl border border-hairline bg-surface px-4 py-3 text-sm text-ink-soft">
              <summary className="cursor-pointer font-medium text-ink">
                About these estimates
              </summary>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs leading-5">
                {meta.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
              {meta.sampleSize ? (
                <p className="numeric mt-3 text-xs text-ink-faint">
                  Analysis sample: {meta.sampleSize} records.
                </p>
              ) : null}
            </details>
          ) : null}
        </>
      ) : null}
    </PageShell>
  );
}
