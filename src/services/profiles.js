import { supabase } from '../lib/supabase'

export function mapProfile(row) {
  return {
    id: row.id,
    firstName: row.first_name || '',
    lastName: row.last_name || '',
    email: row.email || '',
    bio: row.bio || '',
    currency: row.currency || 'रू',
    theme: row.theme || 'dark',
    createdAt: row.created_at,
  }
}

export async function getProfile(userId) {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle()

  if (error) throw error
  return data ? mapProfile(data) : null
}

export async function ensureProfile(user) {
  const existing = await getProfile(user.id)
  if (existing) return existing

  const { data, error } = await supabase
    .from('profiles')
    .insert({
      id: user.id,
      first_name: user.user_metadata?.first_name || '',
      last_name: user.user_metadata?.last_name || '',
      email: user.email || '',
    })
    .select()
    .single()

  if (error) {
    const raced = await getProfile(user.id)
    if (raced) return raced
    throw error
  }

  return mapProfile(data)
}

export async function updateProfile(userId, patch) {
  const dbPatch = {}

  if (patch.firstName !== undefined) dbPatch.first_name = patch.firstName
  if (patch.lastName !== undefined) dbPatch.last_name = patch.lastName
  if (patch.bio !== undefined) dbPatch.bio = patch.bio
  if (patch.currency !== undefined) dbPatch.currency = patch.currency
  if (patch.theme !== undefined) dbPatch.theme = patch.theme

  const { data, error } = await supabase
    .from('profiles')
    .update(dbPatch)
    .eq('id', userId)
    .select()
    .single()

  if (error) throw error
  return mapProfile(data)
}

export async function deleteAllFinancialData(pin) {
  const { error } = await supabase.rpc('delete_user_financial_data', {
    p_pin: pin,
  })
  if (error) throw error
}
