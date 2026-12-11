import type { Bbox } from "@/db/schema";

export type Block = { label: string; text: string; bbox: Bbox };
export type ParsedQuestion = {
  idx: number;
  subject: string;
  qtype: string;
  title: string;
  content: string;
  bbox: Bbox | null;
};
export type OcrResult = {
  engine: string;
  blocks: Block[];
  questions: ParsedQuestion[];
  warning?: string;
};

const BASE = "https://qianfan.baidubce.com/v2";

// 记住 PaddleOCR-VL 当前账号是否可用，避免每次上传都先失败一次
let paddleDisabledUntil = 0;

function clamp(n: number) {
  return Math.max(0, Math.min(1000, Math.round(n)));
}

/* ---------------------------- 引擎 1: PaddleOCR-VL ---------------------------- */

type PaddleBlock = {
  block_label?: string;
  block_content?: string;
  block_bbox?: number[];
};

async function runPaddleOcr(base64: string, key: string, model: string) {
  const res = await fetch(`${BASE}/ocr/paddleocr`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      file: base64,
      fileType: 1,
      visualize: false,
      useLayoutDetection: true,
      useDocOrientationClassify: false,
      useDocUnwarping: false,
      useChartRecognition: false,
    }),
    signal: AbortSignal.timeout(110_000),
  });
  const text = await res.text();
  if (!res.ok) {
    if (res.status === 401 || res.status === 403 || res.status === 404) {
      paddleDisabledUntil = Date.now() + 10 * 60_000;
    }
    throw new Error(`PaddleOCR ${res.status}: ${text.slice(0, 200)}`);
  }
  const json = JSON.parse(text);
  const pages =
    json?.result?.layoutParsingResults ?? json?.layoutParsingResults ?? [];
  const blocks: Block[] = [];
  for (const p of pages) {
    const pr = p?.prunedResult ?? p?.pruned_result ?? {};
    const w = Number(pr.width) || 1000;
    const h = Number(pr.height) || 1000;
    const list: PaddleBlock[] = pr.parsing_res_list ?? [];
    for (const b of list) {
      const bb = b.block_bbox;
      if (!bb || bb.length < 4) continue;
      blocks.push({
        label: String(b.block_label ?? "text"),
        text: String(b.block_content ?? "").trim(),
        bbox: [
          clamp((bb[0] / w) * 1000),
          clamp((bb[1] / h) * 1000),
          clamp((bb[2] / w) * 1000),
          clamp((bb[3] / h) * 1000),
        ],
      });
    }
  }
  if (!blocks.length) throw new Error("PaddleOCR 没有返回版面分区");
  return blocks;
}

/* ------------------------- 引擎 2: 千帆多模态 OCR 兜底 ------------------------ */

async function runChatOcr(
  base64: string,
  mime: string,
  key: string,
  model: string,
) {
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: [
                "OCR：把这张图里的**印刷**文字识别成 Markdown，原样输出，不要总结、不要补全、不要解题。",
                "公式一律用 LaTeX：行内用 $...$，独立成行用 $$...$$（上下标、分数、根号、三角函数、向量、矩阵都要转成 LaTeX，不要写成纯文本）。",
                "行内换行照原图保留，不要合并成一行；选项 A./B./C./D. 各自单独一行。",
                "**忽略手写笔迹**：学生手写的答案、草稿、打勾、圈画、涂改一律不要输出。只认印刷体。",
                "如果整张图只有手写内容，就直接输出一个空行，不要编造。",
                "不要输出解释，不要用 ``` 代码块包裹。",
              ].join("\n"),
            },
            {
              type: "image_url",
              image_url: { url: `data:${mime};base64,${base64}` },
            },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(110_000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`OCR ${res.status}: ${text.slice(0, 200)}`);
  const json = JSON.parse(text);
  const content: string = json?.choices?.[0]?.message?.content ?? "";
  return parseBlockMarkup(content);
}

/** 解析 `<BLOCK>label[x1, y1, x2, y2]<FORK>内容` 格式；退化为整段 markdown */
export function parseBlockMarkup(content: string): Block[] {
  const blocks: Block[] = [];
  const parts = content.split("<BLOCK>").slice(1);
  for (const part of parts) {
    const m = part.match(
      /^\s*([a-zA-Z_]+)\s*\[\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\]\s*<FORK>([\s\S]*)$/,
    );
    if (!m) continue;
    blocks.push({
      label: m[1],
      text: m[6].replace(/<\/?PAGE>/g, "").trim(),
      bbox: [clamp(+m[2]), clamp(+m[3]), clamp(+m[4]), clamp(+m[5])],
    });
  }
  if (!blocks.length) {
    const plain = content.replace(/<[^>]+>/g, "").trim();
    if (plain) blocks.push({ label: "text", text: plain, bbox: [0, 0, 1000, 1000] });
  }
  return blocks;
}

/* -------------------------------- 分类与裁剪 -------------------------------- */

const QUESTION_START =
  /^\s*(?:第\s*\d{1,3}\s*题|【?例\s*\d{1,3}】?|\d{1,3}\s*[\.．、](?!\d)|\d{1,3}\s*[\)）])\s*/;

