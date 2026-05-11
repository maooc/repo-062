import type { FastifyInstance, FastifyRequest } from 'fastify'
import { UserRole } from '@prisma/client'
import { RenewalScanner } from '../services/renewal-scanner.js'
import type { JwtUserPayload } from '../types/fastify.js'

interface ScanBody {
  windowDays?: number
}

export default async function scanRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', fastify.authenticate)
  fastify.addHook('preHandler', fastify.authorize([UserRole.MANAGER, UserRole.CSM]))

  fastify.post<{ Body: ScanBody }>(
    '/',
    {
      schema: {
        tags: ['Scan'],
        summary: '触发到期扫描',
        description: '手动触发合同到期扫描，为未来 N 天内到期的合同创建续费机会。任务幂等：同一合同 + 同一扫描窗口不会重复创建机会。',
        body: {
          type: 'object',
          properties: {
            windowDays: { type: 'number', default: 30, minimum: 1, description: '扫描窗口天数，默认 30 天' },
          },
        },
        security: [{ Bearer: [] }],
        response: {
          200: {
            type: 'object',
            properties: {
              scanned: { type: 'number', description: '扫描到的到期合同数量' },
              created: { type: 'number', description: '新创建的机会数量' },
              skipped: { type: 'number', description: '跳过（已存在）的数量' },
              opportunityIds: { type: 'array', items: { type: 'string' } },
            },
          },
        },
      },
    },
    async (request: FastifyRequest<{ Body: ScanBody }>) => {
      const user = request.user as JwtUserPayload
      const { windowDays } = request.body

      const scanWindowDays = windowDays || parseInt(process.env.SCAN_WINDOW_DAYS || '30', 10)
      const scanner = new RenewalScanner(fastify.prisma, scanWindowDays)

      const result = await scanner.execute(user.userId)

      return result
    }
  )
}
