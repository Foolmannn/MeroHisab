import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  MdDashboard,
  MdReceipt,
  MdAccountBalanceWallet,
  MdBarChart,
  MdMoreHoriz,
  MdPayments,
  MdRequestQuote,
  MdVolunteerActivism,
  MdSavings,
  MdSettings,
  MdAutoAwesome,
} from "react-icons/md";

const PRIMARY = [
  { to: "/", label: "Home", icon: MdDashboard, end: true },
  { to: "/add-expense", label: "Expense", icon: MdReceipt },
  { to: "/budgets", label: "Budgets", icon: MdAccountBalanceWallet },
  { to: "/reports", label: "Reports", icon: MdBarChart },
];

const SECONDARY = [
  { to: "/insights", label: "AI insights", icon: MdAutoAwesome },
  { to: "/add-income", label: "Add income", icon: MdPayments },
  { to: "/add-borrow", label: "Borrow", icon: MdRequestQuote },
  { to: "/add-lend", label: "Lend", icon: MdVolunteerActivism },
  { to: "/savings", label: "Savings goals", icon: MdSavings },
  { to: "/settings", label: "Settings", icon: MdSettings },
];

export default function MobileNav() {
  const [sheetOpen, setSheetOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setSheetOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!sheetOpen) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") setSheetOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sheetOpen]);

  return (
    <>
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-hairline bg-surface lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <ul className="grid grid-cols-5">
          {PRIMARY.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex h-16 flex-col items-center justify-center gap-1 text-[11px] transition-colors ${
                    isActive ? "text-accent-deep" : "text-ink-soft"
                  }`
                }
              >
                <item.icon className="h-5 w-5" />
                <span>{item.label}</span>
              </NavLink>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              aria-expanded={sheetOpen}
              className="flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] text-ink-soft transition-colors"
            >
              <MdMoreHoriz className="h-5 w-5" />
              <span>More</span>
            </button>
          </li>
        </ul>
      </nav>

      {sheetOpen ? (
        <>
          <div
            className="fixed inset-0 z-40 bg-canvas/70 lg:hidden"
            onClick={() => setSheetOpen(false)}
          />
          <div className="fixed inset-x-0 bottom-0 z-50 rounded-t-2xl border-t border-hairline bg-surface px-4 pb-8 pt-3 lg:hidden">
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-hairline-strong" />
            <p className="px-1 pb-2 text-xs font-medium text-ink-faint">
              More pages
            </p>
            <ul className="space-y-0.5">
              {SECONDARY.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition-colors ${
                        isActive
                          ? "bg-accent-soft font-medium text-accent-deep"
                          : "text-ink-soft hover:bg-sunken hover:text-ink"
                      }`
                    }
                  >
                    <item.icon className="h-5 w-5 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        </>
      ) : null}
    </>
  );
}