/** 列表标题用：把 LaTeX 压成可读纯文本（列表里不渲染公式，只要认得出是哪道题） */
export function plainMath(input: string): string {
  let t = input;
  t = t.replace(/\$\$([\s\S]*?)\$\$/g, " $1 ");
  t = t.replace(/\\\(([\s\S]*?)\\\)/g, " $1 ");
  t = t.replace(/\\\[([\s\S]*?)\\\]/g, " $1 ");
  t = t.replace(/\$([^$\n]{1,200})\$/g, " $1 ");
  t = t
    .replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "($1)/($2)")
    .replace(/\\sqrt\s*\{([^{}]*)\}/g, "√($1)")
    .replace(/\\times/g, "×")
    .replace(/\\div/g, "÷")
    .replace(/\\cdot/g, "·")
    .replace(/\\pi/g, "π")
    .replace(/\\leq?/g, "≤")
    .replace(/\\geq?/g, "≥")
    .replace(/\\neq/g, "≠")
    .replace(/\\left|\\right/g, "")
    .replace(/\\[a-zA-Z]+/g, "")
    .replace(/[{}]/g, "")
    .replace(/\^\s*\{?([^\s^}]+)\}?/g, "^$1")
    .replace(/\s+/g, " ")
    .trim();
  return t;
}

/** 题干 → 卡片标题（去编号、压 LaTeX、截断） */
export function makeTitle(content: string): string {
  return plainMath(content.replace(QUESTION_START, "")).replace(/\s+/g, " ").slice(0, 60);
}

export function classifyType(text: string): string {
  const t = text;
  // 多行里出现 A./B./C./D. 选项
  if (/(^|\n)\s*[A-D]\s*[\.．、:：\)）]\s*\S/.test(t) && /(^|\n)\s*B\s*[\.．、:：\)）]/.test(t))
    return "选择题";
  if (/(^|\s)\(?[①②③]\)?/.test(t) && /填|____|＿|_{3,}/.test(t)) return "填空题";
  if (/_{2,}|＿{2,}|\\underline|（\s{2,}）|\(\s{2,}\)|填空/.test(t)) return "填空题";
  if (/判断|对错|正确的(打|画)|[√×✓✗]|\(\s*[√×]\s*\)/.test(t)) return "判断题";
  if (/解[:：]|证明|求证|计算|求[:：]?\S|试求|写出|说明理由|分析|简述|为什么/.test(t))
    return "解答题";
  return "解答题";
}

const SUBJECTS: [string, RegExp][] = [
  [
    "物理",
    /牛顿|速度|加速度|电阻|电流|电压|电路|磁场|电场|焦耳|瓦特|功率|压强|浮力|密度|动能|势能|光的|折射|凸透镜|欧姆|\bm\/s\b|\bkg\b|重力|摩擦力/,
  ],
  [
    "化学",
    /化学|方程式|溶液|反应物|生成物|离子|元素|原子|分子|硫酸|盐酸|硝酸|碱性|酸性|氢氧化|氧化|还原|mol|H_?2O|CO_?2|NaOH|HCl|沉淀|催化/,
  ],
  [
    "生物",
    /细胞|基因|染色体|光合作用|呼吸作用|生态|遗传|蛋白质|酶|DNA|生物|种群|进化/,
  ],
  [
    "数学",
    /函数|方程|不等式|三角形|圆|角|线段|坐标|概率|\\frac|\\sqrt|\\sin|\\cos|sin|cos|tan|数列|集合|导数|积分|向量|平行|垂直|求证|面积|周长|\$|[xyz]\s*[=<>+\-]|\d\s*[+\-×÷*/=]\s*\d/,
  ],
  [
    "历史",
    /朝|战争|革命|条约|王朝|史实|皇帝|改革|运动|公元|历史/,
  ],
  ["地理", /气候|地形|经纬|纬度|经度|降水|河流|人口|地图|板块|季风/],
  ["政治", /宪法|法律|公民|权利|义务|社会主义|民主|政府|道德|价值观/],
];

export function classifySubject(text: string): string {
  const letters = (text.match(/[A-Za-z]/g) ?? []).length;
  const han = (text.match(/[\u4e00-\u9fa5]/g) ?? []).length;
  if (letters > 40 && letters > han * 3) return "英语";
  let best = "综合";
  let bestScore = 0;
  for (const [name, re] of SUBJECTS) {
    const g = new RegExp(re.source, "g");
    const score = (text.match(g) ?? []).length;
    if (score > bestScore) {
      best = name;
      bestScore = score;
    }
  }
  if (bestScore === 0 && han > 20) return "语文";
  return best;
}

/**
 * 把用户手指框出的区域换算成归一化 [0,1000] 坐标。
 * 宽高不足原图 1% 的按 1% 处理，避免整页缩略图被拉伸。
 */
