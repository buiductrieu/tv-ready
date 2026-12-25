import { buildApp } from './app.ts'
import { loadSettings } from './config/env.ts'

async function start() {
  const env = loadSettings()
  // Readiness requires PocketBase, recovery, media tools and writable storage (SRS section 20).
  const app = buildApp({ isReady: () => false })
  const address = await app.listen({ host: env.HOST, port: env.PORT })
  console.log(`TVReady SETUP-001 listening at ${address}`)
  console.log('GET /healthz returns 503 until the conversion services are ready.')

  const shutdown = () => {
    void app.close().catch(() => {
      console.error('Could not close the HTTP server.')
      process.exitCode = 1
    })
  }
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
}

start().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Could not start TVReady.')
  process.exitCode = 1
})
