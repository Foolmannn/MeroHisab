import { useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { useTransactions } from "../../contexts/TransactionContext";
import {
  getLegacySummary,
  isLegacyMigrationDone,
  markLegacyMigrationSkipped,
  migrateLegacyData,
} from "../../services/migration";
import Button from "../ui/Button";
import Alert from "../ui/Alert";

export default function LegacyDataMigrator() {
  const { user, refreshProfile } = useAuth();
  const { refreshData } = useTransactions();
  const [summary, setSummary] = useState(() => {
    if (!user || isLegacyMigrationDone(user.id)) return null;
    const legacy = getLegacySummary();
    return legacy.hasData ? legacy : null;
  });
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  if (!summary && !success) return null;

  const handleImport = async () => {
    setIsImporting(true);
    setError("");
    try {
      const result = await migrateLegacyData(user.id);
      await refreshProfile();
      await refreshData({ runRecurring: true });
      setSummary(null);
      setSuccess(
        `Imported ${result.transactions} transactions and ${result.loans} loan records.`,
      );
      window.setTimeout(() => setSuccess(""), 6000);
    } catch (importError) {
      console.error("Legacy data import failed", importError);
      setError(importError.message || "The import failed. Please try again.");
    } finally {
      setIsImporting(false);
    }
  };

  const handleSkip = () => {
    markLegacyMigrationSkipped(user.id);
    setSummary(null);
  };

  if (success) {
    return (
      <div className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-sm rounded-xl border border-income/40 bg-income-soft px-4 py-3 text-sm font-medium text-income lg:bottom-6 lg:left-rail">
        {success}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/80 p-4">
      <div className="w-full max-w-md rounded-2xl border border-hairline bg-surface p-6">
        <h2 className="text-lg font-semibold tracking-tight text-ink">
          Import your local Mero Hisab data?
        </h2>
        <p className="mt-2 text-sm text-ink-soft">
          We found data saved in this browser. Import it into your account so it
          is available on every device.
        </p>

        <div className="mt-5 grid grid-cols-3 gap-3">
          <Stat label="Transactions" value={summary.transactions} />
          <Stat label="Loans" value={summary.loans} />
          <Stat label="Recurring" value={summary.recurring} />
        </div>

        {error ? (
          <Alert tone="error" className="mt-4">
            {error}
          </Alert>
        ) : null}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Button
            variant="primary"
            onClick={handleImport}
            disabled={isImporting}
            className="flex-1"
          >
            {isImporting ? "Importing…" : "Import data"}
          </Button>
          <Button
            variant="secondary"
            onClick={handleSkip}
            disabled={isImporting}
            className="flex-1"
          >
            Skip
          </Button>
        </div>
        <p className="mt-3 text-xs text-ink-faint">
          Your old browser data is removed only after a successful import. The
          skip choice is remembered for this account.
        </p>
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-xl bg-sunken p-3 text-center">
      <p className="numeric text-lg font-medium text-ink">{value}</p>
      <p className="mt-0.5 text-xs text-ink-soft">{label}</p>
    </div>
  );
}
