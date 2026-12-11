import { NextResponse } from "next/server";
import sharp from "sharp";
import { db } from "@/db";
import { photos, questions, reviews } from "@/db/schema";
import { ensureUser } from "@/lib/auth";
import {
  buildQuestions,
  recognizeText,
  normalizeBox,
  type ParsedQuestion,
} from "@/lib/ocr";
import { buildSchedule, isDateStr } from "@/lib/srs";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** 单张照片最多框选多少道题 */
const MAX_CROPS = 8;
/** 框选区域外扩的像素，避免把边缘的字切掉 */
const PAD = 6;

/**
 * 上传：一张原图 + 用户手指框出的 N 个区域。
 * 服务端按框裁切 → 每块单独 OCR → 存照片、题目、复习计划。
 * 不再做任何「智能分题」，区域完全由用户决定。
 */
export async function POST(req: Request) {
  let body: {
    image?: string;
    width?: number;
    height?: number;
    today?: string;
    crops?: { box?: number[] }[];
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
  const crops = (body.crops ?? [])
    .map((c) => c?.box)
    .filter((b): b is number[] => Array.isArray(b) && b.length === 4)
    .slice(0, MAX_CROPS);
  if (!crops.length) {
    return NextResponse.json({ error: "请先在照片上框出题目区域" }, { status: 400 });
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

  let buf: Buffer;
  let meta: { width: number; height: number };
  try {
    buf = Buffer.from(base64, "base64");
    const m = await sharp(buf).metadata();
    meta = {
      width: Math.max(1, m.width ?? Math.round(body.width ?? 1000)),
      height: Math.max(1, m.height ?? Math.round(body.height ?? 1000)),
    };
  } catch {
    return NextResponse.json({ error: "图片无法解析，请重新拍照" }, { status: 400 });
  }
  if (!meta.width || !meta.height) {
    return NextResponse.json({ error: "图片尺寸异常" }, { status: 400 });
  }

  const user = await ensureUser();

  // 逐块裁切 + 识别
  const cropsResult: { text: string; bbox: ReturnType<typeof normalizeBox>; engine: string }[] = [];
  let engine = "";
  let warning: string | undefined;

  for (const box of crops) {
    const x1 = Math.max(0, Math.min(box[0], box[2]) - PAD);
    const y1 = Math.max(0, Math.min(box[1], box[3]) - PAD);
    const x2 = Math.min(meta.width, Math.max(box[0], box[2]) + PAD);
    const y2 = Math.min(meta.height, Math.max(box[1], box[3]) + PAD);
    const w = Math.round(x2 - x1);
    const h = Math.round(y2 - y1);
    if (w < 8 || h < 8) continue;

    const bbox = normalizeBox([x1, y1, x2, y2], meta.width, meta.height);
    let text = "";
    let used = "";
    try {
      const crop = await sharp(buf)
        .extract({ left: Math.round(x1), top: Math.round(y1), width: w, height: h })
        .resize({ height: 1000, withoutEnlargement: false, fit: "inside" })
        .jpeg({ quality: 90 })
        .toBuffer();
      const r = await recognizeText(crop.toString("base64"), "image/jpeg");
      text = r.text;
      used = r.engine;
      warning = warning ?? r.warning;
      engine = engine || r.engine;
    } catch (e) {
      warning =
        warning ?? (e instanceof Error ? e.message : String(e));
    }
    cropsResult.push({ text, bbox, engine: used });
  }

  if (!cropsResult.length) {
    return NextResponse.json({ error: "框选区域太小，请重新框选" }, { status: 400 });
  }

  // 识别失败的块也保留（content 为空），用户可以在结果页手写补上
  const parsed: ParsedQuestion[] = buildQuestions(
    cropsResult.map((c, i) => ({
      text: c.text || `第 ${i + 1} 题（未识别出文字，请手动填写）`,
      bbox: c.bbox,
    })),
  );

  const [photo] = await db
    .insert(photos)
    .values({
      userId: user.id,
      data: base64,
      mime,
      width: meta.width,
      height: meta.height,
      studyDate: today,
      engine: engine || "none",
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
        content: cropsResult[q.idx]?.text ?? "",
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
    engine: engine || "none",
    warning: warning || null,
    schedule,
    questions: inserted.map((q) => ({
      id: q.id,
      idx: q.idx,
      subject: q.subject,
      qtype: q.qtype,
      title: q.title,
      content: q.content,
      bbox: q.bbox,
    })),
    user: { id: user.id, username: user.username, isGuest: user.isGuest },
  });
}
