import { NextResponse } from "next/server";
import sharp from "sharp";
import { recognizeText } from "@/lib/ocr";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** 临时：服务端自测 sharp 生成→裁剪→OCR 全链路，不需要上传图片 */
export async function GET() {
  const t0 = Date.now();
  const steps: Record<string, unknown> = {};
  try {
    const svg = `<svg width="320" height="200" xmlns="http://www.w3.org/2000/svg">
      <rect width="320" height="200" fill="white"/>
      <text x="10" y="30" font-size="17" font-family="DejaVu Sans" font-weight="bold">1. Solve 2x+5=17</text>
      <text x="18" y="52" font-size="15" font-family="DejaVu Sans">A. x=4  B. x=5  C. x=6</text>
      <text x="150" y="80" font-size="15" fill="#888" font-family="DejaVu Sans">x=6 (hand)</text>
      <text x="10" y="130" font-size="17" font-family="DejaVu Sans" font-weight="bold">2. Area of circle r=3</text>
    </svg>`;
    const full = await sharp(Buffer.from(svg)).png().toBuffer();
    steps.sharpVersion = sharp.versions?.sharp;
    steps.fullBytes = full.length;
    const meta = await sharp(full).metadata();
    steps.meta = { w: meta.width, h: meta.height, fmt: meta.format };

    const cropBuf = await sharp(full)
      .extract({ left: 0, top: 0, width: 320, height: 95 })
      .resize({ height: 1000, fit: "inside" })
      .jpeg({ quality: 90 })
      .toBuffer();
    steps.cropBytes = cropBuf.length;
    const r = await recognizeText(cropBuf.toString("base64"), "image/jpeg");
    return NextResponse.json({
      ms: Date.now() - t0,
      ok: true,
      steps,
      engine: r.engine,
      warning: r.warning?.slice(0, 160),
      text: r.text,
    });
  } catch (e) {
    return NextResponse.json(
      { ms: Date.now() - t0, ok: false, steps, error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
