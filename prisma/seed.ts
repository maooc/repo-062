import { PrismaClient, UserRole, ContractStatus } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

const SALT_ROUNDS = 10
const DEFAULT_PASSWORD = 'password123'

async function main() {
  console.log('🌱 开始初始化 Seed 数据...')

  const hashedPassword = await bcrypt.hash(DEFAULT_PASSWORD, SALT_ROUNDS)

  console.log('👤 创建用户...')

  const manager = await prisma.user.upsert({
    where: { email: 'manager@example.com' },
    update: {},
    create: {
      email: 'manager@example.com',
      name: '张经理',
      password: hashedPassword,
      role: UserRole.MANAGER,
    },
  })
  console.log(`  - Manager: ${manager.email} (password: ${DEFAULT_PASSWORD})`)

  const csm1 = await prisma.user.upsert({
    where: { email: 'csm1@example.com' },
    update: {},
    create: {
      email: 'csm1@example.com',
      name: '李明 CSM',
      password: hashedPassword,
      role: UserRole.CSM,
    },
  })
  console.log(`  - CSM 1: ${csm1.email} (password: ${DEFAULT_PASSWORD})`)

  const csm2 = await prisma.user.upsert({
    where: { email: 'csm2@example.com' },
    update: {},
    create: {
      email: 'csm2@example.com',
      name: '王芳 CSM',
      password: hashedPassword,
      role: UserRole.CSM,
    },
  })
  console.log(`  - CSM 2: ${csm2.email} (password: ${DEFAULT_PASSWORD})`)

  console.log('\n🏢 创建客户...')

  const today = new Date()

  const customer1 = await prisma.customer.upsert({
    where: { id: 'cust-001-techcorp' },
    update: {},
    create: {
      id: 'cust-001-techcorp',
      name: '科技创新有限公司',
      industry: 'Software',
      contactName: '陈总',
      contactEmail: 'chen@techcorp.com',
      contactPhone: '13800138001',
      csmId: csm1.id,
      lowUsage: false,
      paymentDelay: false,
      complaint: false,
    },
  })
  console.log(`  - ${customer1.name} (CSM: ${csm1.name})`)

  const customer2 = await prisma.customer.upsert({
    where: { id: 'cust-002-cloudgroup' },
    update: {},
    create: {
      id: 'cust-002-cloudgroup',
      name: '云服务集团',
      industry: 'Cloud Services',
      contactName: '刘总',
      contactEmail: 'liu@cloudgroup.com',
      contactPhone: '13800138002',
      csmId: csm1.id,
      lowUsage: true,
      paymentDelay: false,
      complaint: false,
    },
  })
  console.log(`  - ${customer2.name} (CSM: ${csm1.name}) [风险: low_usage]`)

  const customer3 = await prisma.customer.upsert({
    where: { id: 'cust-003-datatech' },
    update: {},
    create: {
      id: 'cust-003-datatech',
      name: '数据科技股份',
      industry: 'Data Analytics',
      contactName: '赵总',
      contactEmail: 'zhao@datatech.com',
      contactPhone: '13800138003',
      csmId: csm2.id,
      lowUsage: false,
      paymentDelay: true,
      complaint: true,
    },
  })
  console.log(`  - ${customer3.name} (CSM: ${csm2.name}) [风险: payment_delay, complaint]`)

  const customer4 = await prisma.customer.upsert({
    where: { id: 'cust-004-test' },
    update: {},
    create: {
      id: 'cust-004-test',
      name: '验收测试专用客户',
      industry: 'Testing',
      contactName: '测试专员',
      contactEmail: 'test@acme.com',
      contactPhone: '13800138999',
      csmId: csm1.id,
      lowUsage: false,
      paymentDelay: false,
      complaint: false,
    },
  })
  console.log(`  - ${customer4.name} (CSM: ${csm1.name}) [验收测试专用]`)

  console.log('\n📄 创建合同...')

  const tenDaysLater = new Date(today)
  tenDaysLater.setDate(today.getDate() + 10)

  const fifteenDaysLater = new Date(today)
  fifteenDaysLater.setDate(today.getDate() + 15)

  const twentyDaysLater = new Date(today)
  twentyDaysLater.setDate(today.getDate() + 20)

  const fortyFiveDaysLater = new Date(today)
  fortyFiveDaysLater.setDate(today.getDate() + 45)

  const oneYearAgo = new Date(today)
  oneYearAgo.setFullYear(today.getFullYear() - 1)

  const contractsData = [
    {
      contractNumber: 'CONTRACT-EXPIRING-10DAYS',
      customerId: customer4.id,
      startDate: oneYearAgo,
      endDate: tenDaysLater,
      value: '50000.00',
      status: ContractStatus.ACTIVE,
      description: '验收测试用：10天后到期（30天窗口内）',
    },
    {
      contractNumber: 'CONTRACT-EXPIRING-20DAYS',
      customerId: customer1.id,
      startDate: oneYearAgo,
      endDate: twentyDaysLater,
      value: '120000.00',
      status: ContractStatus.ACTIVE,
      description: '20天后到期',
    },
    {
      contractNumber: 'CONTRACT-EXPIRING-45DAYS',
      customerId: customer2.id,
      startDate: oneYearAgo,
      endDate: fortyFiveDaysLater,
      value: '80000.00',
      status: ContractStatus.ACTIVE,
      description: '45天后到期（30天窗口外）',
    },
    {
      contractNumber: 'CONTRACT-ACTIVE-LONG',
      customerId: customer3.id,
      startDate: today,
      endDate: new Date(today.getFullYear() + 1, today.getMonth(), today.getDate()),
      value: '200000.00',
      status: ContractStatus.ACTIVE,
      description: '长期有效合同',
    },
  ]

  for (const cd of contractsData) {
    const contract = await prisma.contract.upsert({
      where: { contractNumber: cd.contractNumber },
      update: {},
      create: {
        customerId: cd.customerId,
        contractNumber: cd.contractNumber,
        startDate: cd.startDate,
        endDate: cd.endDate,
        value: cd.value,
        status: cd.status,
      },
    })
    const daysLeft = Math.ceil((cd.endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
    console.log(
      `  - ${contract.contractNumber}: ${cd.description} (到期: ${daysLeft}天后, 金额: ${cd.value})`
    )
  }

  console.log('\n✅ Seed 数据初始化完成！')
  console.log('\n📋 验收测试提示:')
  console.log(`   1. 登录账号: csm1@example.com / ${DEFAULT_PASSWORD}`)
  console.log(`   2. "验收测试专用客户" 有一份 10 天后到期的合同 (CONTRACT-EXPIRING-10DAYS)`)
  console.log(`   3. 触发扫描后会为该合同创建续费机会`)
  console.log(`   4. 重复触发扫描不会重复创建机会（幂等性）`)
  console.log(`\n📚 Swagger 文档: http://localhost:3000/docs`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
