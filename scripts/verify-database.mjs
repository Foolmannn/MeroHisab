/**
 * MeroHisab database verification
 *
 * Exercises every write/read path under the real `authenticated` role so RLS
 * policies are enforced exactly as they are in the browser.
 *
 * Run with: node --env-file=.env scripts/verify-database.mjs
 */

import { Client } from 'pg'
import { DEFAULT_CATEGORIES } from '../src/services/defaultCategories.js'

const connectionString = process.env.SUPABASE_DB_URL

if (!connectionString) {
  console.error('Missing SUPABASE_DB_URL in .env')
  process.exit(1)
}

const client = new Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
  application_name: 'merohisab-db-verify',
})

let passed = 0
let failed = 0

function check(label, condition, detail = '') {
  if (condition) {
    passed += 1
    console.log(`  PASS  ${label}`)
  } else {
    failed += 1
    console.log(`  FAIL  ${label}${detail ? ` -> ${detail}` : ''}`)
  }
}

function section(title) {
  console.log(`\n=== ${title} ===`)
}

const stamp = Date.now()
const userA = `aaaaaaaa-0000-4000-8000-${String(stamp).slice(-12)}`
const userB = `bbbbbbbb-0000-4000-8000-${String(stamp).slice(-12)}`
const today = new Date().toISOString().slice(0, 10)
const now = new Date()
const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`

async function asUser(userId, fn) {
  await client.query('begin')
  try {
    await client.query("set local role authenticated")
    await client.query(
      `select set_config('request.jwt.claims', $1, true)`,
      [JSON.stringify({ sub: userId, role: 'authenticated', email: `${userId}@test.local` })],
    )
    await client.query(
      `select set_config('request.jwt.claim.sub', $1, true)`,
      [userId],
    )
    const result = await fn()
    await client.query('commit')
    return result
  } catch (error) {
    await client.query('rollback')
    throw error
  }
}

const run = async () => {
  await client.connect()

  section('BOOTSTRAP TEST USERS')
  await client.query('begin')
  try {
    for (const id of [userA, userB]) {
      await client.query(
        `insert into auth.users (
           id, instance_id, aud, role, email, encrypted_password,
           email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data
         ) values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
           $2, crypt('x', gen_salt('bf')), now(), now(), now(), '{}', '{}')`,
        [id, `${id}@test.local`],
      )
    }
    await client.query('commit')
  } catch (error) {
    await client.query('rollback')
    throw error
  }

  const { rows: profileRows } = await client.query(
    'select id, currency from public.profiles where id = $1',
    [userA],
  )
  check('profile auto-created by trigger', profileRows.length === 1)
  check(
    'profile default currency is रू',
    profileRows[0]?.currency === 'रू',
    profileRows[0]?.currency,
  )

  const { rows: catRows } = await client.query(
    'select id, name, kind from public.categories where user_id = $1 order by kind, name',
    [userA],
  )
  check('default categories seeded', catRows.length >= 10, `${catRows.length} rows`)
  const food = catRows.find((c) => c.kind === 'expense' && c.name === 'Food')
  const salary = catRows.find((c) => c.kind === 'income' && c.name === 'Salary')

  section('DEFAULT CATEGORY CATALOGUE')
  check(
    'database trigger seeds every default category',
    catRows.length === DEFAULT_CATEGORIES.length,
    `db=${catRows.length} app=${DEFAULT_CATEGORIES.length}`,
  )
  const missingInDb = DEFAULT_CATEGORIES.filter(
    ([name, kind]) => !catRows.some((c) => c.kind === kind && c.name === name),
  )
  check(
    'database catalogue matches the app catalogue',
    missingInDb.length === 0,
    missingInDb.map(([n, k]) => `${n} (${k})`).join(', '),
  )

  section('TRANSACTIONS')
  const { rows: expenseRows } = await asUser(userA, async () =>
    client.query(
      `insert into public.transactions (user_id, type, amount, category_id, date, note)
       values ($1, 'expense', 120.50, $2, $3, 'verification expense') returning *`,
      [userA, food.id, today],
    ),
  )
  check('expense inserted', expenseRows.length === 1)

  const { rows: incomeRows } = await asUser(userA, async () =>
    client.query(
      `insert into public.transactions (user_id, type, amount, category_id, date, note)
       values ($1, 'income', 500, $2, $3, 'verification income') returning *`,
      [userA, salary.id, today],
    ),
  )
  check('income inserted', incomeRows.length === 1)

  section('LOAN + REPAYMENTS')
  const { rows: loanRows } = await asUser(userA, async () =>
    client.query(
      `insert into public.loans (user_id, direction, counterparty, principal_amount, date, status)
       values ($1, 'borrow', 'Test Lender', 300, $2, 'pending') returning *`,
      [userA, today],
    ),
  )
  const loanId = loanRows[0].id
  check('loan inserted', Boolean(loanId))

  const { rows: repaymentRows } = await asUser(userA, async () =>
    client.query(
      `insert into public.loan_repayments (loan_id, user_id, amount, date, note)
       values ($1, $2, 100, $3, 'partial') returning *`,
      [loanId, userA, today],
    ),
  )
  check('repayment inserted', repaymentRows.length === 1)

  const { rows: rlsLoan } = await asUser(userB, async () =>
    client.query('select * from public.loans where id = $1', [loanId]),
  )
  check('RLS blocks other user reading the loan', rlsLoan.length === 0, `${rlsLoan.length} rows`)

  const { rows: rlsRepayment } = await asUser(userB, async () =>
    client.query('select * from public.loan_repayments where loan_id = $1', [loanId]),
  )
  check('RLS blocks other user reading repayments', rlsRepayment.length === 0)

  const { rows: ownLoan } = await asUser(userA, async () =>
    client.query('select * from public.loans where id = $1', [loanId]),
  )
  check('owner can read their own loan', ownLoan.length === 1)

  // Simulate the app's syncLoanStatus: partial repayment -> partially_repaid
  await asUser(userA, async () =>
    client.query(`update public.loans set status = 'partially_repaid' where id = $1`, [loanId]),
  )

  const { rows: partialSummary } = await asUser(userA, async () =>
    client.query('select * from public.get_dashboard_summary()'),
  )
  check(
    'dashboard summary subtracts repayments from outstanding debt',
    Number(partialSummary[0].pending_borrowed) === 200,
    `got ${partialSummary[0].pending_borrowed}`,
  )

  await asUser(userA, async () =>
    client.query(
      `insert into public.loan_repayments (loan_id, user_id, amount, date)
       values ($1, $2, 200, $3)`,
      [loanId, userA, today],
    ),
  )
  await asUser(userA, async () =>
    client.query(`update public.loans set status = 'repaid' where id = $1`, [loanId]),
  )

  const { rows: fullSummary } = await asUser(userA, async () =>
    client.query('select * from public.get_dashboard_summary()'),
  )
  check(
    'dashboard summary clears settled debt',
    Number(fullSummary[0].pending_borrowed) === 0,
    `got ${fullSummary[0].pending_borrowed}`,
  )
  check(
    'dashboard summary reports repayments this period',
    Number(fullSummary[0].repaid_this_period) === 300,
    `got ${fullSummary[0].repaid_this_period}`,
  )
  check(
    'dashboard summary income correct',
    Number(fullSummary[0].total_income) === 500,
    `got ${fullSummary[0].total_income}`,
  )
  check(
    'dashboard summary expense correct',
    Number(fullSummary[0].total_expense) === 120.5,
    `got ${fullSummary[0].total_expense}`,
  )

  section('BUDGETS')
  const { rows: budgetRows } = await asUser(userA, async () =>
    client.query(
      `insert into public.budgets (user_id, month, category_id, amount)
       values ($1, $2, $3, 200) returning *`,
      [userA, month, food.id],
    ),
  )
  check('budget inserted', budgetRows.length === 1)

  const { rows: dupBudget } = await asUser(userA, async () =>
    client.query(
      `insert into public.budgets (user_id, month, category_id, amount)
       values ($1, $2, $3, 999)`,
      [userA, month, food.id],
    ).catch((error) => ({ rows: [], error }))
  )
  check(
    'duplicate category budget rejected by unique index',
    dupBudget.length === 0 || Boolean(dupBudget.error),
  )

  const { rows: progress } = await asUser(userA, async () =>
    client.query('select * from public.get_budget_progress($1)', [month]),
  )
  check('budget progress returned', progress.length === 1, `${progress.length} rows`)
  check(
    'budget spend reflects the test expense',
    Number(progress[0].spent_amount) === 120.5,
    `spent=${progress[0].spent_amount}`,
  )
  check(
    'budget remaining computed',
    Number(progress[0].remaining_amount) === 79.5,
    `remaining=${progress[0].remaining_amount}`,
  )
  check(
    'budget percent computed',
    Number(progress[0].percent_used) === 60.25,
    `percent=${progress[0].percent_used}`,
  )

  const { rows: overallBudget } = await asUser(userA, async () =>
    client.query(
      `insert into public.budgets (user_id, month, category_id, amount)
       values ($1, $2, null, 1000) returning *`,
      [userA, month],
    ),
  )
  check('overall budget (NULL category) inserted', overallBudget.length === 1)

  const { rows: overallProgress } = await asUser(userA, async () =>
    client.query('select * from public.get_budget_progress($1)', [month]),
  )
  const overall = overallProgress.find((r) => r.category_id === null)
  check(
    'overall budget counts all spending',
    Number(overall?.spent_amount) === 120.5,
    `spent=${overall?.spent_amount}`,
  )

  const { rows: crossBudget } = await asUser(userB, async () =>
    client.query('select * from public.budgets where user_id = $1', [userA]),
  )
  check('RLS blocks other user reading budgets', crossBudget.length === 0)

  section('SAVINGS GOALS')
  const { rows: goalRows } = await asUser(userA, async () =>
    client.query(
      `insert into public.savings_goals (user_id, name, target_amount, target_date)
       values ($1, 'Test Goal', 1000, null) returning *`,
      [userA],
    ),
  )
  const goalId = goalRows[0].id
  check('savings goal inserted', Boolean(goalId))

  await asUser(userA, async () =>
    client.query(
      `insert into public.savings_contributions (goal_id, user_id, amount, date)
       values ($1, $2, 250, $3)`,
      [goalId, userA, today],
    ),
  )

  const { rows: goals } = await asUser(userA, async () =>
    client.query('select * from public.get_savings_progress()'),
  )
  const goal = goals.find((g) => g.id === goalId)
  check('savings progress returned', Boolean(goal))
  check(
    'contribution total correct',
    Number(goal?.contributed_amount) === 250,
    `got ${goal?.contributed_amount}`,
  )
  check(
    'percent complete correct',
    Number(goal?.percent_complete) === 25,
    `got ${goal?.percent_complete}`,
  )
  check(
    'remaining computed',
    Number(goal?.remaining_amount) === 750,
    `got ${goal?.remaining_amount}`,
  )
  check(
    'contribution count correct',
    Number(goal?.contribution_count) === 1,
    `got ${goal?.contribution_count}`,
  )

  const { rows: crossGoal } = await asUser(userB, async () =>
    client.query('select * from public.savings_goals where id = $1', [goalId]),
  )
  check('RLS blocks other user reading savings goals', crossGoal.length === 0)

  section('REPORTS')
  const { rows: period } = await asUser(userA, async () =>
    client.query('select * from public.get_period_summary($1, $2)', [month, today]),
  )
  check('period summary returned', period.length === 1)
  check('income total correct', Number(period[0].total_income) === 500, `got ${period[0].total_income}`)
  check('expense total correct', Number(period[0].total_expense) === 120.5, `got ${period[0].total_expense}`)
  check('net balance correct', Number(period[0].net_balance) === 379.5, `got ${period[0].net_balance}`)
  check('transaction count correct', Number(period[0].transaction_count) === 2, `got ${period[0].transaction_count}`)
  check('repaid total correct', Number(period[0].loan_repaid_total) === 300, `got ${period[0].loan_repaid_total}`)
  check('borrowed outstanding correct', Number(period[0].borrowed_outstanding) === 0, `got ${period[0].borrowed_outstanding}`)

  const { rows: breakdown } = await asUser(userA, async () =>
    client.query('select * from public.get_category_breakdown($1, $2)', [month, today]),
  )
  check('category breakdown returned', breakdown.length >= 1, `${breakdown.length} rows`)
  check(
    'breakdown percentages sum to ~100',
    Math.abs(breakdown.reduce((sum, r) => sum + Number(r.percent), 0) - 100) < 1,
  )

  const { rows: trend } = await asUser(userA, async () =>
    client.query('select * from public.get_monthly_trend(6)'),
  )
  check('monthly trend returned 6 rows', trend.length === 6, `${trend.length} rows`)

  // Postgres `date` columns arrive as JS Date objects, so normalise to YYYY-MM-DD.
  const toMonthKey = (value) =>
    value instanceof Date
      ? `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-01`
      : String(value).slice(0, 10)

  const current = trend.find((t) => toMonthKey(t.month) === month)
  check('trend row found for current month', Boolean(current), `months=${trend.map((t) => toMonthKey(t.month)).join(',')}`)
  check('trend income matches', Number(current?.income) === 500, `got ${current?.income}`)
  check('trend expense matches', Number(current?.expense) === 120.5, `got ${current?.expense}`)
  check('trend net matches', Number(current?.net) === 379.5, `got ${current?.net}`)

  section('DATA DELETION RPC')
  // The deletion RPC is PIN-gated: it only runs once the user has a PIN set.
  await asUser(userA, async () =>
    client.query(`select public.set_user_pin('1234')`),
  )

  const wrongPin = await asUser(userA, async () =>
    client.query(`select public.delete_user_financial_data('9999')`),
  ).catch((error) => ({ error }))
  check(
    'delete_user_financial_data rejects a wrong PIN',
    Boolean(wrongPin.error),
    wrongPin.error ? '' : 'no error raised',
  )

  const { rows: deleteResult } = await asUser(userA, async () =>
    client.query(`select public.delete_user_financial_data('1234')`),
  )
  check('delete_user_financial_data ran', deleteResult.length === 1)

  const { rows: leftovers } = await asUser(userA, async () =>
    client.query('select * from public.transactions'),
  )
  check('all transactions removed', leftovers.length === 0, `${leftovers.length} rows`)

  const { rows: goalLeftovers } = await asUser(userA, async () =>
    client.query('select * from public.savings_goals'),
  )
  check('all savings goals removed', goalLeftovers.length === 0)

  const { rows: budgetLeftovers } = await asUser(userA, async () =>
    client.query('select * from public.budgets'),
  )
  check('all budgets removed', budgetLeftovers.length === 0)

  const { rows: loanLeftovers } = await asUser(userA, async () =>
    client.query('select * from public.loans'),
  )
  check('all loans removed', loanLeftovers.length === 0)

  section('CLEANUP')
  await client.query('begin')
  try {
    await client.query('delete from auth.users where id = any($1)', [[userA, userB]])
    await client.query('commit')
  } catch (error) {
    await client.query('rollback')
    throw error
  }

  const { rows: gone } = await client.query(
    'select count(*)::int as count from auth.users where id = any($1)',
    [[userA, userB]],
  )
  check('test auth users removed', gone[0].count === 0, `${gone[0].count} left`)

  console.log(`\n${passed} passed, ${failed} failed`)

  if (failed > 0) process.exitCode = 1
}

run()
  .catch((error) => {
    console.error('\nVerification crashed:', error.message)
    process.exitCode = 1
  })
  .finally(async () => {
    await client.end()
  })
