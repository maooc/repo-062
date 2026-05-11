import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { UserRole, ContractStatus } from '@prisma/client'
import { AuditService } from '../services/audit-service.js'
import type { JwtUserPayload } from '../types/fastify.js'

interface CreateContractBody {
  customerId: string
  contractNumber: string
  startDate: string
  endDate: string
  value: string
  status?: ContractStatus
}

interface GetContractsQuery {
  page?: number
  limit?: number
  customerId?: string
  status?: ContractStatus
  expiringSoon?: string
}

function buildCustomerAccessFilter(userId: string, role: UserRole) {
  if (role === UserRole.MANAGER) {
    return {}
  }
  return {
    customer: {
      csmId: userId,
    },
  }
}

export default async function contractRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', fastify.authenticate)

  fastify.get<{ Querystring: GetContractsQuery }>(
    '/',
    {
      schema: {
        tags: ['Contracts'],
        summary: '合同列表',
        description: '获取合同列表。CSM 只能看到自己负责客户的合同。',
        querystring: {
          type: 'object',
          properties: {
            page: { type: 'number', default: 1, minimum: 1 },
            limit: { type: 'number', default: 20, minimum: 1, maximum: 100 },
            customerId: { type: 'string', description: '按客户筛选' },
            status: { type: 'string', enum: ['ACTIVE', 'EXPIRED', 'RENEWED'], description: '按状态筛选' },
            expiringSoon: { type: 'string', description: '仅显示即将到期（30天内）的合同' },
          },
        },
        security: [{ Bearer: [] }],
      },
    },
    async (request: FastifyRequest<{ Querystring: GetContractsQuery }>) => {
      const { page = 1, limit = 20, customerId, status, expiringSoon } = request.query
      const user = request.user as JwtUserPayload

      const skip = (page - 1) * limit
      const accessFilter = buildCustomerAccessFilter(user.userId, user.role)

      const now = new Date()
      const thirtyDaysLater = new Date()
      thirtyDaysLater.setDate(now.getDate() + 30)

      const expiringFilter =
        expiringSoon === 'true'
          ? {
              endDate: {
                gte: now,
                lte: thirtyDaysLater,
              },
            }
          : {}

      const where = {
        ...accessFilter,
        ...(customerId && { customerId }),
        ...(status && { status }),
        ...expiringFilter,
      }

      const [contracts, total] = await Promise.all([
        fastify.prisma.contract.findMany({
          where,
          skip,
          take: limit,
          include: {
            customer: {
              select: { id: true, name: true, csmId: true },
            },
            renewalOpportunities: {
              select: { id: true, status: true },
            },
          },
          orderBy: { endDate: 'asc' },
        }),
        fastify.prisma.contract.count({ where }),
      ])

      return {
        data: contracts,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      }
    }
  )

  fastify.post<{ Body: CreateContractBody }>(
    '/',
    {
      schema: {
        tags: ['Contracts'],
        summary: '创建合同',
        description: '为客户创建新合同。',
        body: {
          type: 'object',
          required: ['customerId', 'contractNumber', 'startDate', 'endDate', 'value'],
          properties: {
            customerId: { type: 'string', description: '客户 ID' },
            contractNumber: { type: 'string', description: '合同编号（唯一）' },
            startDate: { type: 'string', format: 'date', description: '开始日期 YYYY-MM-DD' },
            endDate: { type: 'string', format: 'date', description: '结束日期 YYYY-MM-DD' },
            value: { type: 'string', description: '合同金额' },
            status: { type: 'string', enum: ['ACTIVE', 'EXPIRED', 'RENEWED'], default: 'ACTIVE' },
          },
        },
        security: [{ Bearer: [] }],
      },
    },
    async (request: FastifyRequest<{ Body: CreateContractBody }>, reply: FastifyReply) => {
      const user = request.user as JwtUserPayload
      const { customerId, contractNumber, startDate, endDate, value, status } = request.body

      const accessFilter = buildCustomerAccessFilter(user.userId, user.role)
      const customer = await fastify.prisma.customer.findFirst({
        where: {
          id: customerId,
          ...accessFilter,
        },
      })

      if (!customer) {
        return reply.code(403).send({
          error: 'Forbidden',
          message: 'You do not have permission to create contracts for this customer',
        })
      }

      const contract = await fastify.prisma.$transaction(async (tx) => {
        const newContract = await tx.contract.create({
          data: {
            customerId,
            contractNumber,
            startDate: new Date(startDate),
            endDate: new Date(endDate),
            value,
            status: status || ContractStatus.ACTIVE,
          },
          include: {
            customer: {
              select: { id: true, name: true },
            },
          },
        })

        await AuditService.log({
          prisma: tx as unknown as typeof fastify.prisma,
          userId: user.userId,
          action: 'CREATE_CONTRACT',
          resourceType: 'CONTRACT',
          resourceId: newContract.id,
          details: {
            customerId,
            contractNumber,
            startDate,
            endDate,
            value,
          },
        })

        return newContract
      })

      return { data: contract }
    }
  )
}
