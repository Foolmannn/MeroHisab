import { supabase } from '../lib/supabase'
import { ensureCategory } from './categories'

export function mapTransaction(row) {
  return {
    id: row.id,
    kind: 'transaction',
    type: row.type,
    amount: Number(row.amount),
    category: row.category?.name || row.category_name || 'Other',
    categoryId: row.category_id,
    date: row.date,
    note: row.note || '',
    person: row.source || null,
    recurringId: row.recurring_id,
    createdAt: row.created_at,
  }
}

const transactionSelect = '*, category:categories(id,name,kind)'

export async function listTransactions(userId) {
  const { data, error } = await supabase
    .from('transactions')
    .select(transactionSelect)
    .eq('user_id', userId)
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) throw error
  return (data || []).map(mapTransaction)
}

export async function createTransaction(userId, input) {
  const category = await ensureCategory(
    userId,
    input.category || 'Other',
    input.type,
  )

  const { data, error } = await supabase
    .from('transactions')
    .insert({
      user_id: userId,
      type: input.type,
      amount: Number(input.amount),
      category_id: input.categoryId || category.id,
      date: input.date,
      note: input.note || '',
      source: input.person || input.source || '',
      legacy_id: input.legacyId || null,
    })
    .select(transactionSelect)
    .single()

  if (error) throw error
  return mapTransaction(data)
}

export async function updateTransaction(id, patch) {
  const dbPatch = {}

  if (patch.amount !== undefined) dbPatch.amount = Number(patch.amount)
  if (patch.date !== undefined) dbPatch.date = patch.date
  if (patch.note !== undefined) dbPatch.note = patch.note
  if (patch.person !== undefined) dbPatch.source = patch.person || ''
  if (patch.categoryId !== undefined) dbPatch.category_id = patch.categoryId

  const { data, error } = await supabase
    .from('transactions')
    .update(dbPatch)
    .eq('id', id)
    .select(transactionSelect)
    .single()

  if (error) throw error
  return mapTransaction(data)
}

export async function deleteTransaction(id) {
  const { error } = await supabase.from('transactions').delete().eq('id', id)
  if (error) throw error
}
