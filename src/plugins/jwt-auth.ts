import fp from 'fastify-plugin'
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import type { JwtUserPayload } from '../types/fastify.js'
import { UserRole } from '@prisma/client'

export default fp(async (fastify: FastifyInstance) => {
  await fastify.register(import('@fastify/jwt'), {
    secret: process.env.JWT_SECRET || 'dev-secret',
    sign: {
      expiresIn: process.env.JWT_EXPIRES_IN || '24h',
    },
  })

  fastify.decorate('authenticate', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      await request.jwtVerify()
    } catch (err) {
      reply.code(401).send({ error: 'Unauthorized', message: 'Invalid or missing token' })
    }
  })

  fastify.decorate('authorize', (roles: UserRole[]) => {
    return async (request: FastifyRequest, reply: FastifyReply) => {
      const user = request.user as JwtUserPayload
      if (!roles.includes(user.role)) {
        reply.code(403).send({ error: 'Forbidden', message: 'Insufficient permissions' })
      }
    }
  })
}, { name: 'jwt-auth', dependencies: ['prisma'] })
