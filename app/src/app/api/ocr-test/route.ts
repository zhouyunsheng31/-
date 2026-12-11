import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * 临时诊断接口：用真实图片跑一遍 OCR 链路，返回识别引擎、耗时与分题结果。
 * 只需把图片 base64（不带 data: 前缀）放在 ocr 查询参数里，避免需要 POST。
 * 用完即删。
 */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const raw = sp.get("b64");
  if (!raw) return NextResponse.json({ error: "b64 required" }, { status: 400 });
  // 支持 base64url（- _ 代替 + /），避免 + 在 URL 里被当成空格而损坏图片
  const b64 = raw.replace(/-/g, "+").replace(/_/g, "/");

  const started = Date.now();
  try {
    const { recognizeQuestions } = await import("@/lib/ocr");
    const res = await recognizeQuestions(b64, "image/png");
    return NextResponse.json({
      ms: Date.now() - started,
      engine: res.engine,
      warning: res.warning ?? null,
      blockCount: res.blocks.length,
      blocks: res.blocks.slice(0, 12),
      questionCount: res.questions.length,
      questions: res.questions.map((q) => ({
        idx: q.idx,
        subject: q.subject,
        qtype: q.qtype,
        title: q.title,
        bbox: q.bbox,
        content: q.content.slice(0, 200),
      })),
    });
  } catch (e) {
    return NextResponse.json({
      ms: Date.now() - started,
      error: e instanceof Error ? e.message : String(e),
    });
  }
}
