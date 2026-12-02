import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MdLightMode, MdDarkMode, MdNotifications } from "react-icons/md";
import { useTheme } from "../../contexts/ThemeContext";
import { useAuth } from "../../contexts/AuthContext";
import { useTransactions } from "../../contexts/TransactionContext";
import Logo from "../Brand/Logo";
import QuickEntry from "./QuickEntry";

export default function Topbar() {
  const { theme, toggleTheme } = useTheme();
  const { user, profile } = useAuth();
  const { notifications, setNotifications } = useTransactions();

  const [showNotifications, setShowNotifications] = useState(false);
  const notificationRef = useRef(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const displayName =
    profile?.firstName || user?.user_metadata?.first_name || "Account";

  const initial = displayName.trim().charAt(0).toUpperCase() || "?";

  const today = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  useEffect(() => {
    function handleClickOutside(event) {
      if (
        notificationRef.current &&
        !notificationRef.current.contains(event.target)
      ) {
        setShowNotifications(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-40 flex h-16 items-center justify-between gap-3 border-b border-hairline bg-surface px-4 lg:left-rail lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <Logo className="lg:hidden" />
        <p className="hidden text-sm text-ink-soft lg:block">{today}</p>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <QuickEntry />

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={
            theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
          }
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-hairline bg-surface text-ink-soft transition-colors hover:border-hairline-strong hover:text-ink cursor-pointer"
        >
          {theme === "dark" ? (
            <MdLightMode className="h-[18px] w-[18px]" />
          ) : (
            <MdDarkMode className="h-[18px] w-[18px]" />
          )}
        </button>

        <div className="relative" ref={notificationRef}>
          <button
            type="button"
            onClick={() => setShowNotifications(!showNotifications)}
            aria-label="Notifications"
            aria-expanded={showNotifications}
            className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-hairline bg-surface text-ink-soft transition-colors hover:border-hairline-strong hover:text-ink cursor-pointer"
          >
            <MdNotifications className="h-[18px] w-[18px]" />
            {unreadCount > 0 ? (
              <span className="numeric absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-expense px-1 text-[10px] font-medium text-white">
                {unreadCount}
              </span>
            ) : null}
          </button>

          {showNotifications ? (
            <div className="absolute right-0 top-12 z-50 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-hairline bg-surface shadow-lg shadow-black/5">
              <div className="flex items-center justify-between border-b border-hairline px-4 py-3">
                <h3 className="text-sm font-semibold text-ink">Notifications</h3>
                {notifications.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setNotifications([])}
                    className="text-xs text-expense transition-colors hover:text-expense/80"
                  >
                    Clear all
                  </button>
                ) : null}
              </div>

              <div className="quiet-scroll max-h-72 overflow-y-auto">
                {notifications.length > 0 ? (
                  notifications.map((notification) => (
                    <div
                      key={notification.id}
                      className={`flex gap-3 border-b border-hairline px-4 py-3 last:border-b-0 ${
                        notification.read ? "" : "bg-accent-soft/50"
                      }`}
                    >
                      <span
                        className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                          notification.type === "warning"
                            ? "bg-warning"
                            : "bg-income"
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="text-sm leading-snug text-ink">
                          {notification.text}
                        </p>
                        <p className="mt-0.5 text-xs text-ink-faint">
                          {notification.time}
                        </p>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="px-4 py-10 text-center text-sm text-ink-soft">
                    No new alerts.
                  </p>
                )}
              </div>

              {notifications.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setNotifications((prev) =>
                      prev.map((n) => ({ ...n, read: true })),
                    );
                    setShowNotifications(false);
                  }}
                  className="w-full border-t border-hairline px-4 py-3 text-xs font-medium text-ink-soft transition-colors hover:bg-sunken hover:text-ink"
                >
                  Mark all as read
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        <Link
          to="/settings"
          className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-sm font-semibold text-accent-deep transition-colors hover:bg-accent hover:text-on-accent"
          aria-label="Account settings"
        >
          {initial}
        </Link>
      </div>
    </header>
  );
}
