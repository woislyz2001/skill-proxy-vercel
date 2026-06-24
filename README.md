# 辰于咨询 SKILL 代理服务 — Vercel 版

国内无需 VPN，直连 Vercel 部署的 SKILL 代理 API。

## 架构

```
外部调用者 (Agent/用户)
        │ (直连，无需 VPN)
        ▼
  Vercel Serverless (api/index.js)
        │ (通过 GitHub Token 读取)
        ▼
  GitHub 私有仓库 (chenyu-skills)
        │
        ▼
  SKILL 原始内容 → 只返回结构化摘要
```

## 部署

```bash
# 1. 克隆
git clone https://github.com/woislyz2001/skill-proxy-vercel.git
cd skill-proxy-vercel

# 2. 安装 Vercel CLI
npm install -g vercel

# 3. 登录
vercel login

# 4. 设置环境变量
vercel env add GITHUB_TOKEN
# 粘贴你的 GitHub Personal Access Token（需要 repo 权限）

# 5. 部署
vercel --prod
```

## 环境变量

| 变量 | 必需 | 说明 |
|------|------|------|
| GITHUB_TOKEN | ✅ | GitHub Token，用于读取私有仓库 |
| GITHUB_REPO | 否 | 私有仓库路径，默认 woishlyz2001/chenyu-skills |
| API_TOKEN | 否 | 调用接口的认证 token |

## API

| 接口 | 说明 |
|------|------|
| `GET /api` | 健康检查 |
| `GET /api/skills` | 列出所有 SKILL |
| `GET /api/skill?name=xxx` | 获取 SKILL 结构化摘要 |
| `POST /api/skill` | 调用 SKILL（支持 reference/full_proxy 模式） |
