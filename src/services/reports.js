import { supabase } from '../lib/supabase'

/** Resolve a range key into inclusive start/end dates. */
export function rangeToDates(range, reference = new Date()) {
  const year = reference.getFullYear()
  const month = reference.getMonth()
  const yearStart = `${year}-01-01`
  const yearEnd = `${year}-12-31`

  if (range === 'quarterly') {
    const quarter = Math.floor(month / 3)
    const start = new Date(year, quarter * 3, 1)
    const end = new Date(year, quarter * 3 + 3, 0)
    return { start: toDate(start), end: toDate(end) }
  }

  if (range === 'yearly') {
    return { start: yearStart, end: yearEnd }
  }

  if (range === 'all') {
    return { start: '1970-01-01', end: toDate(reference) }
  }

  // monthly
  const start = new Date(year, month, 1)
  const end = new Date(year, month + 1, 0)
  return { start: toDate(start), end: toDate(end) }
}

function toDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export async function getPeriodSummary(start, end) {
  const { data, error } = await supabase.rpc('get_period_summary', {
    p_start: start,
    p_end: end,
  })

  if (error) throw error
  const row = (data || [])[0] || {}

  return {
    totalIncome: Number(row.total_income || 0),
    totalExpense: Number(row.total_expense || 0),
    netBalance: Number(row.net_balance || 0),
    transactionCount: Number(row.transaction_count || 0),
    borrowedTotal: Number(row.borrowed_total || 0),
    lentTotal: Number(row.lent_total || 0),
    borrowedOutstanding: Number(row.borrowed_outstanding || 0),
    lentOutstanding: Number(row.lent_outstanding || 0),
    loanRepaidTotal: Number(row.loan_repaid_total || 0),
  }
}

export async function getCategoryBreakdown(start, end) {
  const { data, error } = await supabase.rpc('get_category_breakdown', {
    p_start: start,
    p_end: end,
  })

  if (error) throw error

  return (data || []).map((row) => ({
    categoryId: row.category_id,
    categoryName: row.category_name,
    total: Number(row.total || 0),
    percent: Number(row.percent || 0),
  }))
}

export async function getMonthlyTrend(months = 6) {
  const { data, error } = await supabase.rpc('get_monthly_trend', {
    p_months: months,
  })

  if (error) throw error

  return (data || []).map((row) => ({
    month: row.month,
    income: Number(row.income || 0),
    expense: Number(row.expense || 0),
    net: Number(row.net || 0),
  }))
}

/** Raw transaction rows for the current user, used for the CSV export. */
export async function listReportTransactions(start, end) {
  const { data, error } = await supabase
    .from('transactions')
    .select('*, category:categories(id,name,kind)')
    .gte('date', start)
    .lte('date', end)
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) throw error
  return data || []
}
