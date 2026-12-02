import { supabase } from '../lib/supabase'

/** Normalize any date to the first day of its month, as `YYYY-MM-DD`. */
export function toMonthStart(date) {
  if (!date) {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
  }
  const parsed = new Date(`${date}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return toMonthStart(null)
  return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-01`
}

/** Shift a `YYYY-MM-DD` month string by a number of months. */
export function shiftMonth(month, delta) {
  const [year, monthNumber] = month.split('-').map(Number)
  const date = new Date(year, monthNumber - 1 + delta, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-01`
}

/** Human-friendly label for a `YYYY-MM-DD` month string. */
export function monthLabel(month) {
  const [year, monthNumber] = month.split('-').map(Number)
  return new Date(year, monthNumber - 1, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  })
}

export function mapBudget(row) {
  return {
    id: row.id,
    month: row.month,
    categoryId: row.category_id,
    categoryName: row.category_name || 'Overall',
    amount: Number(row.budget_amount),
    spent: Number(row.spent_amount || 0),
    remaining: Number(row.remaining_amount || 0),
    percentUsed: Number(row.percent_used || 0),
  }
}

export async function listBudgets(userId, month) {
  const targetMonth = toMonthStart(month)

  const { data, error } = await supabase
    .from('budgets')
    .select('*')
    .eq('user_id', userId)
    .eq('month', targetMonth)
    .order('amount', { ascending: false })

  if (error) throw error
  return data || []
}

/** Budgets for a month joined with their live spend progress. */
export async function getBudgetProgress(month) {
  const { data, error } = await supabase.rpc('get_budget_progress', {
    p_month: toMonthStart(month),
  })

  if (error) throw error
  return (data || []).map(mapBudget)
}

export async function upsertBudget(userId, { month, categoryId, amount }) {
  const targetMonth = toMonthStart(month)

  // The unique indexes for budgets are partial (`where category_id is not null`
  // / `where category_id is null`), so Postgres cannot infer them from a plain
  // `on conflict (cols)` clause. Look the row up first, then update or insert.
  const query = supabase
    .from('budgets')
    .select('*')
    .eq('user_id', userId)
    .eq('month', targetMonth)

  const { data: existing, error: findError } = categoryId
    ? await query.eq('category_id', categoryId).maybeSingle()
    : await query.is('category_id', null).maybeSingle()

  if (findError) throw findError

  if (existing) {
    const { data, error } = await supabase
      .from('budgets')
      .update({ amount: Number(amount) })
      .eq('id', existing.id)
      .select()
      .single()

    if (error) throw error
    return data
  }

  const { data, error } = await supabase
    .from('budgets')
    .insert({
      user_id: userId,
      month: targetMonth,
      category_id: categoryId || null,
      amount: Number(amount),
    })
    .select()
    .single()

  if (error) throw error
  return data
}

export async function deleteBudget(id) {
  const { error } = await supabase.from('budgets').delete().eq('id', id)
  if (error) throw error
}
