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
                "OCR：将图片中的文字识别为 Markdown，并按版面分区输出。",
                "公式一律用 LaTeX：行内用 $...$，独立成行用 $$...$$（上下标、分数、根号、三角函数、向量、矩阵都要转成 LaTeX，不要写成纯文本）。",
                "每个版面块一行，格式：<BLOCK>label[x1,y1,x2,y2]<FORK>内容。",
                "label 取 text/title/equation/image/table/list 之一；坐标是 [0,1000] 归一化后的左上右下。",
                "同一个版面块里如果有多道题，题与题之间保留换行，不要合并成一行。",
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

/* -------------------------------- 分题与分类 -------------------------------- */

/** 标题用：把 LaTeX 压成可读的纯文本（列表里不渲染公式，只要认得出是哪道题） */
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



const SKIP_LABELS = new Set([
  "header",
  "footer",
  "page_number",
  "number",
  "footnote",
  "aside_text",
  "header_image",
  "footer_image",
  "seal",
]);

const QUESTION_START =
  /^\s*(?:第\s*\d{1,3}\s*题|【?例\s*\d{1,3}】?|\d{1,3}\s*[\.．、](?!\d)|\d{1,3}\s*[\)）])\s*/;
const SECTION_HEAD =
  /^\s*[一二三四五六七八九十]{1,3}\s*[、．.]\s*(选择|填空|解答|判断|计算|综合|阅读|作文|实验|简答|应用|证明|单项|完形|听力|默写|名词|词)/;

function sectionHint(line: string): string | null {
  if (/选择|单项/.test(line)) return "选择题";
  if (/填空|默写/.test(line)) return "填空题";
  if (/判断/.test(line)) return "判断题";
  if (/解答|计算|应用|证明|简答|综合|实验|阅读|作文/.test(line)) return "解答题";
  return null;
}

export function classifyType(text: string, hint?: string | null): string {
  const t = text;
  if (/(^|\n|\s)[A-D][\.．、:：\)）]\s*\S/.test(t) && /[B][\.．、:：\)）]/.test(t))
    return "选择题";
  if (/(^|\s)\(?[①②③]\)?/.test(t) && /填|____|＿|_{3,}/.test(t)) return "填空题";
  if (/_{2,}|＿{2,}|\\underline|（\s{2,}）|\(\s{2,}\)|填空/.test(t)) return "填空题";
  if (/判断|对错|正确的(打|画)|[√×✓✗]|\(\s*[√×]\s*\)/.test(t)) return "判断题";
  if (hint) return hint;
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
    /化学|化学方程式|溶液|反应物|生成物|离子|元素|原子|分子|硫酸|盐酸|硝酸|碱性|酸性|氢氧化|氧化|还原|mol|H_?2O|CO_?2|NaOH|HCl|沉淀|催化/,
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

function unionBbox(list: Bbox[]): Bbox | null {
  if (!list.length) return null;
  return [
    Math.min(...list.map((b) => b[0])),
    Math.min(...list.map((b) => b[1])),
    Math.max(...list.map((b) => b[2])),
    Math.max(...list.map((b) => b[3])),
  ];
}

type Draft = { texts: string[]; boxes: Bbox[]; hint: string | null };

export function splitQuestions(blocks: Block[]): ParsedQuestion[] {
  const drafts: Draft[] = [];
  let current: Draft | null = null;
  let hint: string | null = null;

  let pendingImg: Bbox[] = [];
  for (let bi = 0; bi < blocks.length; bi++) {
    const b = blocks[bi];
    if (SKIP_LABELS.has(b.label)) continue;
    const isImage = /image|figure|chart|table/i.test(b.label);
    const text = b.text.trim();
    if (!text && !isImage) continue;

    // 配图在题干之前时（"如图…"），把图归给后面的那道题
    if (isImage) {
      const next = blocks.slice(bi + 1).find((x) => !SKIP_LABELS.has(x.label) && x.text.trim());
      if (
        next &&
        QUESTION_START.test(next.text) &&
        /如图|下图|图中|图所示|右图|左图|如下图/.test(next.text)
      ) {
        pendingImg.push(b.bbox);
        continue;
      }
    }

    // 一个版面块里可能有多道题：按行拆，并按字数比例估算纵向区域
    const lines = text ? text.split(/\n+/) : [""];
    const totalLen = Math.max(1, lines.reduce((s, l) => s + l.length + 1, 0));
    let consumed = 0;
    const h = b.bbox[3] - b.bbox[1];
    for (const line of lines) {
      const y1 = b.bbox[1] + (h * consumed) / totalLen;
      consumed += line.length + 1;
      const y2 = b.bbox[1] + (h * consumed) / totalLen;
      const box: Bbox = [b.bbox[0], Math.round(y1), b.bbox[2], Math.round(y2)];

      const clean = line.replace(/^#+\s*/, "");
      if (SECTION_HEAD.test(clean)) {
        hint = sectionHint(clean) ?? hint;
        current = null;
        continue;
      }
      if (QUESTION_START.test(clean) && !isImage) {
        current = { texts: [clean], boxes: [...pendingImg, box], hint };
        pendingImg = [];
        drafts.push(current);
      } else if (current) {
        if (clean) current.texts.push(clean);
        current.boxes.push(box);
      } else if (!drafts.length && clean && !/title|doc_title/.test(b.label)) {
        // 第一题编号之前的内容，暂存为"无编号"草稿，若最后没有任何编号题则作为整题
        current = { texts: [clean], boxes: [box], hint };
        drafts.push(current);
      }
    }
  }

  // 如果只有一个"无编号"草稿，保持；多个草稿但第一个无编号 → 合并 preamble 丢弃
  const numbered = drafts.filter((d) => QUESTION_START.test(d.texts[0]));
  const usable = numbered.length ? numbered : drafts;
  // 没有任何编号时，把全部内容合并为一道题，避免碎片
  if (!numbered.length && usable.length > 1) {
    const merged: Draft = {
      texts: usable.flatMap((d) => d.texts),
      boxes: usable.flatMap((d) => d.boxes),
      hint: usable[0].hint,
    };
    usable.length = 0;
    usable.push(merged);
  }
  const out: ParsedQuestion[] = [];
  for (const d of usable) {
    const content = d.texts.join("\n").trim();
    if (content.length < 3) continue;
    out.push({
      idx: out.length,
      subject: classifySubject(content),
      qtype: classifyType(content, d.hint),
      title: plainMath(content.replace(QUESTION_START, "")).slice(0, 60),
      content,
      bbox: unionBbox(d.boxes),
    });
  }
  if (out.length > 30) out.length = 30;
  return out;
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
  return { engine, blocks, questions: splitQuestions(blocks), warning };
}
