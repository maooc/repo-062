import type { FastifyInstance, FastifyRequest } from 'fastify'
import { UserRole } from '@prisma/client'
import type { JwtUserPayload } from '../types/fastify.js'

interface GetAuditLogsQuery {
  page?: number
  limit?: number
  userId?: string
  action?: string
  resourceType?: string
}

export default async function auditRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', fastify.authenticate)
  fastify.addHook('preHandler', fastify.authorize([UserRole.MANAGER]))

  fastify.get<{ Querystring: GetAuditLogsQuery }>(
    '/',
    {
      schema: {
        tags: ['Audit'],
        summary: '审计日志列表',
        description: '获取审计日志列表。仅 MANAGER 角色可访问。',
        querystring: {
          type: 'object',
          properties: {
            page: { type: 'number', default: 1, minimum: 1 },
            limit: { type: 'number', default: 20, minimum: 1, maximum: 100 },
            userId: { type: 'string', description: '按操作用户筛选' },
            action: { type: 'string', description: '按操作类型筛选' },
            resourceType: { type: 'string', description: '按资源类型筛选' },
          },
        },
        security: [{ Bearer: [] }],
      },
    },
    async (request: FastifyRequest<{ Querystring: GetAuditLogsQuery }>) => {
      const { page = 1, limit = 20, userId, action, resourceType } = request.query
      const user = request.user as JwtUserPayload

      const skip = (page - 1) * limit

      const where = {
        ...(userId && { userId }),
        ...(action && { action }),
        ...(resourceType && { resourceType }),
      }

      const [logs, total] = await Promise.all([
        fastify.prisma.auditLog.findMany({
          where,
          skip,
          take: limit,
          include: {
            user: {
              select: { id: true, name: true, email: true, role: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        }),
        fastify.prisma.auditLog.count({ where }),
      ])

      return {
        data: logs,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      }
    }
  )
}
