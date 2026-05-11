import fp from 'fastify-plugin'
import type { FastifyInstance } from 'fastify'

export default fp(async (fastify: FastifyInstance) => {
  await fastify.register(import('@fastify/swagger'), {
    swagger: {
      info: {
        title: '客户续费与流失预警系统 API',
        description: 'MVP 后端 - 合同到期扫描、续费机会管理、CSM 跟进闭环',
        version: '1.0.0',
      },
      host: `localhost:${process.env.PORT || 3000}`,
      schemes: ['http'],
      consumes: ['application/json'],
      produces: ['application/json'],
      securityDefinitions: {
        Bearer: {
          type: 'apiKey',
          name: 'Authorization',
          in: 'header',
          description: '格式: Bearer <token>',
        },
      },
      security: [{ Bearer: [] }],
      tags: [
        { name: 'Auth', description: '认证相关' },
        { name: 'Customers', description: '客户管理' },
        { name: 'Contracts', description: '合同管理' },
        { name: 'Opportunities', description: '续费机会管理' },
        { name: 'Scan', description: '到期扫描' },
        { name: 'FollowUp', description: '跟进记录' },
        { name: 'Stats', description: '统计数据' },
        { name: 'Audit', description: '审计日志' },
        { name: 'Health', description: '健康检查' },
      ],
    },
  })

  await fastify.register(import('@fastify/swagger-ui'), {
    routePrefix: '/docs',
    uiConfig: {
      docExpansion: 'list',
      deepLinking: true,
    },
    staticCSP: true,
  })
}, { name: 'swagger' })
