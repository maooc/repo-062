import type { PrismaClient, Contract, RenewalOpportunity, Customer } from '@prisma/client'
import { ContractStatus, OpportunityStatus } from '@prisma/client'
import { MockNotifier } from './mock-notifier.js'
import { AuditService } from './audit-service.js'

interface ScanResult {
  scanned: number
  created: number
  skipped: number
  opportunityIds: string[]
}

type ContractWithCustomer = Contract & { customer: Customer }

export class RenewalScanner {
  private prisma: PrismaClient
  private scanWindowDays: number

  constructor(prisma: PrismaClient, scanWindowDays: number = 30) {
    this.prisma = prisma
    this.scanWindowDays = scanWindowDays
  }

  async execute(userId?: string): Promise<ScanResult> {
    const now = new Date()
    const windowEnd = new Date()
    windowEnd.setDate(now.getDate() + this.scanWindowDays)

    const expiringContracts = await this.prisma.contract.findMany({
      where: {
        status: ContractStatus.ACTIVE,
        endDate: {
          gte: now,
          lte: windowEnd,
        },
      },
      include: {
        customer: true,
      },
    })

    const createdOpportunities: RenewalOpportunity[] = []
    let skippedCount = 0

    for (const contract of expiringContracts) {
      const uniqueKey = this.generateUniqueKey(contract.id, this.scanWindowDays)

      const existingOpportunity = await this.prisma.renewalOpportunity.findUnique({
        where: {
          uniqueKey,
        },
      })

      if (existingOpportunity) {
        skippedCount++
        continue
      }

      try {
        const opportunity = await this.prisma.$transaction(async (tx) => {
          const newOpportunity = await tx.renewalOpportunity.create({
            data: {
              contractId: contract.id,
              customerId: contract.customerId,
              status: OpportunityStatus.OPEN,
              scanWindow: this.scanWindowDays,
              scanDate: now,
              uniqueKey,
              estimatedValue: contract.value,
            },
            include: {
              contract: true,
              customer: true,
            },
          })

          await AuditService.log({
            prisma: tx as unknown as PrismaClient,
            userId,
            action: 'CREATE_OPPORTUNITY',
            resourceType: 'RENEWAL_OPPORTUNITY',
            resourceId: newOpportunity.id,
            details: {
              contractId: contract.id,
              contractNumber: contract.contractNumber,
              customerName: contract.customer.name,
              endDate: contract.endDate,
              estimatedValue: contract.value.toString(),
              scanWindowDays: this.scanWindowDays,
            },
          })

          return newOpportunity
        })

        createdOpportunities.push(opportunity)

        await MockNotifier.notifyRenewalOpportunity(opportunity)
        await MockNotifier.notifyCrmSync(opportunity, 'CREATE')
      } catch (error) {
        if (error instanceof Error && error.message.includes('Unique constraint')) {
          skippedCount++
        } else {
          throw error
        }
      }
    }

    await AuditService.log({
      prisma: this.prisma,
      userId,
      action: 'TRIGGER_SCAN',
      resourceType: 'SYSTEM',
      details: {
        scanWindowDays: this.scanWindowDays,
        scanned: expiringContracts.length,
        created: createdOpportunities.length,
        skipped: skippedCount,
      },
    })

    return {
      scanned: expiringContracts.length,
      created: createdOpportunities.length,
      skipped: skippedCount,
      opportunityIds: createdOpportunities.map((o) => o.id),
    }
  }

  private generateUniqueKey(contractId: string, scanWindow: number): string {
    return `${contractId}:${scanWindow}`
  }
}
