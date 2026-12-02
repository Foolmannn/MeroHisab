/**
 * Applies every migration in `supabase/migrations` in filename order.
 *
 * Each file runs in its own transaction through `apply-migration.mjs`, so a
 * failure stops the run without leaving a half-applied migration behind. The
 * migrations are written with `if not exists` guards and are safe to re-run.
 */
import { spawnSync } from 'node:child_process'
import { readdir } from 'node:fs/promises'
import { resolve } from 'node:path'

const migrationsDir = resolve('supabase/migrations')
const files = (await readdir(migrationsDir))
  .filter((file) => file.endsWith('.sql'))
  .sort()

if (files.length === 0) {
  console.error(`No .sql migrations found in ${migrationsDir}`)
  process.exit(1)
}

console.log(`Applying ${files.length} migration(s) from supabase/migrations\n`)

for (const [index, file] of files.entries()) {
  console.log(`[${index + 1}/${files.length}] ${file}`)
  const result = spawnSync(
    process.execPath,
    ['scripts/apply-migration.mjs', resolve(migrationsDir, file)],
    {
      stdio: 'inherit',
      env: { ...process.env, MIGRATION_SKIP_VERIFY: '1' },
    },
  )

  if (result.status !== 0) {
    console.error(
      `\nStopped at ${file}. Fix the error above and run the command again.`,
    )
    process.exit(result.status ?? 1)
  }
}

console.log('\nAll migrations applied successfully.')
