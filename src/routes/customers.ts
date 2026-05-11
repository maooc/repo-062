import type { FastifyInstance, FastifyRequest } from 'fastify'
import { UserRole } from '@prisma/client'
import { AuditService } from '../services/audit-service.js'
import type { JwtUserPayload } from '../types/fastify.js'

interface CreateCustomerBody {
  name: string
  industry?: string
  contactName?: string
  contactEmail?: string
  contactPhone?: string
  csmId?: string
  lowUsage?: boolean
  paymentDelay?: boolean
  complaint?: boolean
}

interface GetCustomersQuery {
  page?: number
  limit?: number
  search?: string
}

function buildCustomerFilter(user: JwtUserPayload) {
  if (user.role === UserRole.MANAGER) {
    return {}
  }
  return { csmId: user.userId }
}

export default async function customerRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', fastify.authenticate)

  fastify.get<{ Querystring: GetCustomersQuery }>(
    '/',
    {
      schema: {
        tags: ['Customers'],
        summary: '客户列表',
        description: '获取客户列表。CSM 只能看到自己负责的客户，Manager 可以看到全部。',
        querystring: {
          type: 'object',
          properties: {
            page: { type: 'number', default: 1, minimum: 1 },
            limit: { type: 'number', default: 20, minimum: 1, maximum: 100 },
            search: { type: 'string', description: '按客户名称搜索' },
          },
        },
        security: [{ Bearer: [] }],
      },
    },
    async (request: FastifyRequest<{ Querystring: GetCustomersQuery }>) => {
      const { page = 1, limit = 20, search } = request.query
      const user = request.user as JwtUserPayload

      const skip = (page - 1) * limit
      const baseFilter = buildCustomerFilter(user)

      const searchFilter = search
        ? {
            name: {
              contains: search,
              mode: 'insensitive' as const,
            },
          }
        : {}

      const where = { ...baseFilter, ...searchFilter }

      const [customers, total] = await Promise.all([
        fastify.prisma.customer.findMany({
          where,
          skip,
          take: limit,
          include: {
            csm: {
              select: { id: true, name: true, email: true },
            },
            _count: {
              select: { contracts: true, renewalOpportunities: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        }),
        fastify.prisma.customer.count({ where }),
      ])

      return {
        data: customers,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      }
    }
  )

  fastify.post<{ Body: CreateCustomerBody }>(
    '/',
    {
      schema: {
        tags: ['Customers'],
        summary: '创建客户',
        description: '创建新客户。需要认证。',
        body: {
          type: 'object',
          required: ['name'],
          properties: {
            name: { type: 'string', description: '客户名称' },
            industry: { type: 'string', description: '所属行业' },
            contactName: { type: 'string', description: '联系人姓名' },
            contactEmail: { type: 'string', format: 'email', description: '联系人邮箱' },
            contactPhone: { type: 'string', description: '联系电话' },
            csmId: { type: 'string', description: '负责的 CSM 用户 ID' },
            lowUsage: { type: 'boolean', description: '风险标签：低使用量' },
            paymentDelay: { type: 'boolean', description: '风险标签：付款延迟' },
            complaint: { type: 'boolean', description: '风险标签：投诉记录' },
          },
        },
        security: [{ Bearer: [] }],
      },
    },
    async (request: FastifyRequest<{ Body: CreateCustomerBody }>) => {
      const user = request.user as JwtUserPayload
      const { name, industry, contactName, contactEmail, contactPhone, csmId, lowUsage, paymentDelay, complaint } =
        request.body

      const assignedCsmId = csmId || (user.role === UserRole.CSM ? user.userId : undefined)

      const customer = await fastify.prisma.$transaction(async (tx) => {
        const newCustomer = await tx.customer.create({
          data: {
            name,
            industry,
            contactName,
            contactEmail,
            contactPhone,
            csmId: assignedCsmId,
            lowUsage: lowUsage || false,
            paymentDelay: paymentDelay || false,
            complaint: complaint || false,
          },
          include: {
            csm: {
              select: { id: true, name: true, email: true },
            },
          },
        })

        await AuditService.log({
          prisma: tx as unknown as typeof fastify.prisma,
          userId: user.userId,
          action: 'CREATE_CUSTOMER',
          resourceType: 'CUSTOMER',
          resourceId: newCustomer.id,
          details: {
            name: newCustomer.name,
            industry,
            csmId: assignedCsmId,
          },
        })

        return newCustomer
      })

      return { data: customer }
    }
  )
}
