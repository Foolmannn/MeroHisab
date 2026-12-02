import { supabase } from '../lib/supabase'

const LOAN_STATUS_TO_LEGACY = {
  pending: () => 'Pending',
  partially_repaid: () => 'Pending',
  repaid: (direction) => (direction === 'lend' ? 'Settled' : 'Paid'),
  cancelled: () => 'Cancelled',
}

export function mapLoan(row) {
  const legacyStatus =
    LOAN_STATUS_TO_LEGACY[row.status]?.(row.direction) || 'Pending'
  const isLend = row.direction === 'lend'

  return {
    id: row.id,
    kind: 'loan',
    type: row.direction,
    amount: Number(row.principal_amount),
    person: row.counterparty,
    date: row.date,
    dueDate: isLend ? null : row.due_date,
    returnDate: isLend ? row.due_date : null,
    note: row.note || '',
    status: legacyStatus,
    loanStatus: row.status,
    createdAt: row.created_at,
    userId: row.user_id,
  }
}

export function toLegacyLoanStatus(status) {
  if (status === 'Paid' || status === 'Settled' || status === 'repaid') {
    return 'repaid'
  }
  if (status === 'Cancelled' || status === 'cancelled') return 'cancelled'
  if (status === 'partially_repaid') return 'partially_repaid'
  return 'pending'
}

export async function listLoans(userId) {
  const { data, error } = await supabase
    .from('loans')
    .select('*')
    .eq('user_id', userId)
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) throw error
  return (data || []).map(mapLoan)
}

export async function createLoan(userId, input) {
  const { data, error } = await supabase
    .from('loans')
    .insert({
      user_id: userId,
      direction: input.type,
      counterparty: input.person || 'Unknown',
      principal_amount: Number(input.amount),
      date: input.date,
      due_date: input.dueDate || input.returnDate || null,
      status: toLegacyLoanStatus(input.status),
      note: input.note || '',
      legacy_id: input.legacyId || null,
    })
    .select()
    .single()

  if (error) throw error
  return mapLoan(data)
}

export async function updateLoanStatus(id, legacyStatus) {
  const { data, error } = await supabase
    .from('loans')
    .update({ status: toLegacyLoanStatus(legacyStatus) })
    .eq('id', id)
    .select()
    .single()

  if (error) throw error
  return mapLoan(data)
}

export async function updateLoan(id, patch) {
  const dbPatch = {}
  if (patch.amount !== undefined) dbPatch.principal_amount = Number(patch.amount)
  if (patch.date !== undefined) dbPatch.date = patch.date
  if (patch.person !== undefined) dbPatch.counterparty = patch.person
  if (patch.note !== undefined) dbPatch.note = patch.note
  if (patch.dueDate !== undefined || patch.returnDate !== undefined) {
    dbPatch.due_date = patch.dueDate || patch.returnDate || null
  }
  if (patch.status !== undefined) {
    dbPatch.status = toLegacyLoanStatus(patch.status)
  }

  const { data, error } = await supabase
    .from('loans')
    .update(dbPatch)
    .eq('id', id)
    .select()
    .single()

  if (error) throw error
  return mapLoan(data)
}

export async function deleteLoan(id) {
  const { error } = await supabase.from('loans').delete().eq('id', id)
  if (error) throw error
}

export async function listLoanRepayments(loanId) {
  const { data, error } = await supabase
    .from('loan_repayments')
    .select('*')
    .eq('loan_id', loanId)
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) throw error
  return data || []
}

export async function createLoanRepayment(userId, { loanId, amount, date, note }) {
  const { data, error } = await supabase
    .from('loan_repayments')
    .insert({
      loan_id: loanId,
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

export async function updateLoanRepayment(id, { amount, date, note }) {
  const patch = {}
  if (amount !== undefined) patch.amount = Number(amount)
  if (date !== undefined) patch.date = date
  if (note !== undefined) patch.note = note

  const { data, error } = await supabase
    .from('loan_repayments')
    .update(patch)
    .eq('id', id)
    .select()
    .single()

  if (error) throw error
  return data
}

export async function deleteLoanRepayment(id) {
  const { error } = await supabase.from('loan_repayments').delete().eq('id', id)
  if (error) throw error
}

/**
 * Recompute a loan's status from its repayment ledger.
 * `repaid` when fully settled, `partially_repaid` when some money came back,
 * otherwise back to `pending` (unless the loan was cancelled).
 */
export async function syncLoanStatus(loanId) {
  const { data: loan, error: loanError } = await supabase
    .from('loans')
    .select('id, principal_amount, status')
    .eq('id', loanId)
    .single()

  if (loanError) throw loanError

  const { data: repayments, error: repaymentError } = await supabase
    .from('loan_repayments')
    .select('amount')
    .eq('loan_id', loanId)

  if (repaymentError) throw repaymentError

  const paid = (repayments || []).reduce(
    (sum, row) => sum + Number(row.amount),
    0,
  )
  const principal = Number(loan.principal_amount)

  let status
  if (loan.status === 'cancelled') {
    status = 'cancelled'
  } else if (paid <= 0) {
    status = 'pending'
  } else if (paid + 0.005 >= principal) {
    status = 'repaid'
  } else {
    status = 'partially_repaid'
  }

  if (status === loan.status) return mapLoan(loan)

  const { data, error } = await supabase
    .from('loans')
    .update({ status })
    .eq('id', loanId)
    .select()
    .single()

  if (error) throw error
  return mapLoan(data)
}
