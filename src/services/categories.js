import { supabase } from '../lib/supabase'

export function mapCategory(row) {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    color: row.color,
    icon: row.icon,
    isDefault: row.is_default,
  }
}

export async function listCategories(userId) {
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .eq('user_id', userId)
    .order('kind', { ascending: true })
    .order('name', { ascending: true })

  if (error) throw error
  return (data || []).map(mapCategory)
}

export const DEFAULT_CATEGORIES = [
  // Expenses
  ['Food', 'expense'],
  ['Transport', 'expense'],
  ['Rent', 'expense'],
  ['Utilities', 'expense'],
  ['Shopping', 'expense'],
  ['Health', 'expense'],
  ['Education', 'expense'],
  ['Entertainment', 'expense'],
  ['Subscriptions', 'expense'],
  ['Household', 'expense'],
  ['Communication', 'expense'],
  ['Personal Care', 'expense'],
  ['Travel', 'expense'],
  ['Insurance', 'expense'],
  ['Gifts & Donations', 'expense'],
  ['Loan Repayment', 'expense'],
  ['Bank Charges', 'expense'],
  ['Taxes', 'expense'],
  ['Pets', 'expense'],
  ['Other', 'expense'],

  // Income
  ['Salary', 'income'],
  ['Freelance', 'income'],
  ['Business', 'income'],
  ['Investments', 'income'],
  ['Interest', 'income'],
  ['Rental Income', 'income'],
  ['Gift', 'income'],
  ['Scholarship', 'income'],
  ['Allowance', 'income'],
  ['Refund', 'income'],
  ['Selling', 'income'],
  ['Other', 'income'],
];

export async function ensureDefaultCategories(userId) {
  const existing = await listCategories(userId)
  if (existing.length > 0) return existing

  const { error } = await supabase.from('categories').upsert(
    DEFAULT_CATEGORIES.map(([name, kind]) => ({
      user_id: userId,
      name,
      kind,
      is_default: true,
    })),
    { onConflict: 'user_id,kind,name', ignoreDuplicates: true },
  )

  if (error) throw error
  return listCategories(userId)
}

export async function ensureCategory(userId, name, kind = 'expense') {
  const cleanName = (name || 'Other').trim() || 'Other'
  const cleanKind = kind === 'income' ? 'income' : 'expense'

  const { data: existing, error: findError } = await supabase
    .from('categories')
    .select('*')
    .eq('user_id', userId)
    .eq('kind', cleanKind)
    .eq('name', cleanName)
    .maybeSingle()

  if (findError) throw findError
  if (existing) return mapCategory(existing)

  const { data, error } = await supabase
    .from('categories')
    .insert({
      user_id: userId,
      name: cleanName,
      kind: cleanKind,
      is_default: false,
    })
    .select()
    .single()

  if (error) {
    // A concurrent insert may have won the race.
    if (error.code === '23505') {
      const { data: raced, error: racedError } = await supabase
        .from('categories')
        .select('*')
        .eq('user_id', userId)
        .eq('kind', cleanKind)
        .eq('name', cleanName)
        .single()
      if (racedError) throw racedError
      return mapCategory(raced)
    }
    throw error
  }

  return mapCategory(data)
}

export async function createCategory(userId, { name, kind, color, icon }) {
  const { data, error } = await supabase
    .from('categories')
    .insert({
      user_id: userId,
      name: name.trim(),
      kind,
      color: color || '#10b981',
      icon: icon || null,
    })
    .select()
    .single()

  if (error) throw error
  return mapCategory(data)
}

export async function deleteCategory(id) {
  const { error } = await supabase.from('categories').delete().eq('id', id)
  if (error) throw error
}
