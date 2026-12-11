# 部署说明

应用源码在仓库的 `app/` 目录（同一份代码也打包在 `material-3-question-review-app.zip`）。

## 当前线上地址

| 位置 | 地址 | 说明 |
| --- | --- | --- |
| Vercel（已部署，生产环境） | https://baitizhan.vercel.app | Next.js 原生，`rootDirectory=app` |
| 数据库 | Supabase `baitizhan-db`（ap-southeast-1，项目 ref `yvcqbkingnxwbrspfetv`） | 表结构已建好：`users / sessions / photos / questions / reviews` |
| 项目 | https://vercel.com/shadow-b686/baitizhan | 团队 `shadow`，项目 ID `prj_eLx5qUgA1p74vpYhgte0q0jIq01I` |

自检：访问 `https://baitizhan.vercel.app/api/health`，返回 `{"ok":true,"db":true,...}` 表示数据库连通（实测已通过）。
注意预览域名（`*-shadow-b686.vercel.app`）受 Vercel 部署保护，需要登录才能访问；对外请用上面的生产域名。

## 环境变量

Vercel 项目里已配好 `DATABASE_URL`（Supabase 连接池地址）。还差这一项：

| 变量 | 说明 |
| --- | --- |
| `QIANFAN_API_KEY` | 百度千帆 API Key（`bce-v3/ALTAK-...`）。**旧 key 已在仓库历史中出现过，请先吊销再换新。** |
| `QIANFAN_PADDLEOCR_MODEL` | 可选，默认 `PaddleOCR-VL-1.5` |
| `QIANFAN_FALLBACK_OCR_MODEL` | 可选，默认 `unlimited-ocr-2` |

在 Vercel → 项目 Settings → Environment Variables 添加后，Redeploy 即生效。
没有 `QIANFAN_API_KEY` 时上传照片仍会保存，只是识别不出题目（整页作为一道题入库）。

## 表结构

已通过 Supabase migration `init_baitizhan_schema` 建好。重新建表：

```bash
cd app
DATABASE_URL='postgresql://...' npx drizzle-kit push
```

（`drizzle.config.ts` 只读环境变量，仓库里不再有任何连接串或口令。）

## 部署方式

### Vercel（当前使用）

项目已连接 GitHub 仓库 `zhouyunsheng31/-` 的 `main` 分支、根目录设为 `app`，
所以合并到 `main` 后 Vercel 会自动重新构建；也可以在 Vercel 面板手动 Redeploy。

### Cloudflare Workers（可选）

`wrangler.jsonc` + `opennextjs-cloudflare` 已就绪，`.github/workflows/deploy.yml` 里也留了对应步骤：

```bash
cd app
export DATABASE_URL='postgresql://...'
npx opennextjs-cloudflare build
export CLOUDFLARE_API_TOKEN='...'
export CLOUDFLARE_ACCOUNT_ID='...'
npx wrangler secret put DATABASE_URL
npx wrangler secret put QIANFAN_API_KEY
npx wrangler deploy
```

注意：Workers 只能连公网数据库（Supabase 连接池 + `?sslmode=require` 即可）。

## 部署过程中踩过的坑（已修）

1. **`SELF_SIGNED_CERT_IN_CHAIN`**：Supabase 连接池用私有 CA 证书，且 `pg` 会用
   `pg-connection-string` 解析 `connectionString` 并把结果覆盖到配置上（`sslmode=require`
   → `ssl: {}`），自定义的 `rejectUnauthorized` 会被丢掉。
   现在 `src/db/index.ts` 把连接串拆成 host/port/user/password/database 分别传入，
   ssl 由 `sslmode` 显式决定：`disable` → 不加密，`verify-full/verify-ca` → 完整校验，
   其他远端地址 → TLS 但跳过证书链校验。
2. **连接池 host**：Supabase 两个 pooler 域名里只有 `aws-1-ap-southeast-1` 能握手成功，
   `aws-0-…` 会返回 `tenant/user ... not found`。`DATABASE_URL` 用的是 `aws-1`。
3. **构建期需要 `DATABASE_URL`**：`src/db/index.ts` 在模块加载时校验环境变量，
   `next build` 收集路由信息时也会执行，所以构建环境必须提供（CI 里给了占位值）。
