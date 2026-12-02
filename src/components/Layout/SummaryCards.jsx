import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  MdAccountBalanceWallet,
  MdTrendingUp,
  MdRequestQuote,
  MdVolunteerActivism,
  MdCheckCircle,
} from "react-icons/md";
import { useTransactions } from "../../contexts/TransactionContext";
import { getDashboardSummary } from "../../services/dashboard";
import Money from "../ui/Money";

const EMPTY = {
  totalIncome: 0,
  totalExpense: 0,
  balance: 0,
  pendingBorrowed: 0,
  pendingLent: 0,
  repaidThisPeriod: 0,
};

export default function SummaryCards() {
  const { currency } = useTransactions();
  const [stats, setStats] = useState(EMPTY);

  useEffect(() => {
    let active = true;

    getDashboardSummary()
      .then((summary) => {
        if (active) setStats(summary);
      })
      .catch(() => {
        // The dashboard still renders with zeroed values if the RPC fails.
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="grid grid-cols-12 gap-4">
      <div className="col-span-12 lg:col-span-4 lg:row-span-2">
        <BalanceSlab currency={currency} stats={stats} />
      </div>

      <div className="col-span-6 lg:col-span-4">
        <StatTile
          to="/add-income"
          label="Income"
          icon={MdTrendingUp}
          iconClass="bg-income-soft text-income"
          amount={stats.totalIncome}
          currency={currency}
        />
      </div>

      <div className="col-span-6 lg:col-span-4">
        <StatTile
          to="/add-borrow"
          label="To pay"
          icon={MdRequestQuote}
          iconClass="bg-expense-soft text-expense"
          amount={stats.pendingBorrowed}
          currency={currency}
        />
      </div>

      <div className="col-span-6 lg:col-span-4">
        <StatTile
          to="/add-lend"
          label="To get"
          icon={MdVolunteerActivism}
          iconClass="bg-accent-soft text-accent-deep"
          amount={stats.pendingLent}
          currency={currency}
        />
      </div>

      <div className="col-span-6 lg:col-span-4">
        <StatTile
          to="/reports"
          label="Repaid this period"
          icon={MdCheckCircle}
          iconClass="bg-sunken text-ink-soft"
          amount={stats.repaidThisPeriod}
          currency={currency}
        />
      </div>
    </div>
  );
}

/**
 * The one saturated surface in the app: a clay slab ruled like the page of a
 * ledger, carrying the balance and how much of this period's income has
 * already been spent.
 */
function BalanceSlab({ currency, stats }) {
  const ratio =
    stats.totalIncome > 0 ? (stats.totalExpense / stats.totalIncome) * 100 : 0;
  const over = stats.totalExpense > stats.totalIncome;

  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-2xl bg-accent-fill p-6 text-on-accent">
      <div className="ledger-rules pointer-events-none absolute inset-0" aria-hidden="true" />

      <div className="relative flex items-start justify-between gap-4">
        <p className="text-sm text-on-accent/80">Total balance</p>
        <MdAccountBalanceWallet className="h-5 w-5 shrink-0 text-on-accent/70" />
      </div>

      <p className="numeric relative mt-3 text-4xl font-medium leading-none tracking-tight lg:text-[2.75rem]">
        <span className="opacity-70">{currency}</span>{" "}
        {stats.balance.toLocaleString()}
      </p>

      <div className="relative mt-auto pt-10">
        <div className="flex items-baseline justify-between gap-3 text-xs text-on-accent/80">
          <span>Spent this period</span>
          <span className="numeric">
            {stats.totalExpense.toLocaleString()}
          </span>
        </div>

        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-on-accent/25">
          <div
            className="h-full rounded-full bg-on-accent transition-[width] duration-500 ease-out"
            style={{ width: `${Math.min(100, ratio)}%` }}
          />
        </div>

        <p className="mt-2 text-xs text-on-accent/75">
          {stats.totalIncome > 0
            ? `${Math.round(ratio)}% of ${currency}${stats.totalIncome.toLocaleString()} income`
            : over
              ? "No income recorded this period"
              : "No income recorded this period"}
        </p>
      </div>
    </div>
  );
}

function StatTile({ to, label, icon: Icon, iconClass, amount, currency }) {
  return (
    <Link
      to={to}
      className="flex h-full flex-col rounded-2xl border border-hairline bg-surface p-5 transition-colors hover:border-hairline-strong"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-ink-soft">{label}</p>
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconClass}`}
        >
          <Icon className="h-[18px] w-[18px]" />
        </span>
      </div>
      <Money
        amount={amount}
        currency={currency}
        className="mt-4 text-2xl font-medium tracking-tight lg:text-[1.75rem]"
      />
    </Link>
  );
}
