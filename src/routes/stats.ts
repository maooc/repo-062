import type { FastifyInstance, FastifyRequest } from 'fastify'
import { UserRole, OpportunityStatus, ContractStatus } from '@prisma/client'
import type { JwtUserPayload } from '../types/fastify.js'

function buildCustomerAccessFilter(userId: string, role: UserRole) {
  if (role === UserRole.MANAGER) {
    return {}
  }
  return { csmId: userId }
}

function buildOpportunityAccessFilter(userId: string, role: UserRole) {
  if (role === UserRole.MANAGER) {
    return {}
  }
  return {
    customer: {
      csmId: userId,
    },
  }
}

function buildContractAccessFilter(userId: string, role: UserRole) {
  if (role === UserRole.MANAGER) {
    return {}
  }
  return {
    customer: {
      csmId: userId,
    },
  }
}

export default async function statsRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', fastify.authenticate)

  fastify.get(
    '/',
    {
      schema: {
        tags: ['Stats'],
        summary: '简单统计',
        description: '获取仪表盘统计数据：客户数、合同数、机会数分布、风险标签统计。CSM 只能看到自己负责的数据。',
        security: [{ Bearer: [] }],
      },
    },
    async (request: FastifyRequest) => {
      const user = request.user as JwtUserPayload
      const customerFilter = buildCustomerAccessFilter(user.userId, user.role)
      const opportunityFilter = buildOpportunityAccessFilter(user.userId, user.role)
      const contractFilter = buildContractAccessFilter(user.userId, user.role)

      const now = new Date()
      const thirtyDaysLater = new Date()
      thirtyDaysLater.setDate(now.getDate() + 30)

      const [
        totalCustomers,
        totalContracts,
        activeContracts,
        expiringSoonContracts,
        opportunityStatusCounts,
        riskCounts,
      ] = await Promise.all([
        fastify.prisma.customer.count({ where: customerFilter }),

        fastify.prisma.contract.count({ where: contractFilter }),

        fastify.prisma.contract.count({
          where: {
            ...contractFilter,
            status: ContractStatus.ACTIVE,
          },
        }),

        fastify.prisma.contract.count({
          where: {
            ...contractFilter,
            status: ContractStatus.ACTIVE,
            endDate: {
              gte: now,
              lte: thirtyDaysLater,
            },
          },
        }),

        Promise.all([
          fastify.prisma.renewalOpportunity.count({
            where: { ...opportunityFilter, status: OpportunityStatus.OPEN },
          }),
          fastify.prisma.renewalOpportunity.count({
            where: { ...opportunityFilter, status: OpportunityStatus.IN_PROGRESS },
          }),
          fastify.prisma.renewalOpportunity.count({
            where: { ...opportunityFilter, status: OpportunityStatus.RENEWED },
          }),
          fastify.prisma.renewalOpportunity.count({
            where: { ...opportunityFilter, status: OpportunityStatus.LOST },
          }),
        ]),

        Promise.all([
          fastify.prisma.customer.count({
            where: { ...customerFilter, lowUsage: true },
          }),
          fastify.prisma.customer.count({
            where: { ...customerFilter, paymentDelay: true },
          }),
          fastify.prisma.customer.count({
            where: { ...customerFilter, complaint: true },
          }),
        ]),
      ])

      return {
        data: {
          customers: {
            total: totalCustomers,
            riskFlags: {
              lowUsage: riskCounts[0],
              paymentDelay: riskCounts[1],
              complaint: riskCounts[2],
            },
          },
          contracts: {
            total: totalContracts,
            active: activeContracts,
            expiringSoon: expiringSoonContracts,
          },
          opportunities: {
            byStatus: {
              open: opportunityStatusCounts[0],
              inProgress: opportunityStatusCounts[1],
              renewed: opportunityStatusCounts[2],
              lost: opportunityStatusCounts[3],
            },
          },
          summary: {
            atRiskCustomers: riskCounts[0] + riskCounts[1] + riskCounts[2],
            pendingOpportunities: opportunityStatusCounts[0] + opportunityStatusCounts[1],
          },
        },
      }
    }
  )
}
