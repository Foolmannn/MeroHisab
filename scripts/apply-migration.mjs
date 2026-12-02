import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { Client } from 'pg'

const connectionString = process.env.SUPABASE_DB_URL
const migrationPath = resolve(
  process.argv[2] || 'supabase/migrations/0001_initial_schema.sql',
)

if (!connectionString) {
  console.error('Missing SUPABASE_DB_URL in .env')
  process.exit(1)
}

const sql = await readFile(migrationPath, 'utf8')
const client = new Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
  application_name: 'merohisab-migration',
})

async function main() {
  await client.connect()

  const identity = await client.query(
    'select current_database() as database, current_user as "user"',
  )
  console.log(
    `Connected to ${identity.rows[0].database} as ${identity.rows[0].user}`,
  )
  console.log(`Applying ${migrationPath}`)

  await client.query('begin')
  try {
    await client.query(sql)
    await client.query('commit')
  } catch (error) {
    await client.query('rollback')
    throw error
  }

  console.log('Migration committed successfully.')

  if (process.env.MIGRATION_SKIP_VERIFY === '1') return

  const tables = await client.query(`
    select table_name
    from information_schema.tables
    where table_schema = 'public'
      and table_type = 'BASE TABLE'
    order by table_name
  `)
  console.log(
    '\nPublic tables:',
    tables.rows.map((row) => row.table_name).join(', '),
  )

  const rls = await client.query(`
    select c.relname as table_name, c.relrowsecurity as rls_enabled
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
    order by c.relname
  `)
  console.log('\nRLS status:')
  console.table(rls.rows)

  const policies = await client.query(`
    select tablename, count(*)::int as policies
    from pg_policies
    where schemaname = 'public'
    group by tablename
    order by tablename
  `)
  console.log('\nPolicies per table:')
  console.table(policies.rows)

  const triggers = await client.query(`
    select tgname
    from pg_trigger
    where tgrelid = 'auth.users'::regclass
      and not tgisinternal
    order by tgname
  `)
  console.log(
    '\nAuth user triggers:',
    triggers.rows.map((row) => row.tgname).join(', ') || '(none)',
  )

  const functions = await client.query(`
    select p.proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'handle_new_user',
        'seed_default_categories',
        'process_due_recurring_expenses',
        'get_dashboard_summary',
        'delete_user_financial_data',
        'set_user_pin',
        'verify_user_pin',
        'clear_user_pin',
        'has_user_pin',
        'set_updated_at'
      )
    order by p.proname
  `)
  console.log(
    '\nFunctions:',
    functions.rows.map((row) => row.proname).join(', ') || '(none)',
  )
}

main()
  .catch((error) => {
    console.error('\nMigration failed:', error.message)
    process.exitCode = 1
  })
  .finally(async () => {
    await client.end()
  })
