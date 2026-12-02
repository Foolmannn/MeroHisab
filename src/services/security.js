import { supabase } from '../lib/supabase'

export async function setPin(pin) {
  const { error } = await supabase.rpc('set_user_pin', { p_pin: pin })
  if (error) throw error
}

export async function verifyPin(pin) {
  const { data, error } = await supabase.rpc('verify_user_pin', { p_pin: pin })
  if (error) throw error
  return Boolean(data)
}

export async function clearPin() {
  const { error } = await supabase.rpc('clear_user_pin')
  if (error) throw error
}

export async function hasPin() {
  const { data, error } = await supabase.rpc('has_user_pin')
  if (error) throw error
  return Boolean(data)
}