import { supabase } from '../lib/supabase'
import { createTransaction } from './transactions'
import { createLoan } from './loans'
import { createRecurringRule, processDueRecurring } from './recurring'
import { updateProfile } from './profiles'
import { addFrequency } from '../utils/dates'

const LEGACY_TRANSACTIONS_KEY = 'transactions'
const LEGACY_USER_KEY = 'vault_finance_user_data'
const LEGACY_CURRENCY_KEY = 'app_currency'

function readJson(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function migrationFlagKey(userId) {
  return `merohisab_migrated_${userId}`
}

export function isLegacyMigrationDone(userId) {
  const status = localStorage.getItem(migrationFlagKey(userId))
  return status === 'done' || status === 'skipped'
}

export function markLegacyMigrationDone(userId) {
  localStorage.setItem(migrationFlagKey(userId), 'done')
}

export function markLegacyMigrationSkipped(userId) {
  localStorage.setItem(migrationFlagKey(userId), 'skipped')
}

export function getLegacySummary() {
  const legacyTransactions = readJson(LEGACY_TRANSACTIONS_KEY, [])
  const list = Array.isArray(legacyTransactions) ? legacyTransactions : []
  const profile = readJson(LEGACY_USER_KEY, null)
  const currency = localStorage.getItem(LEGACY_CURRENCY_KEY)

  const transactions = list.filter(
    (item) => item.type === 'income' || item.type === 'expense',
  ).length
  const loans = list.filter(
    (item) => item.type === 'lend' || item.type === 'borrow',
  ).length

  return {
    total: list.length,
    transactions,
    loans,
    recurring: list.filter((item) => item.isRecurring).length,
    hasProfile: Boolean(profile),
    hasData: list.length > 0 || Boolean(profile),
    profile,
    currency,
    rawTransactions: list,
  }
}

export function hasLegacyData(userId) {
  return !isLegacyMigrationDone(userId) && getLegacySummary().hasData
}

async function getExistingLegacyIds(userId) {
  const [txResult, loanResult, recurringResult] = await Promise.all([
    supabase
      .from('transactions')
      .select('legacy_id')
      .eq('user_id', userId)
      .not('legacy_id', 'is', null),
    supabase
      .from('loans')
      .select('legacy_id')
      .eq('user_id', userId)
      .not('legacy_id', 'is', null),
    supabase
      .from('recurring_expenses')
      .select('legacy_id')
      .eq('user_id', userId)
      .not('legacy_id', 'is', null),
  ])

  const collect = (result) => {
    if (result.error) throw result.error
    return new Set((result.data || []).map((row) => row.legacy_id))
  }

  return {
    transactions: collect(txResult),
    loans: collect(loanResult),
    recurring: collect(recurringResult),
  }
}

export async function migrateLegacyData(userId) {
  const summary = getLegacySummary()
  const existing = await getExistingLegacyIds(userId)
  const result = {
    transactions: 0,
    loans: 0,
    recurring: 0,
    skipped: 0,
  }

  if (summary.profile) {
    const profilePatch = {}
    if (summary.profile.firstName) {
      profilePatch.firstName = summary.profile.firstName
    }
    if (summary.profile.lastName) {
      profilePatch.lastName = summary.profile.lastName
    }
    if (summary.profile.bio) profilePatch.bio = summary.profile.bio
    if (summary.currency) profilePatch.currency = summary.currency

    if (Object.keys(profilePatch).length > 0) {
      try {
        await updateProfile(userId, profilePatch)
      } catch {
        // Profile metadata is optional; financial data import should continue.
      }
    }
  }

  for (const legacy of summary.rawTransactions) {
    const legacyId = `legacy-${legacy.id}`
    const isLoan = legacy.type === 'lend' || legacy.type === 'borrow'
    const isTransaction =
      legacy.type === 'income' || legacy.type === 'expense'

    if (!isLoan && !isTransaction) {
      result.skipped += 1
      continue
    }

    if (isLoan) {
      if (existing.loans.has(legacyId)) {
        result.skipped += 1
        continue
      }
      await createLoan(userId, {
        ...legacy,
        legacyId,
      })
      existing.loans.add(legacyId)
      result.loans += 1
      continue
    }

    if (existing.transactions.has(legacyId)) {
      result.skipped += 1
      continue
    }

    const created = await createTransaction(userId, {
      ...legacy,
      legacyId,
    })
    existing.transactions.add(legacyId)
    result.transactions += 1

    if (legacy.isRecurring) {
      const recurringLegacyId = `legacy-rec-${legacy.id}`
      if (!existing.recurring.has(recurringLegacyId)) {
        const frequency = legacy.frequency || 'daily'
        const startDate = legacy.date || new Date().toISOString().slice(0, 10)
        const baseDate = legacy.lastProcessed || startDate

        await createRecurringRule(userId, {
          amount: legacy.amount,
          categoryId: created.categoryId,
          note: legacy.note || '',
          frequency,
          startDate,
          nextRunDate: addFrequency(baseDate, frequency),
          legacyId: recurringLegacyId,
        })
        existing.recurring.add(recurringLegacyId)
        result.recurring += 1
      }
    }
  }

  if (result.recurring > 0) {
    await processDueRecurring()
  }

  localStorage.removeItem(LEGACY_TRANSACTIONS_KEY)
  localStorage.removeItem(LEGACY_USER_KEY)
  localStorage.removeItem(LEGACY_CURRENCY_KEY)
  markLegacyMigrationDone(userId)

  return result
}
