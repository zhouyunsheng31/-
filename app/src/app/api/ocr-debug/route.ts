import { NextResponse } from "next/server";
import sharp from "sharp";
import { recognizeText } from "@/lib/ocr";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * 临时：验证「sharp 裁剪 → 单块 OCR」链路。
 * 无参数时用内置 1-bit 小图自测；带 b64 + box 时按指定区域裁剪。
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const t0 = Date.now();
  try {
    const rawParam = (u.searchParams.get("b64") || "").replace(/-/g, "+").replace(/_/g, "/");
    const boxParam = (u.searchParams.get("box") || "").split(",").map(Number);
    if (!rawParam || boxParam.length !== 4 || boxParam.some((n) => !Number.isFinite(n))) {
      return NextResponse.json({ error: "need b64 + box=x1,y1,x2,y2" }, { status: 400 });
    }
    const buf = Buffer.from(rawParam, "base64");
    const meta = await sharp(buf).metadata();
    const W = meta.width ?? 0;
    const H = meta.height ?? 0;
    const [ax, ay, bx, by] = [
      Math.min(boxParam[0], boxParam[2]),
      Math.min(boxParam[1], boxParam[3]),
      Math.max(boxParam[0], boxParam[2]),
      Math.max(boxParam[1], boxParam[3]),
    ];
    const left = Math.max(0, Math.min(W - 1, Math.round(ax)));
    const top = Math.max(0, Math.min(H - 1, Math.round(ay)));
    const width = Math.max(1, Math.min(W - left, Math.round(bx - ax)));
    const height = Math.max(1, Math.min(H - top, Math.round(by - ay)));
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
