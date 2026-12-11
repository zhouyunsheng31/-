import { NextResponse } from "next/server";
import sharp from "sharp";
import { recognizeText } from "@/lib/ocr";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** 临时：验证 sharp 裁剪 + 单块 OCR 在 Vercel 运行时可用 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const raw = (u.searchParams.get("b64") || "").replace(/-/g, "+").replace(/_/g, "/");
  const box = (u.searchParams.get("box") || "").split(",").map(Number);
  if (!raw || box.length !== 4 || box.some((n) => !Number.isFinite(n))) {
    return NextResponse.json({ error: "need b64 + box=x1,y1,x2,y2" }, { status: 400 });
  }
  const t0 = Date.now();
  try {
    const buf = Buffer.from(raw, "base64");
    const meta = await sharp(buf).metadata();
    const W = meta.width ?? 0;
    const H = meta.height ?? 0;
    const [ax, ay, bx, by] = [Math.min(box[0], box[2]), Math.min(box[1], box[3]), Math.max(box[0], box[2]), Math.max(box[1], box[3])];
    const left = Math.max(0, Math.min(W - 1, ax));
    const top = Math.max(0, Math.min(H - 1, ay));
    const width = Math.max(1, Math.min(W - left, bx - ax));
    const height = Math.max(1, Math.min(H - top, by - ay));
    const crop = await sharp(buf)
      .extract({ left, top, width, height })
      .resize({ height: 1000, fit: "inside" })
      .jpeg({ quality: 90 })
      .toBuffer();
    const r = await recognizeText(crop.toString("base64"), "image/jpeg");
    return NextResponse.json({
      ms: Date.now() - t0,
      image: { W, H },
      crop: { left, top, width, height },
      cropBytes: crop.length,
      engine: r.engine,
      warning: r.warning?.slice(0, 160),
      text: r.text,
    });
  } catch (e) {
    return NextResponse.json(
      { ms: Date.now() - t0, error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
