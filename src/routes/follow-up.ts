import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { UserRole, OpportunityStatus } from '@prisma/client'
import { AuditService } from '../services/audit-service.js'
import type { JwtUserPayload } from '../types/fastify.js'

interface CreateFollowUpNoteBody {
  opportunityId: string
  content: string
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

export default async function followUpRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', fastify.authenticate)

  fastify.post<{ Body: CreateFollowUpNoteBody }>(
    '/',
    {
      schema: {
        tags: ['FollowUp'],
        summary: '添加跟进记录',
        description: '为续费机会添加跟进记录。CSM 只能为自己负责客户的机会添加记录。添加后机会状态自动从 OPEN 变为 IN_PROGRESS。',
        body: {
          type: 'object',
          required: ['opportunityId', 'content'],
          properties: {
            opportunityId: { type: 'string', description: '续费机会 ID' },
            content: { type: 'string', description: '跟进记录内容' },
          },
        },
        security: [{ Bearer: [] }],
      },
    },
    async (request: FastifyRequest<{ Body: CreateFollowUpNoteBody }>, reply: FastifyReply) => {
      const user = request.user as JwtUserPayload
      const { opportunityId, content } = request.body

      const accessFilter = buildOpportunityAccessFilter(user.userId, user.role)
      const opportunity = await fastify.prisma.renewalOpportunity.findFirst({
        where: {
          id: opportunityId,
          ...accessFilter,
        },
      })

      if (!opportunity) {
        return reply.code(404).send({
          error: 'Not Found',
          message: 'Opportunity not found or you do not have permission',
        })
      }

      if (opportunity.status === OpportunityStatus.RENEWED || opportunity.status === OpportunityStatus.LOST) {
        return reply.code(400).send({
          error: 'Bad Request',
          message: 'Cannot add follow-up notes to closed opportunities',
        })
      }

      const note = await fastify.prisma.$transaction(async (tx) => {
        const newNote = await tx.followUpNote.create({
          data: {
            opportunityId,
            userId: user.userId,
            content,
          },
          include: {
            user: { select: { id: true, name: true } },
          },
        })

        await AuditService.log({
          prisma: tx as unknown as typeof fastify.prisma,
          userId: user.userId,
          action: 'ADD_FOLLOW_UP_NOTE',
          resourceType: 'FOLLOW_UP_NOTE',
          resourceId: newNote.id,
          details: {
            opportunityId,
          },
        })

        if (opportunity.status === OpportunityStatus.OPEN) {
          await tx.renewalOpportunity.update({
            where: { id: opportunityId },
            data: { status: OpportunityStatus.IN_PROGRESS },
          })
        }

        return newNote
      })

      return { data: note }
    }
  )
}
