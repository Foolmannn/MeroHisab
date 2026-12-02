import { lazy, Suspense } from 'react'
import { useAuth } from './contexts/AuthContext'
import { useTransactions } from './contexts/TransactionContext'
import { Routes, Route } from 'react-router-dom'
import Sidebar from './components/Layout/Sidebar'
import Topbar from './components/Layout/Topbar'
import MobileNav from './components/Layout/MobileNav'
import Spinner from './components/ui/Spinner'

// Route-level code splitting: each page (and its heavy deps like recharts)
// loads on demand instead of shipping in the initial bundle.
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Insights = lazy(() => import('./pages/Insights'))
const AddExpense = lazy(() => import('./pages/AddExpense'))
const AddIncome = lazy(() => import('./pages/Income'))
const BorrowSection = lazy(() => import('./pages/Borrow'))
const LendSection = lazy(() => import('./pages/Lend'))
const LoanDetail = lazy(() => import('./pages/LoanDetail'))
const Budgets = lazy(() => import('./pages/Budgets'))
const Savings = lazy(() => import('./pages/Savings'))
const SettingsSection = lazy(() => import('./pages/Settings'))
const ReportSection = lazy(() => import('./pages/Reports'))
const Onboarding = lazy(() => import('./components/Layout/Onboarding'))
const LegacyDataMigrator = lazy(() =>
  import('./components/Layout/LegacyDataMigrator'),
)

function RouteFallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <Spinner className="h-6 w-6" />
    </div>
  )
}

function App() {
  const { user, loading } = useAuth()
  const { error } = useTransactions()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <div className="flex flex-col items-center gap-3">
          <Spinner className="h-7 w-7" />
          <p className="text-sm text-ink-soft">Loading Mero Hisab…</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <Suspense fallback={<RouteFallback />}>
        <Onboarding />
      </Suspense>
    )
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <Sidebar />
      <Topbar />
      <MobileNav />

      {error && (
        <div className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-lg rounded-xl border border-expense/40 bg-expense-soft px-4 py-3 text-sm font-medium text-expense lg:bottom-6 lg:left-rail">
          Could not load your financial data: {error.message || 'Unknown error'}
        </div>
      )}

      <Suspense fallback={null}>
        <LegacyDataMigrator />
      </Suspense>

      <div className="lg:pl-rail">
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/insights" element={<Insights />} />
            <Route path="/add-expense" element={<AddExpense />} />
            <Route path="/add-income" element={<AddIncome />} />
            <Route path="/add-borrow" element={<BorrowSection />} />
            <Route path="/add-lend" element={<LendSection />} />
            <Route path="/loan/:id" element={<LoanDetail />} />
            <Route path="/budgets" element={<Budgets />} />
            <Route path="/savings" element={<Savings />} />
            <Route path="/settings" element={<SettingsSection />} />
            <Route path="/reports" element={<ReportSection />} />
            <Route path="*" element={<Dashboard />} />
          </Routes>
        </Suspense>
      </div>
    </div>
  )
}

export default App