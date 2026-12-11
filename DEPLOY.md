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

Vercel 项目里已配好 `DATABASE_URL`（Supabase 连接池地址）。已配置：

| 变量 | 说明 |
| --- | --- |
| `QIANFAN_OCR_ENGINE` | `auto`（默认）/ `chat` / `paddle`。线上设为 **`chat`**：直接走 unlimited-ocr-2 |
| `QIANFAN_API_KEY` | 已按你的要求配置为原有 key（Vercel 加密环境变量，仓库中不含明文）。**该 key 曾出现在对话与提交历史中，仍建议在控制台轮换。** |
| `QIANFAN_PADDLEOCR_MODEL` | 可选，默认 `PaddleOCR-VL-1.5` |
| `QIANFAN_FALLBACK_OCR_MODEL` | 可选，默认 `unlimited-ocr-2` |

改完在 Vercel → 项目 Settings → Environment Variables 保存后 Redeploy 生效。
没有 `QIANFAN_API_KEY` 时上传照片仍会保存，只是识别不出题目（整页作为一道题入库）。

### OCR 自检

```bash
curl "https://baitizhan.vercel.app/api/health?ocr=1"
```

实测（2026-12-11）：
```json
{"ok":true,"db":true,
 "ocr":{"configured":true,"key":"bce-v3/ALTAK…(75 chars)",
        "check":{"status":200,"ok":true,"ms":2062,"models":30,
                 "paddleModel":"PaddleOCR-VL-1.5","paddleAvailable":false,
                 "fallbackModel":"unlimited-ocr-2","fallbackAvailable":true}}}
```

含义：key 有效（HTTP 200）；当前账号未开通 `PaddleOCR-VL-1.5`，OCR 会走
`unlimited-ocr-2` 兜底模型，属预期行为。若想用版面分题（PaddleOCR 的 block bbox），
需要在千帆控制台开通 PaddleOCR-VL，然后设置 `QIANFAN_PADDLEOCR_MODEL`。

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

## OCR 引擎实测（2026-12-11）

用一张 300×80 的真实题目图片（含两道题 + 选择题选项）跑完整链路，结果：

```json
{"engine":"unlimited-ocr-2","warning":"PaddleOCR 401: invalid_model",
 "blockCount":3,
 "blocks":[{"label":"text","text":"1. Solve 2x+5=17","bbox":[18,82,511,252]},
           {"label":"text","text":"A. x=4 B. x=5 C. x=6","bbox":[62,348,615,521]},
           {"label":"text","text":"2. What is 7 times 8?","bbox":[17,642,600,833]}],
 "questionCount":2,
 "questions":[{"subject":"数学","qtype":"选择题","title":"Solve 2x+5=17 A. x=4 B. x=5 C. x=6"},
              {"subject":"综合","qtype":"解答题","title":"What is 7 times 8?"}]}
```

结论：
- **PaddleOCR-VL-1.5 对这个账号返回 401 `invalid_model`**（未开通，非 key 无效 —— 同一 key 调 `/v2/models` 是 200）。
- **unlimited-ocr-2 兜底完全可用**：识别出 3 个文字块、切成 2 道题，还返回了 normalized bbox，
  所以复习卡片上的"裁剪题目截图"功能也正常。
- 因此线上 `QIANFAN_OCR_ENGINE=chat`：直接调 unlimited-ocr-2，省掉每次上传先失败一次的往返。
  若以后开通了 PaddleOCR-VL，把该变量改成 `auto`（自动降级）或 `paddle`（强制）即可，代码无需改动。

## OCR 文本与公式渲染（2026-12-11）

- **分题分区**：`app/src/lib/ocr.ts` 的 `splitQuestions()`。规则见下：
  1. 先按模型的 `<BLOCK>label[x1,y1,x2,y2]<FORK>内容` 拿到版面块（label 为 header/footer/seal 等直接丢弃）；
  2. 块内按行拆，按**字数比例**把该块的纵向区域切成每一行的小 bbox，这样没编号的续行也能算出精确坐标；
  3. 行首命中 `第N题 / N. / N、/ N)` 就新起一题；命中「一、选择题」这类小节标题就记为题型提示；
  4. 「如图…」前的配图会先挂起（pendingImg），归给紧随其后的那道题；
  5. 全篇没有任何编号时合并成一题，避免碎成几十条；
  6. 最后按关键词打学科（数学/物理/化学/生物/英语/语文…）和题型（选择/填空/判断/解答）。
- **公式**：OCR 提示词要求输出 LaTeX（`$...$` / `$$...$$`），前端 `MathText` 组件用 KaTeX 渲染；
  列表里的标题用 `plainMath()` 压成纯文本（`\frac{a}{b}` → `(a)/(b)`），避免列表里全是 LaTeX 源码。
- 实测（三题一页，含 `f(x)=x^2-3x+2`、`x^2=9`）：识别出 4 个块、正确切成 3 题，公式带 `$...$`，题型判定为选择题/解答题。

## 分题方式变更：改为手动框选（2026-12-11）

自动分题（靠模型返回版面块 + 正则猜题号）在真实卷子上不稳定，成本也高，**已废弃**。
现在的流程：

1. 拍照 → 前端缩放到长边 ≤1600px（`compressImage`）；
2. `CropSheet` 里用手指拖出**每个题目一个框**（可多个、可删除重画、框太小自动忽略）；
3. 提交原图 + 框坐标到 `/api/upload`；
4. 服务端用 **sharp** 按框裁切（外扩 6px，缩到高 1000px）→ 每个框**单独**调 OCR；
5. 每块结果直接落库成一道题；识别失败也保留一条空记录，提示用户手动填写；
6. 结果页每道题都能**直接改文字**（`PATCH /api/questions/:id`，标题用 `makeTitle` 重新生成）。

注意点：

- `sharp` 加了 `serverExternalPackages: ["sharp"]`，否则打包后原生模块报错。
- 单张照片最多 8 个框；每框一次 OCR 调用（服务端**串行**执行，避免限流），`maxDuration = 120`。
- OCR 提示词已改为「只认印刷体、忽略手写笔迹、保留换行、公式用 LaTeX」，因为现在每张图只有一道题，不需要模型再做版面分区。

### 框选 + 裁剪 OCR 线上实测（2026-12-11）

`/api/ocr-debug`（临时，验证后已删除）实测结果：

```json
{"ms":3873,"image":{"W":300,"H":64},"crop":{"left":0,"top":0,"width":300,"height":44},
 "cropBytes":160679,"engine":"unlimited-ocr-2",
 "text":"1. Solve 2x+5=17\nA. x=4 B. x=5 C. x=6"}
```

结论：
- **sharp 0.35.6 在 Vercel Node 运行时可用**（原生模块正常加载、extract/resize/jpeg 全部成功）。
- 按框裁剪后单块 OCR 识别准确，**换行被保留**（选项和题干分属两行），正好是分题需要的样子。
- 用 SVG 造图自测会拿到空文本 —— 运行镜像里没有 CFF/TrueType 字体，`<text>` 渲染不出来。以后自测请用位图（PNG/JPEG）。
