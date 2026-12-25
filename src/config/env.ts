import { readFileSync } from 'node:fs'
import { isIP } from 'node:net'
import { parseEnv } from 'node:util'
import { z } from 'zod'

const nonEmpty = z.string().trim().min(1)
const origin = nonEmpty
  .regex(/^https?:\/\/[^\s/@\\?#]+\/?$/i)
  .pipe(z.url({ protocol: /^https?$/ }))
  .transform(value => new URL(value).origin)

// Keep derived byte counts precise and timeouts within the Node timer range.
const maxMiB = Math.floor(Number.MAX_SAFE_INTEGER / 2 ** 20)
const maxDelayMs = 2 ** 31 - 1
const positive = (fallback: number, max = Number.MAX_SAFE_INTEGER) =>
  z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.int().positive().max(max)).default(fallback)
const seconds = (fallback: number) => positive(fallback, Math.floor(maxDelayMs / 1000))

const settings = z.object({
  HOST: nonEmpty.refine(host => isIP(host) !== 0 || host === 'localhost').default('127.0.0.1'),
  PORT: positive(3100, 65535),
  APP_ORIGIN: origin.optional(),
  DATA_DIR: nonEmpty.default('./data'),
  FFMPEG_PATH: nonEmpty.default('ffmpeg'),
  FFPROBE_PATH: nonEmpty.default('ffprobe'),
  PB_URL: origin.default('http://127.0.0.1:8090'),
  PB_SERVICE_EMAIL: z.email().optional(),
  PB_SERVICE_PASSWORD_FILE: nonEmpty.optional(),
  SESSION_SECRET_FILE: nonEmpty.optional(),
  MAX_FILE_MIB: positive(2048, maxMiB),
  MAX_BATCH: positive(10),
  MAX_UPLOADS: positive(2),
  MAX_QUEUE: positive(10),
  MAX_OUTPUT_MIB: positive(4096, maxMiB),
  MIN_FREE_MIB: positive(2048, maxMiB),
  UPLOAD_IDLE_SEC: seconds(60),
  UPLOAD_MAX_SEC: seconds(3600),
  PROBE_SEC: seconds(30),
  CFR_SCAN_SEC: seconds(300),
  CONVERT_SEC: seconds(7200),
  VERIFY_SEC: seconds(600),
  RETENTION_HOURS: positive(24, Math.floor(Number.MAX_SAFE_INTEGER / 3_600_000)),
  CLEANUP_MIN: positive(10, Math.floor(maxDelayMs / 60_000))
}).refine(env => env.UPLOAD_IDLE_SEC <= env.UPLOAD_MAX_SEC, {
  path: ['UPLOAD_IDLE_SEC']
})

export function parseSettings(values: NodeJS.ProcessEnv) {
  const result = settings.safeParse(values)
  if (!result.success) {
    const keys = new Set(result.error.issues.map(issue => issue.path.join('.')))
    throw new Error(`Invalid configuration for ${[...keys].join(', ')}. See .env.example.`)
  }
  const env = result.data
  return Object.freeze({ ...env, APP_ORIGIN: env.APP_ORIGIN ?? `http://localhost:${env.PORT}` })
}

export function loadSettings(file = '.env') {
  let local: NodeJS.ProcessEnv = {}
  try {
    local = parseEnv(readFileSync(file, 'utf8'))
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
  }
  return parseSettings({ ...local, ...process.env })
}
