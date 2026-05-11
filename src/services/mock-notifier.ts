import { type RenewalOpportunity, type Customer } from '@prisma/client'

export class MockNotifier {
  static async notifyRenewalOpportunity(
    opportunity: RenewalOpportunity & { contract: { endDate: Date }; customer: Customer }
  ): Promise<void> {
    const message = `
[MockNotifier] 续费机会通知
================================
客户: ${opportunity.customer.name}
合同到期日: ${opportunity.contract.endDate.toISOString().split('T')[0]}
预估金额: ${opportunity.estimatedValue}
机会ID: ${opportunity.id}
状态: ${opportunity.status}
================================
通知已写入日志 (Mock)
    `.trim()
    console.log(message)
  }

  static async notifyOpportunityClosed(
    opportunity: RenewalOpportunity & { customer: Customer },
    csmName: string
  ): Promise<void> {
    const message = `
[MockNotifier] 机会关闭通知
================================
客户: ${opportunity.customer.name}
机会ID: ${opportunity.id}
最终状态: ${opportunity.status}
处理人: ${csmName}
================================
通知已写入日志 (Mock)
    `.trim()
    console.log(message)
  }

  static async notifyCrmSync(opportunity: RenewalOpportunity, action: string): Promise<void> {
    const message = `
[MockNotifier] CRM 同步 (Mock)
================================
操作: ${action}
机会ID: ${opportunity.id}
状态: ${opportunity.status}
================================
CRM 同步已写入日志 (Mock)
    `.trim()
    console.log(message)
  }
}
