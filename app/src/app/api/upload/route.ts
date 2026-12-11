import { NextResponse } from "next/server";
import { db } from "@/db";
import { photos, questions, reviews } from "@/db/schema";
import { ensureUser } from "@/lib/auth";
import { recognizeQuestions, type ParsedQuestion } from "@/lib/ocr";
import { buildSchedule, isDateStr } from "@/lib/srs";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(req: Request) {
  let body: {
    image?: string;
    width?: number;
    height?: number;
    today?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }
  const { image, today } = body;
  if (!image || !isDateStr(today)) {
    return NextResponse.json({ error: "缺少图片或日期" }, { status: 400 });
  }
  const comma = image.indexOf(",");
  const head = comma > 0 ? image.slice(0, comma) : "";
  const hm = head.match(/^data:(image\/[a-zA-Z+.-]+);base64$/);
  if (!hm) return NextResponse.json({ error: "图片格式不正确" }, { status: 400 });
  const mime = hm[1];
  const base64 = image.slice(comma + 1);
  if (base64.length > 9_000_000) {
    return NextResponse.json({ error: "图片过大" }, { status: 413 });
  }

  const user = await ensureUser();
  const ocr = await recognizeQuestions(base64, mime);

  let parsed: ParsedQuestion[] = ocr.questions;
  let fallback = false;
  if (!parsed.length) {
    // OCR 失败或未识别出题目：整页保存为一道题，仍然进入复习计划，不丢数据
    fallback = true;
    parsed = [
      {
        idx: 0,
        subject: "综合",
        qtype: "解答题",
        title: "拍照题目（整页）",
        content: "",
        bbox: null,
      },
    ];
  }

  const [photo] = await db
    .insert(photos)
    .values({
      userId: user.id,
      data: base64,
      mime,
      width: Math.max(1, Math.round(body.width ?? 1000)),
      height: Math.max(1, Math.round(body.height ?? 1000)),
      studyDate: today,
      engine: ocr.engine,
    })
    .returning({ id: photos.id });

  const inserted = await db
    .insert(questions)
    .values(
      parsed.map((q) => ({
        userId: user.id,
        photoId: photo.id,
        idx: q.idx,
        subject: q.subject,
        qtype: q.qtype,
        title: q.title,
        content: q.content,
        bbox: q.bbox,
        studyDate: today,
      })),
    )
    .returning();

  const schedule = buildSchedule(today);
  await db.insert(reviews).values(
    inserted.flatMap((q) =>
      schedule.map((s) => ({
        questionId: q.id,
        userId: user.id,
        round: s.round,
        scheduledDate: s.scheduledDate,
      })),
    ),
  );

  return NextResponse.json({
    photoId: photo.id,
    engine: ocr.engine,
    fallback,
    warning: ocr.warning,
    blocks: ocr.blocks.map((b) => ({ label: b.label, bbox: b.bbox })),
    questions: inserted.map((q) => ({
      id: q.id,
      idx: q.idx,
      subject: q.subject,
      qtype: q.qtype,
      title: q.title,
      content: q.content,
      bbox: q.bbox,
    })),
    schedule,
    user: { id: user.id, username: user.username, isGuest: user.isGuest },
  });
}
