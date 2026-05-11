import type { PrismaClient, UserRole } from '@prisma/client'

export type AuditAction =
  | 'LOGIN'
  | 'CREATE_CUSTOMER'
  | 'UPDATE_CUSTOMER'
  | 'CREATE_CONTRACT'
  | 'UPDATE_CONTRACT'
  | 'TRIGGER_SCAN'
  | 'CREATE_OPPORTUNITY'
  | 'UPDATE_OPPORTUNITY_STATUS'
  | 'ADD_FOLLOW_UP_NOTE'

export type ResourceType = 'USER' | 'CUSTOMER' | 'CONTRACT' | 'RENEWAL_OPPORTUNITY' | 'FOLLOW_UP_NOTE' | 'SYSTEM'

interface CreateAuditLogParams {
  prisma: PrismaClient
  userId?: string
  action: AuditAction
  resourceType: ResourceType
  resourceId?: string
  details?: Record<string, unknown>
}

export class AuditService {
  static async log(params: CreateAuditLogParams): Promise<void> {
    try {
      await params.prisma.auditLog.create({
        data: {
          userId: params.userId,
          action: params.action,
          resourceType: params.resourceType,
          resourceId: params.resourceId,
          details: params.details ? JSON.stringify(params.details) : null,
        },
      })
    } catch (error) {
      console.error('[AuditService] 写入审计日志失败:', error)
    }
  }
}
