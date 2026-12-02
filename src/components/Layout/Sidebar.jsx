import { NavLink } from "react-router-dom";
import {
  MdDashboard,
  MdBarChart,
  MdReceipt,
  MdPayments,
  MdRequestQuote,
  MdVolunteerActivism,
  MdAccountBalanceWallet,
  MdSavings,
  MdSettings,
  MdAutoAwesome,
} from "react-icons/md";
import Logo from "../Brand/Logo";

const GROUPS = [
  {
    label: "Overview",
    items: [
      { to: "/", label: "Dashboard", icon: MdDashboard, end: true },
      { to: "/insights", label: "AI insights", icon: MdAutoAwesome },
      { to: "/reports", label: "Reports", icon: MdBarChart },
    ],
  },
  {
    label: "Transactions",
    items: [
      { to: "/add-expense", label: "Add expense", icon: MdReceipt },
      { to: "/add-income", label: "Add income", icon: MdPayments },
      { to: "/add-borrow", label: "Borrow", icon: MdRequestQuote },
      { to: "/add-lend", label: "Lend", icon: MdVolunteerActivism },
    ],
  },
  {
    label: "Planning",
    items: [
      { to: "/budgets", label: "Budgets", icon: MdAccountBalanceWallet },
      { to: "/savings", label: "Savings goals", icon: MdSavings },
    ],
  },
];

export function NavItem({ to, label, icon: Icon, end = false }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors ${
          isActive
            ? "bg-accent-soft font-medium text-accent-deep"
            : "text-ink-soft hover:bg-sunken hover:text-ink"
        }`
      }
    >
      <Icon className="h-[18px] w-[18px] shrink-0" />
      <span className="truncate">{label}</span>
    </NavLink>
  );
}

export default function Sidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-rail flex-col border-r border-hairline bg-surface lg:flex">
      <div className="flex h-16 shrink-0 items-center border-b border-hairline px-5">
        <Logo />
      </div>

      <nav className="quiet-scroll flex-1 overflow-y-auto px-3 py-5">
        {GROUPS.map((group) => (
          <div key={group.label} className="mb-6 last:mb-0">
            <p className="px-3 pb-2 text-xs font-medium text-ink-faint">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.to}>
                  <NavItem {...item} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-hairline p-3">
        <NavItem to="/settings" label="Settings" icon={MdSettings} />
      </div>
    </aside>
  );
}
