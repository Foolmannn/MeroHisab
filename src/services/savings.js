import { supabase } from '../lib/supabase'

export function mapGoal(row) {
  return {
    id: row.id,
    name: row.name,
    targetAmount: Number(row.target_amount),
    targetDate: row.target_date,
    status: row.status,
    contributed: Number(row.contributed_amount || 0),
    remaining: Number(row.remaining_amount || 0),
    percentComplete: Number(row.percent_complete || 0),
    contributionCount: Number(row.contribution_count || 0),
    createdAt: row.created_at,
  }
}

export async function listSavingsGoals() {
  const { data, error } = await supabase.rpc('get_savings_progress')
  if (error) throw error
  return (data || []).map(mapGoal)
}

export async function createSavingsGoal(userId, { name, targetAmount, targetDate }) {
  const { data, error } = await supabase
    .from('savings_goals')
    .insert({
      user_id: userId,
      name: name.trim(),
      target_amount: Number(targetAmount),
      target_date: targetDate || null,
    })
    .select()
    .single()

  if (error) throw error
  return mapGoal(data)
}

export async function updateSavingsGoal(id, { name, targetAmount, targetDate, status }) {
  const patch = {}
  if (name !== undefined) patch.name = name.trim()
  if (targetAmount !== undefined) patch.target_amount = Number(targetAmount)
  if (targetDate !== undefined) patch.target_date = targetDate || null
  if (status !== undefined) patch.status = status

  const { data, error } = await supabase
    .from('savings_goals')
    .update(patch)
    .eq('id', id)
    .select()
    .single()

  if (error) throw error
  return mapGoal(data)
}

export async function deleteSavingsGoal(id) {
  const { error } = await supabase.from('savings_goals').delete().eq('id', id)
  if (error) throw error
}

export async function listContributions(goalId) {
  const { data, error } = await supabase
    .from('savings_contributions')
    .select('*')
    .eq('goal_id', goalId)
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) throw error
  return data || []
}

export async function createContribution(userId, { goalId, amount, date, note }) {
  const { data, error } = await supabase
    .from('savings_contributions')
    .insert({
      goal_id: goalId,
      user_id: userId,
      amount: Number(amount),
      date,
      note: note || '',
    })
    .select()
    .single()

  if (error) throw error
  return data
}

export async function updateContribution(id, { amount, date, note }) {
  const patch = {}
  if (amount !== undefined) patch.amount = Number(amount)
  if (date !== undefined) patch.date = date
  if (note !== undefined) patch.note = note

  const { data, error } = await supabase
    .from('savings_contributions')
    .update(patch)
    .eq('id', id)
    .select()
    .single()

  if (error) throw error
  return data
}

export async function deleteContribution(id) {
  const { error } = await supabase.from('savings_contributions').delete().eq('id', id)
  if (error) throw error
}

/**
 * Mark a goal as completed once its target is met (or reopen it when the
 * target is raised above the amount already saved).
 */
export async function syncGoalStatus(goalId) {
  const { data: goal, error: goalError } = await supabase
    .from('savings_goals')
    .select('id, target_amount, status')
    .eq('id', goalId)
    .single()

  if (goalError) throw goalError

  const { data: contributions, error: contributionError } = await supabase
    .from('savings_contributions')
    .select('amount')
    .eq('goal_id', goalId)

  if (contributionError) throw contributionError

  const saved = (contributions || []).reduce(
    (sum, row) => sum + Number(row.amount),
    0,
  )
  const target = Number(goal.target_amount)

  let status
  if (goal.status === 'cancelled') {
    status = 'cancelled'
  } else if (saved + 0.005 >= target) {
    status = 'completed'
  } else {
    status = 'active'
  }

  if (status === goal.status) return

  const { error } = await supabase
    .from('savings_goals')
    .update({ status })
    .eq('id', goalId)

  if (error) throw error
}
