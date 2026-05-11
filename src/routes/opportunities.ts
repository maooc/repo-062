import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { UserRole, OpportunityStatus } from '@prisma/client'
import type { JwtUserPayload } from '../types/fastify.js'

interface GetOpportunitiesQuery {
  page?: number
  limit?: number
  status?: OpportunityStatus
  customerId?: string
}

interface UpdateStatusBody {
  status: OpportunityStatus
}

function buildAccessFilter(userId: string, role: UserRole) {
  if (role === UserRole.MANAGER) {
    return {}
  }
  return {
    customer: {
      csmId: userId,
    },
  }
}

export default async function opportunityRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', fastify.authenticate)

  fastify.get<{ Querystring: GetOpportunitiesQuery }>(
    '/',
    {
      schema: {
        tags: ['Opportunities'],
        summary: '续费机会列表',
        description: '获取续费机会列表。CSM 只能看到自己负责客户的机会。',
        querystring: {
          type: 'object',
          properties: {
            page: { type: 'number', default: 1, minimum: 1 },
            limit: { type: 'number', default: 20, minimum: 1, maximum: 100 },
            status: { type: 'string', enum: ['OPEN', 'IN_PROGRESS', 'RENEWED', 'LOST'], description: '按状态筛选' },
            customerId: { type: 'string', description: '按客户筛选' },
          },
        },
        security: [{ Bearer: [] }],
      },
    },
    async (request: FastifyRequest<{ Querystring: GetOpportunitiesQuery }>) => {
      const { page = 1, limit = 20, status, customerId } = request.query
      const user = request.user as JwtUserPayload

      const skip = (page - 1) * limit
      const accessFilter = buildAccessFilter(user.userId, user.role)

      const where = {
        ...accessFilter,
        ...(status && { status }),
        ...(customerId && { customerId }),
      }

      const [opportunities, total] = await Promise.all([
        fastify.prisma.renewalOpportunity.findMany({
          where,
          skip,
          take: limit,
          include: {
            customer: {
              select: { id: true, name: true, lowUsage: true, paymentDelay: true, complaint: true },
            },
            contract: true,
            _count: {
              select: { followUpNotes: true },
            },
          },
          orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        }),
        fastify.prisma.renewalOpportunity.count({ where }),
      ])

      return {
        data: opportunities,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      }
    }
  )

  fastify.get<{ Params: { id: string } }>(
    '/:id',
    {
      schema: {
        tags: ['Opportunities'],
        summary: '机会详情',
        description: '获取单个续费机会的完整详情，包含跟进记录。',
        security: [{ Bearer: [] }],
      },
    },
    async (request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
      const { id } = request.params
      const user = request.user as JwtUserPayload
      const accessFilter = buildAccessFilter(user.userId, user.role)

      const opportunity = await fastify.prisma.renewalOpportunity.findFirst({
        where: {
          id,
          ...accessFilter,
        },
        include: {
          customer: {
            select: {
              id: true,
              name: true,
              lowUsage: true,
              paymentDelay: true,
              complaint: true,
              csm: { select: { id: true, name: true, email: true } },
            },
          },
          contract: true,
          followUpNotes: {
            include: {
              user: { select: { id: true, name: true } },
            },
            orderBy: { createdAt: 'desc' },
          },
        },
      })

      if (!opportunity) {
        return reply.code(404).send({ error: 'Not Found', message: 'Opportunity not found' })
      }

      return { data: opportunity }
    }
  )

  fastify.patch<{ Params: { id: string }; Body: UpdateStatusBody }>(
    '/:id/status',
    {
      schema: {
        tags: ['Opportunities'],
        summary: '更新机会状态',
        description: '更新续费机会的状态：OPEN -> IN_PROGRESS -> RENEWED/LOST。',
        body: {
          type: 'object',
          required: ['status'],
          properties: {
            status: { type: 'string', enum: ['OPEN', 'IN_PROGRESS', 'RENEWED', 'LOST'], description: '新状态' },
          },
        },
        security: [{ Bearer: [] }],
      },
    },
    async (
      request: FastifyRequest<{ Params: { id: string }; Body: UpdateStatusBody }>,
      reply: FastifyReply
    ) => {
      const { id } = request.params
      const { status } = request.body
      const user = request.user as JwtUserPayload
      const accessFilter = buildAccessFilter(user.userId, user.role)

      const existingOpportunity = await fastify.prisma.renewalOpportunity.findFirst({
        where: { id, ...accessFilter },
        include: { customer: true },
      })

      if (!existingOpportunity) {
        return reply.code(404).send({ error: 'Not Found', message: 'Opportunity not found' })
      }

      if (existingOpportunity.status === OpportunityStatus.RENEWED || existingOpportunity.status === OpportunityStatus.LOST) {
        return reply.code(400).send({
          error: 'Bad Request',
          message: 'Cannot update status of closed opportunity',
        })
      }

      const opportunity = await fastify.prisma.renewalOpportunity.update({
        where: { id },
        data: { status },
        include: {
          customer: true,
          contract: true,
        },
      })

      return { data: opportunity }
    }
  )
}
