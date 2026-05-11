import 'dotenv/config'
import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'

import prismaPlugin from './plugins/prisma.js'
import jwtAuthPlugin from './plugins/jwt-auth.js'
import swaggerPlugin from './plugins/swagger.js'

import authRoutes from './routes/auth.js'
import customerRoutes from './routes/customers.js'
import contractRoutes from './routes/contracts.js'
import scanRoutes from './routes/scan.js'
import opportunityRoutes from './routes/opportunities.js'
import followUpRoutes from './routes/follow-up.js'
import statsRoutes from './routes/stats.js'
import auditRoutes from './routes/audit.js'
import healthRoutes from './routes/health.js'

const fastify: FastifyInstance = Fastify({
  logger: {
    level: process.env.NODE_ENV === 'development' ? 'info' : 'warn',
  },
})

async function bootstrap() {
  try {
    await fastify.register(prismaPlugin)
    await fastify.register(jwtAuthPlugin)
    await fastify.register(swaggerPlugin)

    await fastify.register(authRoutes, { prefix: '/api/auth' })
    await fastify.register(customerRoutes, { prefix: '/api/customers' })
    await fastify.register(contractRoutes, { prefix: '/api/contracts' })
    await fastify.register(scanRoutes, { prefix: '/api/scan' })
    await fastify.register(opportunityRoutes, { prefix: '/api/opportunities' })
    await fastify.register(followUpRoutes, { prefix: '/api/follow-up' })
    await fastify.register(statsRoutes, { prefix: '/api/stats' })
    await fastify.register(auditRoutes, { prefix: '/api/audit' })
    await fastify.register(healthRoutes, { prefix: '/api/health' })

    const port = parseInt(process.env.PORT || '3000', 10)
    const host = '0.0.0.0'

    await fastify.listen({ port, host })
    console.log(`🚀 Server running on http://localhost:${port}`)
    console.log(`📚 API Docs at http://localhost:${port}/docs`)
  } catch (err) {
    fastify.log.error(err)
    process.exit(1)
  }
}

process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down gracefully')
  await fastify.close()
  process.exit(0)
})

process.on('SIGINT', async () => {
  console.log('SIGINT received, shutting down gracefully')
  await fastify.close()
  process.exit(0)
})

bootstrap()
