import { supabase } from '../lib/supabase'
import { addFrequency, toDateString } from '../utils/dates'

const VALID_FREQUENCIES = ['daily', 'weekly', 'monthly', 'yearly']

export function normalizeFrequency(frequency) {
  return VALID_FREQUENCIES.includes(frequency) ? frequency : 'monthly'
}

export async function listRecurring(userId) {
  const { data, error } = await supabase
    .from('recurring_expenses')
    .select('*')
    .eq('user_id', userId)
    .order('next_run_date', { ascending: true })

  if (error) throw error
  return data || []
}

export async function createRecurringRule(userId, input) {
  const frequency = normalizeFrequency(input.frequency)
  const startDate = input.startDate || input.date || toDateString()
  const nextRunDate =
    input.nextRunDate || addFrequency(startDate, frequency)

  const { data, error } = await supabase
    .from('recurring_expenses')
    .insert({
      user_id: userId,
      amount: Number(input.amount),
      category_id: input.categoryId || null,
      note: input.note || '',
      frequency,
      start_date: startDate,
      end_date: input.endDate || null,
      next_run_date: nextRunDate,
      is_active: input.isActive ?? true,
      legacy_id: input.legacyId || null,
    })
    .select()
    .single()

  if (error) throw error
  return data
}

export async function processDueRecurring() {
  const { data, error } = await supabase.rpc('process_due_recurring_expenses')
  if (error) throw error
  return data || 0
}

export async function deleteRecurring(id) {
  const { error } = await supabase
    .from('recurring_expenses')
    .delete()
    .eq('id', id)
  if (error) throw error
}
