# 客户续费与流失预警系统 (MVP)

基于 **Node.js 20 + Fastify + Prisma + PostgreSQL** 的客户续费与流失预警系统最小可行产品。

---

## 快速启动（Docker 单文件）

### 前置条件

确保本地已安装 Docker。

### 构建镜像

```bash
docker build -t renewal-alert-system .
```

### 运行容器

```bash
docker run -d -p 18062:3000 --name docker-question-062 renewal-alert-system
```

### 验证服务

启动后，容器会自动完成：
- PostgreSQL 数据库初始化
- 数据库迁移
- Seed 数据填充
- 启动 Web 服务

访问:
- **健康检查**: http://127.0.0.1:18062/api/health
- **Swagger 文档**: http://127.0.0.1:18062/docs

---

## 验收流程（服务启动后执行）

### 登录获取 Token

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "csm1@example.com",
    "password": "password123"
  }'
```

**保存返回的 token**:
```bash
TOKEN="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
```

### 查看即将到期的合同

```bash
curl "http://localhost:3000/api/contracts?expiringSoon=true" \
  -H "Authorization: Bearer $TOKEN"
```

应该能看到 2 个 30 天内到期的合同。

### 触发第一次到期扫描

```bash
curl -X POST http://localhost:3000/api/scan \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "windowDays": 30 }'
```

**预期输出**:
```json
{
  "scanned": 2,
  "created": 2,
  "skipped": 0,
  "opportunityIds": ["...", "..."]
}
```

### 验证幂等性：重复触发扫描

```bash
curl -X POST http://localhost:3000/api/scan \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "windowDays": 30 }'
```

**预期输出**（不会重复创建）:
```json
{
  "scanned": 2,
  "created": 0,
  "skipped": 2,
  "opportunityIds": []
}
```

### 查看生成的续费机会

```bash
curl http://localhost:3000/api/opportunities \
  -H "Authorization: Bearer $TOKEN"
```

### 为某个机会添加跟进记录

```bash
curl http://localhost:3000/api/opportunities -H "Authorization: Bearer $TOKEN"

OPPORTUNITY_ID="xxx"

curl -X POST http://localhost:3000/api/follow-up \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "opportunityId": "'$OPPORTUNITY_ID'",
    "content": "已电话联系客户，客户表示有续约意向，下周安排产品演示。"
  }'
```

### 将机会标记为 Renewed

```bash
curl -X PATCH "http://localhost:3000/api/opportunities/$OPPORTUNITY_ID/status" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "status": "RENEWED" }'
```

### 查看统计数据

```bash
curl http://localhost:3000/api/stats \
  -H "Authorization: Bearer $TOKEN"
```

---

## API 概览（13 个接口）

| # | 方法 | 路径 | 描述 |
|---|------|------|------|
| 1 | POST | `/api/auth/login` | 登录获取 JWT Token |
| 2 | GET | `/api/customers` | 客户列表（CSM 只看自己负责的） |
| 3 | POST | `/api/customers` | 创建客户 |
| 4 | GET | `/api/contracts` | 合同列表（支持 expiringSoon 筛选） |
| 5 | POST | `/api/contracts` | 创建合同 |
| 6 | POST | `/api/scan` | 触发到期扫描（幂等） |
| 7 | GET | `/api/opportunities` | 续费机会列表 |
| 8 | GET | `/api/opportunities/:id` | 机会详情（含跟进记录） |
| 9 | POST | `/api/follow-up` | 添加跟进记录 |
| 10 | PATCH | `/api/opportunities/:id/status` | 更新机会状态 |
| 11 | GET | `/api/stats` | 简单统计 |
| 12 | GET | `/api/audit` | 审计列表（仅 MANAGER） |
| 13 | GET | `/api/health` | 健康检查 |

---

## Seed 测试数据

**用户账号**:

| 类型 | 账号 | 角色 | 密码 |
|------|------|------|------|
| 用户 | `manager@example.com` | MANAGER | `password123` |
| 用户 | `csm1@example.com` | CSM | `password123` |
| 用户 | `csm2@example.com` | CSM | `password123` |

**测试客户与合同**:

| 客户 | 负责 CSM | 到期合同 |
|------|----------|----------|
| 验收测试专用客户 | csm1 | 10天后到期（用于验收测试） |
| 科技创新有限公司 | csm1 | 20天后到期 |
| 云服务集团 | csm1 | 45天后到期（窗口外） |
| 数据科技股份 | csm2 | 365天后到期 |

---

## 项目结构

```
062_customer-renewal-churn-alert-system/
├── prisma/
│   ├── migrations/
│   │   └── 20260502000000_init/
│   │       └── migration.sql    # 已预置的迁移 SQL
│   ├── schema.prisma             # 6 张表的数据模型
│   └── seed.ts                   # 测试数据脚本
├── src/
│   ├── plugins/
│   │   ├── prisma.ts             # Prisma Client 插件
│   │   ├── jwt-auth.ts           # JWT 认证
│   │   └── swagger.ts            # Swagger 文档
│   ├── routes/                   # 13 个 API 路由
│   ├── services/
│   │   ├── renewal-scanner.ts    # 幂等扫描核心逻辑
│   │   ├── audit-service.ts
│   │   └── mock-notifier.ts      # Mock 通知
│   ├── types/
│   └── server.ts
├── .env.example
├── .gitignore
├── Dockerfile
├── entrypoint.sh
├── package.json
└── tsconfig.json
```

---

## 常用命令速查

```bash
# 构建镜像
docker build -t renewal-alert-system .

# 运行容器
docker run -d -p 3000:3000 --name renewal-alert-app renewal-alert-system

# 查看容器日志
docker logs renewal-alert-app

# 进入容器
docker exec -it renewal-alert-app bash

# 停止并删除容器
docker stop renewal-alert-app
docker rm renewal-alert-app

# 验证 git status
docker exec renewal-alert-app git status --short
```
