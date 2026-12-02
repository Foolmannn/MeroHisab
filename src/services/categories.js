import { supabase } from '../lib/supabase'
import { DEFAULT_CATEGORIES } from './defaultCategories'

export { DEFAULT_CATEGORIES }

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

/**
 * Make sure the account has every default category.
 *
 * New accounts are seeded by the database trigger, but the catalogue can grow
 * after an account already exists. Only the missing defaults are inserted, so
 * custom categories are never touched and no write happens once the account
 * is up to date.
 */
export async function ensureDefaultCategories(userId) {
  const existing = await listCategories(userId)
  const present = new Set(existing.map((category) => `${category.kind}:${category.name}`))

  const missing = DEFAULT_CATEGORIES.filter(
    ([name, kind]) => !present.has(`${kind}:${name}`),
  )

  if (missing.length === 0) return existing

  const { error } = await supabase.from('categories').upsert(
    missing.map(([name, kind]) => ({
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
