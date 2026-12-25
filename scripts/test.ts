import { spawnSync } from 'node:child_process'
import { globSync, statSync } from 'node:fs'

const tests = globSync('test/**/*.test.ts')
  .filter(path => statSync(path).isFile())
  .sort()

if (tests.length === 0) {
  console.error('No test files matched test/**/*.test.ts. Restore test/ from a local copy, then rerun npm test.')
  process.exitCode = 1
} else {
  const result = spawnSync(process.execPath, ['--test', ...tests], { stdio: 'inherit' })
  if (result.error) console.error(result.error.message)
  process.exitCode = result.status ?? 1
}
