# 部署说明（Cloudflare Workers + OpenNext）

应用源码已解压到仓库的 `app/` 目录，可直接 `cd app && npm install` 开发；
同一份源码也打包在 `material-3-question-review-app.zip` 里。

## 已准备好的内容

- `app/`：完整源码（Next.js 16 App Router + Drizzle ORM + Tailwind v4）
- `app/package-lock.json`：锁定依赖版本（构建已验证通过）
- `.github/workflows/deploy.yml`：CI 构建 + 一键部署到 Cloudflare Workers
- 构建产物验证：`next build`、`opennextjs-cloudflare build` 均在本机跑通（生成 `.open-next/worker.js`）

## 你需要提供的两样东西

1. **公网可达的 PostgreSQL 连接串**（`DATABASE_URL`）。
   Workers 跑在边缘网络，连不到 `127.0.0.1`；请用 Neon / Supabase 等，
   例如 `postgresql://user:pass@xxx.neon.tech/db?sslmode=require`。
2. **重新生成的百度千帆 API Key**（`QIANFAN_API_KEY`，`bce-v3/ALTAK-...`）。
   旧 key 已在仓库历史中出现过，务必吊销后换新。

## 在 GitHub Actions 里部署（推荐）

在仓库 Settings → Secrets and variables → Actions 添加：

| Secret | 说明 |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Cloudflare API Token（权限：Workers Scripts: Edit、Account Settings: Read） |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare 账户 ID |
| `DATABASE_URL` | 公网 PostgreSQL 连接串 |
| `QIANFAN_API_KEY` | 百度千帆 Key |
| `QIANFAN_PADDLEOCR_MODEL` | 可选，默认 `PaddleOCR-VL-1.5` |
| `QIANFAN_FALLBACK_OCR_MODEL` | 可选，默认 `unlimited-ocr-2` |

然后 Actions → "Build & Deploy to Cloudflare Workers" → Run workflow。
CI 会依次执行：`npm ci` → `tsc --noEmit` → `next build` → `opennextjs-cloudflare build`
→ `drizzle-kit push`（建表）→ `wrangler deploy`（并把上面几个值注入 Worker secret）。

## 本地手动部署

```bash
cd app
npm install
export DATABASE_URL='postgresql://...'
npx drizzle-kit push --dialect=postgresql --schema=./src/db/schema.ts --url="$DATABASE_URL"
npx opennextjs-cloudflare build

export CLOUDFLARE_API_TOKEN='...'
export CLOUDFLARE_ACCOUNT_ID='...'
npx wrangler secret put DATABASE_URL
npx wrangler secret put QIANFAN_API_KEY
npx wrangler deploy
```

部署完成后访问 `https://baitizhan.<你的子域>.workers.dev`，`/api/health` 返回
`{"ok":true}` 表示数据库连通正常。
