import { supabase } from '../lib/supabase'

export function mapDashboardSummary(row) {
  return {
    totalIncome: Number(row.total_income || 0),
    totalExpense: Number(row.total_expense || 0),
    balance: Number(row.balance || 0),
    pendingBorrowed: Number(row.pending_borrowed || 0),
    pendingLent: Number(row.pending_lent || 0),
    repaidThisPeriod: Number(row.repaid_this_period || 0),
  }
}

export async function getDashboardSummary() {
  const { data, error } = await supabase.rpc('get_dashboard_summary')
  if (error) throw error
  return mapDashboardSummary((data || [])[0] || {})
}
