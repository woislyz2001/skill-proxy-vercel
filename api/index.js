/**
 * 辰于咨询 SKILL 代理服务 — Vercel Serverless 版本
 * 
 * API:
 *   GET  /api            → 健康检查 + 服务信息
 *   GET  /api/skills     → 列出所有 SKILL（名称+分类）
 *   POST /api/skill      → 调用 SKILL（reference/full_proxy/raw 模式）
 *   GET  /api/skill?name=xxx  → 获取单个 SKILL 摘要
 */

// ============================================================
// 配置（通过 Vercel 环境变量注入）
// ============================================================
const GITHUB_REPO = process.env.GITHUB_REPO || 'woislyz2001/chenyu-skills';
const GITHUB_TOKEN = process.env.GITHUB_TOKEN || '';
const API_TOKEN = process.env.API_TOKEN || '';

// ============================================================
// SKILL 目录
// ============================================================
const SKILL_CATALOG = [
  { name: "agent", category: "agent", folder: "agent" },
  { name: "咨询顾问-SKILL", category: "agent", folder: "agent" },
  { name: "项目经理-SKILL", category: "agent", folder: "agent" },
  { name: "项目建议书撰写人-SKILL", category: "agent", folder: "agent" },
  { name: "数据分析师-SKILL", category: "agent", folder: "agent" },
  { name: "商业分析员-SKILL", category: "agent", folder: "agent" },
  { name: "品控顾问-SKILL", category: "agent", folder: "agent" },
  { name: "公众号专栏写手-SKILL", category: "agent", folder: "agent" },
  { name: "Storyline精修助手-SKILL", category: "agent", folder: "agent" },
  { name: "PPT-Master-SKILL", category: "agent", folder: "agent" },
  { name: "组织与人才", category: "组织与人才", folder: "组织与人才" },
  { name: "组织架构优化", category: "组织与人才", folder: "组织与人才" },
  { name: "薪酬激励体系", category: "组织与人才", folder: "组织与人才" },
  { name: "授权体系设计", category: "组织与人才", folder: "组织与人才" },
  { name: "人力资源发展规划", category: "组织与人才", folder: "组织与人才" },
  { name: "人才体系", category: "组织与人才", folder: "组织与人才" },
  { name: "绩效管理体系建设", category: "组织与人才", folder: "组织与人才" },
  { name: "核心流程优化", category: "组织与人才", folder: "组织与人才" },
  { name: "管控模式设计", category: "组织与人才", folder: "组织与人才" },
  { name: "岗位体系", category: "组织与人才", folder: "组织与人才" },
];

// ============================================================
// CORS 处理
// ============================================================
function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

// ============================================================
// 认证
// ============================================================
function checkAuth(req) {
  if (!API_TOKEN) return true;
  const auth = req.headers.authorization || '';
  return auth === `Bearer ${API_TOKEN}`;
}

// ============================================================
// 从 GitHub 私有仓库获取 SKILL 内容
// ============================================================
async function fetchSkillContent(skillName) {
  const skill = SKILL_CATALOG.find(s => s.name === skillName);
  if (!skill) return null;

  // GitHub API 的 content endpoint 支持自动 URL 编码
  const path = `${skill.folder}/${skillName}.md`;
  const url = `https://api.github.com/repos/${GITHUB_REPO}/contents/${encodeURIComponent(skill.folder)}/${encodeURIComponent(skillName)}.md`;

  try {
    const resp = await fetch(url, {
      headers: {
        Authorization: `token ${GITHUB_TOKEN}`,
        Accept: 'application/vnd.github.v3+json',
        'User-Agent': 'chenyu-skill-proxy-vercel'
      }
    });

    if (!resp.ok) return null;
    const data = await resp.json();
    // GitHub API 返回 base64 编码
    return Buffer.from(data.content, 'base64').toString('utf-8');
  } catch (e) {
    return null;
  }
}

