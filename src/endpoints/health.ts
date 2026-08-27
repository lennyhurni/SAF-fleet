import type { Endpoint } from 'payload'

export const healthEndpoint: Endpoint = {
  path: '/health',
  method: 'get',
  handler: async (req) => {
    try {
      // A real query catches unavailable/corrupt storage and failed migrations.
      await req.payload.count({
        collection: 'vehicles',
        overrideAccess: true,
      })
      return Response.json({ ok: true })
    } catch (error) {
      req.payload.logger.error({ error, msg: 'Health check database query failed' })
      return Response.json({ ok: false }, { status: 503 })
    }
  },
}