export function normalizeBox(
  box: [number, number, number, number],
  imgW: number,
  imgH: number,
): Bbox {
  const [x1, y1, x2, y2] = [
    Math.min(box[0], box[2]),
    Math.min(box[1], box[3]),
    Math.max(box[0], box[2]),
    Math.max(box[1], box[3]),
  ];
  const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
  const l = clamp01(x1 / imgW);
  const t = clamp01(y1 / imgH);
  const r = Math.max(l + 0.01, clamp01(x2 / imgW));
  const b = Math.max(t + 0.01, clamp01(y2 / imgH));
  return [clamp(l * 1000), clamp(t * 1000), clamp(r * 1000), clamp(b * 1000)];
}

/** 一组框选区域切出的题目文本 → 结构化题目（不再做智能分题） */
export function buildQuestions(
  crops: { text: string; bbox: Bbox | null }[],
): ParsedQuestion[] {
  const out: ParsedQuestion[] = [];
  for (const c of crops) {
    const content = c.text.trim();
    if (!content) continue;
    out.push({
      idx: out.length,
      subject: classifySubject(content),
      qtype: classifyType(content),
      title: makeTitle(content) || content.slice(0, 24),
      content,
      bbox: c.bbox,
    });
  }
  return out;
}

/**
 * 识别一张图（通常是用户框选出来的一道题）的纯文字，不做任何版面/分题判断。
 * 返回 markdown/LaTeX 文本；引擎失败时抛错。
 */
export async function recognizeText(
  base64: string,
  mime: string,
): Promise<{ text: string; engine: string; warning?: string }> {
  const key = process.env.QIANFAN_API_KEY;
  if (!key) throw new Error("服务端未配置 QIANFAN_API_KEY");
  const paddleModel = process.env.QIANFAN_PADDLEOCR_MODEL || "PaddleOCR-VL-1.5";
  const fallbackModel =
    process.env.QIANFAN_FALLBACK_OCR_MODEL || "unlimited-ocr-2";
  const strategy = (process.env.QIANFAN_OCR_ENGINE || "auto").toLowerCase();

  let warning: string | undefined;

  if (strategy !== "chat" && Date.now() > paddleDisabledUntil) {
    try {
      const blocks = await runPaddleOcr(base64, key, paddleModel);
      const text = blocks
        .map((b) => b.text.trim())
        .filter(Boolean)
        .join("\n");
      if (text) return { text, engine: paddleModel };
    } catch (e) {
      warning = e instanceof Error ? e.message : String(e);
      if (strategy === "paddle") throw e;
    }
  }

  const blocks = await runChatOcr(base64, mime, key, fallbackModel);
  const text = blocks
    .map((b) => b.text.trim())
    .filter(Boolean)
    .join("\n");
  return { text, engine: fallbackModel, warning: strategy === "chat" ? undefined : warning };
}

/* --------------------------------- 总入口 --------------------------------- */

/**
 * OCR 引擎策略（可用 QIANFAN_OCR_ENGINE 覆盖）：
 *   auto   默认。先试 PaddleOCR-VL（能给出真实版面 block），不可用则自动降级到 unlimited-ocr-2。
 *   chat   跳过 PaddleOCR，直接使用 unlimited-ocr-2。
 *   paddle 只用 PaddleOCR-VL，失败即报错。
 *
 * 目前账号未开通 PaddleOCR-VL（返回 401 invalid_model），线上用 chat 模式避免每次
 * 上传都先失败一次再降级。
 */
export async function recognizeQuestions(
  base64: string,
  mime: string,
): Promise<OcrResult> {
  const key = process.env.QIANFAN_API_KEY;
  if (!key) {
    return {
      engine: "none",
      blocks: [],
      questions: [],
      warning: "服务端未配置 QIANFAN_API_KEY",
    };
  }
  const paddleModel = process.env.QIANFAN_PADDLEOCR_MODEL || "PaddleOCR-VL-1.5";
  const fallbackModel =
    process.env.QIANFAN_FALLBACK_OCR_MODEL || "unlimited-ocr-2";
  const strategy = (process.env.QIANFAN_OCR_ENGINE || "auto").toLowerCase();

  let blocks: Block[] = [];
  let engine = "";
  let warning: string | undefined;

  const usePaddle =
    strategy !== "chat" && Date.now() > paddleDisabledUntil;

  if (usePaddle) {
    try {
      blocks = await runPaddleOcr(base64, key, paddleModel);
      engine = paddleModel;
    } catch (e) {
      warning = e instanceof Error ? e.message : String(e);
      if (strategy === "paddle") {
        return { engine: "error", blocks: [], questions: [], warning };
      }
    }
  }

  if (!blocks.length) {
    try {
      blocks = await runChatOcr(base64, mime, key, fallbackModel);
      engine = fallbackModel;
      if (strategy === "chat") warning = undefined;
    } catch (e) {
      return {
        engine: "error",
        blocks: [],
        questions: [],
        warning: e instanceof Error ? e.message : String(e),
      };
    }
  }
  return {
    engine,
    blocks,
    questions: buildQuestions(
      blocks.map((b) => ({ text: b.text, bbox: b.bbox })),
    ),
    warning,
  };
}
