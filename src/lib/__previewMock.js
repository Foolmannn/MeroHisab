/**
 * In-memory Supabase double used by the visual preview mode.
 *
 * It is loaded only in development builds (`?mock=1` in the URL) so the UI can
 * be explored without a live project. It never holds real data and is never
 * bundled into a production build.
 */

import { DEFAULT_CATEGORIES } from "../services/defaultCategories"

const USER_ID = "11111111-1111-4111-8111-111111111111"

const day = (offset) => {
  const d = new Date()
  d.setDate(d.getDate() - offset)
  return d.toISOString().slice(0, 10)
}

const monthStart = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`
}

const categories = DEFAULT_CATEGORIES.map(([name, kind], i) => ({
  id: `c${i}`,
  user_id: USER_ID,
  name,
  kind,
  color: null,
  icon: null,
  is_default: true,
}))

const catByName = (name, kind) => {
  const found = categories.find((c) => c.name === name && (!kind || c.kind === kind))
  return found ? { id: found.id, name: found.name, kind: found.kind } : null
}

const catId = (name, kind) => catByName(name, kind)?.id ?? null

const rawTransactions = [
  { type: "expense", amount: 450, category: "Food", note: "Momo with the team", date: day(1) },
  { type: "income", amount: 85000, category: "Salary", note: "November salary", date: day(3) },
  { type: "expense", amount: 1800, category: "Transport", note: "Fuel", date: day(4) },
  { type: "expense", amount: 6200, category: "Shopping", note: "Winter jacket", date: day(6) },
  { type: "expense", amount: 2400, category: "Food", note: "Groceries", date: day(8) },
  { type: "expense", amount: 950, category: "Health", note: "Pharmacy", date: day(10) },
  { type: "income", amount: 12000, category: "Freelance", note: "Logo design", date: day(12) },
  { type: "expense", amount: 3400, category: "Other", note: "Household", date: day(14) },
  { type: "expense", amount: 760, category: "Food", note: "Breakfast", date: day(16) },
  { type: "expense", amount: 5200, category: "Shopping", note: "Shoes", date: day(19) },
  { type: "income", amount: 85000, category: "Salary", note: "October salary", date: day(24) },
  { type: "expense", amount: 2100, category: "Transport", note: "Taxi", date: day(28) },
  { type: "expense", amount: 4300, category: "Food", note: "Weekend groceries", date: day(33) },
  { type: "expense", amount: 1500, category: "Other", note: "Stationery", date: day(38) },
]

const transactions = rawTransactions.map((t, i) => ({
  id: `t${i}`,
  user_id: USER_ID,
  type: t.type,
  amount: t.amount,
  category_id: catByName(t.category, t.type)?.id ?? null,
  category: catByName(t.category, t.type),
  date: t.date,
  note: t.note,
  source: "",
  created_at: `${t.date}T09:00:00Z`,
}))

const loans = [
  {
    id: "l1",
    user_id: USER_ID,
    direction: "borrow",
    counterparty: "Ram Bahadur",
    principal_amount: 25000,
    date: day(40),
    due_date: day(-10),
    status: "partially_repaid",
    note: "School fees for the kids",
    created_at: `${day(40)}T09:00:00Z`,
  },
  {
    id: "l2",
    user_id: USER_ID,
    direction: "lend",
    counterparty: "Sita",
    principal_amount: 8000,
    date: day(22),
    due_date: day(-4),
    status: "pending",
    note: "Medicine",
    created_at: `${day(22)}T09:00:00Z`,
  },
  {
    id: "l3",
    user_id: USER_ID,
    direction: "borrow",
    counterparty: "Hari",
    principal_amount: 5000,
    date: day(70),
    due_date: day(-30),
    status: "repaid",
    note: "",
    created_at: `${day(70)}T09:00:00Z`,
  },
]

const loanRepayments = [
  { id: "r1", loan_id: "l1", user_id: USER_ID, amount: 10000, date: day(12), note: "First part" },
  { id: "r2", loan_id: "l1", user_id: USER_ID, amount: 5000, date: day(2), note: "Second part" },
  { id: "r3", loan_id: "l3", user_id: USER_ID, amount: 5000, date: day(50), note: "" },
]

const savingsGoals = [
  {
    id: "g1",
    user_id: USER_ID,
    name: "Emergency fund",
    target_amount: 150000,
    target_date: `${new Date().getFullYear() + 1}-03-31`,
    status: "active",
    created_at: `${day(90)}T09:00:00Z`,
  },
  {
    id: "g2",
    user_id: USER_ID,
    name: "Himalayan trip",
    target_amount: 80000,
    target_date: null,
    status: "active",
    created_at: `${day(60)}T09:00:00Z`,
  },
]

const savingsContributions = [
  { id: "sc1", goal_id: "g1", user_id: USER_ID, amount: 25000, date: day(30), note: "From bonus" },
  { id: "sc2", goal_id: "g1", user_id: USER_ID, amount: 15000, date: day(8), note: "" },
  { id: "sc3", goal_id: "g2", user_id: USER_ID, amount: 12000, date: day(14), note: "Diwali gift" },
]

const TABLE_ROWS = {
  profiles: [
    {
      id: USER_ID,
      first_name: "Sita",
      last_name: "Shrestha",
      email: "sita@example.com",
      bio: "Keeping the family ledger.",
      currency: "रू",
      theme: "dark",
      created_at: `${day(200)}T09:00:00Z`,
    },
  ],
  categories,
  transactions,
  loans,
  loan_repayments: savingsContributions.length ? loanRepayments : [],
  savings_goals: savingsGoals,
  savings_contributions: savingsContributions,
  recurring_expenses: [],
}

const month = monthStart()

const RPC_DATA = {
  get_dashboard_summary: [
    {
      total_income: 97000,
      total_expense: 22650,
      balance: 74350,
      pending_borrowed: 10000,
      pending_lent: 8000,
      repaid_this_period: 15000,
    },
  ],
  get_budget_progress: [
    {
      id: "b1",
      category_id: null,
      category_name: "Overall",
      amount: 40000,
      spent_amount: 22650,
      remaining_amount: 17350,
      percent_used: 56.63,
    },
    {
      id: "b2",
      category_id: catId("Food", "expense"),
      category_name: "Food",
      amount: 10000,
      spent_amount: 6910,
      remaining_amount: 3090,
      percent_used: 69.1,
    },
    {
      id: "b3",
      category_id: catId("Shopping", "expense"),
      category_name: "Shopping",
      amount: 8000,
      spent_amount: 11400,
      remaining_amount: -3400,
      percent_used: 142.5,
    },
    {
      id: "b4",
      category_id: catId("Transport", "expense"),
      category_name: "Transport",
      amount: 6000,
      spent_amount: 3900,
      remaining_amount: 2100,
      percent_used: 65,
    },
  ],
  get_savings_progress: savingsGoals.map((goal) => {
    const rows = savingsContributions.filter((c) => c.goal_id === goal.id)
    const contributed = rows.reduce((sum, r) => sum + r.amount, 0)
    return {
      id: goal.id,
      name: goal.name,
      target_amount: goal.target_amount,
      target_date: goal.target_date,
      status: goal.status,
      contributed_amount: contributed,
      remaining_amount: Math.max(0, goal.target_amount - contributed),
      percent_complete: (contributed / goal.target_amount) * 100,
      contribution_count: rows.length,
      created_at: goal.created_at,
    }
  }),
  get_period_summary: [
    {
      total_income: 97000,
      total_expense: 22650,
      net_balance: 74350,
      transaction_count: 8,
      borrowed_total: 25000,
      lent_total: 8000,
      borrowed_outstanding: 10000,
      lent_outstanding: 8000,
      loan_repaid_total: 15000,
    },
  ],
  get_category_breakdown: [
    { category_id: catId("Food", "expense"), category_name: "Food", total: 6910, percent: 30.5 },
    { category_id: catId("Shopping", "expense"), category_name: "Shopping", total: 11400, percent: 50.3 },
    { category_id: catId("Transport", "expense"), category_name: "Transport", total: 3900, percent: 17.2 },
    { category_id: catId("Other", "expense"), category_name: "Other", total: 4900, percent: 21.6 },
    { category_id: catId("Health", "expense"), category_name: "Health", total: 950, percent: 4.2 },
  ],
  get_monthly_trend: [
    { month: "2026-06-01", income: 85000, expense: 31500, net: 53500 },
    { month: "2026-07-01", income: 92000, expense: 28400, net: 63600 },
    { month: "2026-08-01", income: 85000, expense: 41200, net: 43800 },
    { month: "2026-09-01", income: 104000, expense: 33800, net: 70200 },
    { month: "2026-10-01", income: 85000, expense: 26100, net: 58900 },
    { month: "2026-11-01", income: 97000, expense: 22650, net: 74350 },
  ],
  process_due_recurring_expenses: 0,
  delete_user_financial_data: null,
}

function builder(table) {
  let rows = [...(TABLE_ROWS[table] || [])]

  const api = {
    select: () => api,
    insert: (payload) => {
      rows = Array.isArray(payload) ? payload : [payload]
      return api
    },
    update: (payload) => {
      rows = rows.map((r) => ({ ...r, ...payload }))
      return api
    },
    upsert: (payload) => {
      rows = Array.isArray(payload) ? payload : [payload]
      return api
    },
    delete: () => {
      rows = []
      return api
    },
    eq: () => api,
    is: () => api,
    in: () => api,
    gte: () => api,
    lte: () => api,
    gt: () => api,
    lt: () => api,
    order: () => api,
    limit: () => api,
    range: () => api,
    filter: () => api,
    or: () => api,
    not: () => api,
    single: () => ({ data: rows[0] ?? null, error: null }),
    maybeSingle: () => ({ data: rows[0] ?? null, error: null }),
    then: (resolve) => resolve({ data: rows, error: null }),
  }

  return api
}

const mockUser = {
  id: USER_ID,
  email: "sita@example.com",
  user_metadata: { first_name: "Sita", last_name: "Shrestha" },
}

export const mockSupabase = {
  auth: {
    getSession: async () => ({
      data: { session: { user: mockUser, access_token: "mock" } },
      error: null,
    }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signUp: async () => ({ data: { session: null, user: mockUser }, error: null }),
    signInWithPassword: async () => ({
      data: { session: { user: mockUser }, user: mockUser },
      error: null,
    }),
    signOut: async () => ({ error: null }),
    updateUser: async () => ({ error: null }),
  },
  from: (table) => builder(table),
  rpc: async (name) => ({ data: RPC_DATA[name] ?? [], error: null }),
}

export { USER_ID, month }