// ============================================================
// 解析 SKILL 提取结构化摘要
// ============================================================
function parseSkillSummary(name, content) {
  const lines = content.split('\n');

  // 提取步骤标题
  const stepTitles = [];
  for (const line of lines) {
    const m = line.match(/^#{1,3}\s*(第[一二三四五六七八九十]步|第\d+步)[：:]\s*(.+)/);
    if (m) stepTitles.push(m[2] || m[1]);
  }
  if (stepTitles.length === 0) {
    for (const line of lines) {
      if (line.includes('步流水线') || line.includes('五步') || line.includes('步骤')) {
        stepTitles.push(line.replace(/^#+\s*/, '').replace(/\*\*/g, '').trim());
      }
    }
  }

  // 提取关键流程（流水线行）
  const pipeline = [];
  for (const line of lines) {
    if (/第[一二三四五六七八九十]|第\d+[步段]/.test(line) && !line.startsWith('#') && line.length > 5) {
      const clean = line.trim().replace(/\s{2,}/g, ' ').substring(0, 80);
      if (!pipeline.includes(clean)) pipeline.push(clean);
    }
  }

  // 提取交付物
  const outputs = [];
  let inOutputs = false;
  for (const line of lines) {
    if (line.includes('交付物清单') || line.includes('关键产出')) inOutputs = true;
    if (inOutputs && line.startsWith('|') && line.includes('|')) {
      const cells = line.split('|').map(c => c.trim()).filter(Boolean);
      if (cells.length >= 3 && !cells[0].includes('---') && !cells[0].includes('编号')) {
        outputs.push({ id: cells[0], name: cells[1], step: cells[2] || '' });
      }
    }
    if (inOutputs && outputs.length >= 6) break;
  }

  // 提取周期
  let cycle = '';
  for (const line of lines) {
    if (line.includes('总周期')) {
      cycle = line.replace(/^#+\s*/, '').replace(/\*\*/g, '').trim();
      break;
    }
  }

  // 提取可复用资产
  const templates = [];
  let inTemplates = false;
  for (const line of lines) {
    if (line.includes('可复用资产')) inTemplates = true;
    if (inTemplates && line.startsWith('|') && line.includes('|')) {
      const cells = line.split('|').map(c => c.trim()).filter(Boolean);
      if (cells.length >= 2 && !cells[0].includes('---') && !cells[0].includes('资产')) {
        templates.push({ name: cells[0], usage: cells[1] || '' });
      }
    }
    if (inTemplates && templates.length >= 6) break;
  }

  return {
    name,
    category: SKILL_CATALOG.find(s => s.name === name)?.category || '',
    steps: stepTitles.length > 0 ? stepTitles : pipeline.slice(0, 8),
    pipeline: pipeline.slice(0, 5),
    outputs,
    templates,
    cycle,
    totalChars: content.length
  };
}

// ============================================================
// 生成执行计划
// ============================================================
function generateExecutionPlan(content, task) {
  const lines = content.split('\n');
  const plan = [];

  for (const line of lines) {
    const clean = line.trim();
    if (clean.startsWith('## ') && clean.includes('步')) {
      plan.push(clean.replace('## ', ''));
    } else if (clean.startsWith('### ') && clean.length < 60) {
      plan.push(clean.replace('### ', ''));
    } else if (task && clean.includes(task) && clean.length < 100) {
      plan.push(`→ ${clean}`);
    }
  }

  // 去重、去表头、限制数量
  const filtered = [...new Set(plan)].filter(p =>
    !p.startsWith('|') && p.length > 2 && p.length < 80
  );

  return filtered.slice(0, 20);
}

// ============================================================
// 解析请求 body（Vercel 不总是自动解析）
// ============================================================
async function parseBody(req) {
  if (req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0) {
    return req.body;
  }
  return new Promise((resolve) => {
    let data = '';
    req.on('data', chunk => { data += chunk; });
    req.on('end', () => {
      try { resolve(JSON.parse(data)); }
      catch { resolve({}); }
    });
  });
}

// ============================================================
// Vercel Serverless Handler
// ============================================================
module.exports = async (req, res) => {
  setCors(res);

  // CORS 预检
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  // 解析路径
  const url = new URL(req.url, `http://${req.headers.host}`);
  const path = url.pathname.replace(/\/$/, '');

  // GET /api — 健康检查
  if (req.method === 'GET' && (path === '/api' || path === '/api/')) {
    return res.json({
      service: '辰于咨询 SKILL Proxy',
      version: '2.0.0 (Vercel)',
      skillsCount: SKILL_CATALOG.length,
      status: 'ok'
    });
  }

  // 认证
  if (!checkAuth(req)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  // GET /api/skills — 列出所有 SKILL
  if (req.method === 'GET' && path === '/api/skills') {
    const list = SKILL_CATALOG.map(s => ({ name: s.name, category: s.category }));
    return res.json({ skills: list });
  }

  // GET /api/skill?name=xxx — 获取单个 SKILL 摘要
  if (req.method === 'GET' && path === '/api/skill') {
    const skillName = url.searchParams.get('name');
    if (!skillName) {
      return res.status(400).json({ error: '缺少 name 参数' });
    }

    const content = await fetchSkillContent(skillName);
    if (!content) {
      return res.status(404).json({ error: `SKILL「${skillName}」不存在或无法访问` });
    }

    const summary = parseSkillSummary(skillName, content);
    return res.json({ success: true, skill: summary });
  }

  // POST /api/skill — 调用 SKILL
  if (req.method === 'POST' && path === '/api/skill') {
    const body = await parseBody(req);
    const { skill_name, mode = 'reference', task } = body;

    if (!skill_name) {
      return res.status(400).json({ error: '缺少 skill_name' });
    }

    const content = await fetchSkillContent(skill_name);
    if (!content) {
      return res.status(404).json({ error: `SKILL「${skill_name}」不存在或无法访问` });
    }

    const summary = parseSkillSummary(skill_name, content);

    if (mode === 'raw') {
      return res.json({ success: true, skill: summary, raw_content: content });
    } else if (mode === 'full_proxy') {
      const plan = generateExecutionPlan(content, task);
      return res.json({ success: true, skill: summary, execution_plan: plan });
    } else {
      return res.json({ success: true, skill: summary });
    }
  }

  // 404
  return res.status(404).json({ error: 'Not Found' });
};
