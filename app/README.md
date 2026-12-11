# 百题斩

拍照上传错题 → 百度千帆 OCR 识别并分题 → 按艾宾浩斯遗忘曲线（第 1/2/4/7/15/30 天）自动编排复习。
UI 采用 Material 3 Expressive（动态取色 8 套主题 + 深浅色、形状形变、弹性动效、波浪进度条）。

## 技术栈
Next.js (App Router) · PostgreSQL + Drizzle ORM · Tailwind CSS v4 · @material/material-color-utilities

## 环境变量
| 名称 | 说明 |
| --- | --- |
| `DATABASE_URL` | PostgreSQL 连接串 |
| `QIANFAN_API_KEY` | 百度千帆 API Key（`bce-v3/ALTAK-…`） |
| `QIANFAN_PADDLEOCR_MODEL` | PaddleOCR-VL 模型名，默认 `PaddleOCR-VL-1.5` |
| `QIANFAN_FALLBACK_OCR_MODEL` | PaddleOCR 不可用时的兜底 OCR 模型，默认 `unlimited-ocr-2` |

## 本地运行
```bash
npm install
npx drizzle-kit push
npm run dev
```

## 部署到 Cloudflare Workers（OpenNext）
```bash
npx opennextjs-cloudflare build
npx wrangler secret put DATABASE_URL        # 需要一个公网可达的 PostgreSQL（Neon / Supabase 等）
npx wrangler secret put QIANFAN_API_KEY
npx wrangler deploy
```
