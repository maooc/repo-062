import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import bcrypt from 'bcryptjs'
import { AuditService } from '../services/audit-service.js'
import type { JwtUserPayload } from '../types/fastify.js'

interface LoginBody {
  email: string
  password: string
}

export default async function authRoutes(fastify: FastifyInstance) {
  fastify.post<{ Body: LoginBody }>(
    '/login',
    {
      schema: {
        tags: ['Auth'],
        summary: '用户登录',
        description: '使用邮箱和密码登录，返回 JWT Token',
        body: {
          type: 'object',
          required: ['email', 'password'],
          properties: {
            email: { type: 'string', format: 'email', description: '用户邮箱' },
            password: { type: 'string', description: '用户密码' },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              token: { type: 'string' },
              user: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  email: { type: 'string' },
                  name: { type: 'string' },
                  role: { type: 'string', enum: ['CSM', 'MANAGER'] },
                },
              },
            },
          },
          401: {
            type: 'object',
            properties: {
              error: { type: 'string' },
              message: { type: 'string' },
            },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Body: LoginBody }>, reply: FastifyReply) => {
      const { email, password } = request.body

      const user = await fastify.prisma.user.findUnique({
        where: { email },
      })

      if (!user) {
        return reply.code(401).send({ error: 'Unauthorized', message: 'Invalid email or password' })
      }

      const isValidPassword = await bcrypt.compare(password, user.password)
      if (!isValidPassword) {
        return reply.code(401).send({ error: 'Unauthorized', message: 'Invalid email or password' })
      }

      const payload: JwtUserPayload = {
        userId: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      }

      const token = fastify.jwt.sign(payload)

      await AuditService.log({
        prisma: fastify.prisma,
        userId: user.id,
        action: 'LOGIN',
        resourceType: 'USER',
        resourceId: user.id,
      })

      return {
        token,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        },
      }
    }
  )
}
