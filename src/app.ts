import Fastify from 'fastify'

export type Readiness = () => boolean | Promise<boolean>

export function buildApp({ isReady }: { isReady: Readiness }) {
  const app = Fastify()
  app.get('/healthz', async (_request, reply) => {
    let ready = false
    try {
      ready = await isReady()
    } catch {
      // Do not return dependency errors or configuration in the public response.
      ready = false
    }
    reply.header('Cache-Control', 'no-store')
    return ready
      ? reply.code(200).send({ status: 'ready' })
      : reply.code(503).send({ status: 'unavailable' })
  })
  return app
}
