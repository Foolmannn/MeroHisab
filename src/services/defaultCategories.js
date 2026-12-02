/**
 * The default category catalogue.
 *
 * This list is the single source of truth for the categories every account
 * starts with. It is mirrored by the `seed_default_categories` database
 * function in `supabase/migrations/0006_default_categories.sql`; the two must
 * stay in sync. `npm run db:verify` asserts that they match.
 */
export const DEFAULT_CATEGORIES = [
  // Expense categories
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

  // Income categories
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
]
