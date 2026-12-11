import { NextResponse } from "next/server";
import { recognizeQuestions } from "@/lib/ocr";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(req: Request) {
  const b64 = new URL(req.url).searchParams.get("b64") || "";
  const raw = b64.replace(/-/g, "+").replace(/_/g, "/");
  if (!raw) return NextResponse.json({ error: "missing b64" }, { status: 400 });
  const t0 = Date.now();
  try {
    const r = await recognizeQuestions(raw, "image/png");
    return NextResponse.json({
      ms: Date.now() - t0,
      engine: r.engine,
      warning: r.warning?.slice(0, 200),
      blockCount: r.blocks.length,
      blocks: r.blocks.slice(0, 12).map((b) => ({ label: b.label, text: b.text.slice(0, 300), bbox: b.bbox })),
      questions: r.questions.map((q) => ({
        idx: q.idx,
        subject: q.subject,
        qtype: q.qtype,
        title: q.title,
        bbox: q.bbox,
        content: q.content.slice(0, 400),
      })),
    });
  } catch (e) {
    return NextResponse.json(
      { ms: Date.now() - t0, error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
