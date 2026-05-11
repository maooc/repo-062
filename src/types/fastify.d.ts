import type { PrismaClient, User, UserRole } from '@prisma/client'
import type { FastifyInstance } from 'fastify'
import type { JWT } from '@fastify/jwt'

declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>
    authorize: (roles: UserRole[]) => (request: FastifyRequest, reply: FastifyReply) => Promise<void>
  }

  interface FastifyRequest {
    user: JwtUserPayload
  }
}

export interface JwtUserPayload {
  userId: string
  email: string
  role: UserRole
  name: string
}
