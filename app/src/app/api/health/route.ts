import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function describe(e: unknown, depth = 0): unknown {
  if (!e || depth > 3) return null;
  if (typeof e !== "object") return String(e);
  const err = e as { message?: string; code?: string; cause?: unknown; errors?: unknown[] };
  return {
    message: err.message ?? String(e),
    code: err.code,
    cause: describe(err.cause, depth + 1),
    errors: Array.isArray(err.errors) ? err.errors.map((x) => describe(x, depth + 1)) : undefined,
  };
}

/** 只暴露"是否配置"和掩码，绝不回显密钥本身 */
function maskKey(key: string | undefined) {
  if (!key) return null;
  const head = key.slice(0, 12);
  return `${head}…(${key.length} chars)`;
}

/** 用千帆模型列表接口验证 key 是否有效（不消耗生成额度） */
async function checkOCRKey(key: string) {
  const started = Date.now();
  try {
    const res = await fetch("https://qianfan.baidubce.com/v2/models?page_size=1", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(15_000),
    });
    const text = await res.text();
    let body: unknown = text.slice(0, 300);
    try {
      body = JSON.parse(text);
    } catch {
      /* 保留文本 */
    }
    return {
      status: res.status,
      ok: res.ok,
      ms: Date.now() - started,
      body,
    };
  } catch (e) {
    return { status: 0, ok: false, ms: Date.now() - started, error: describe(e) };
  }
}

/** 健康检查：始终返回 200 的 JSON，方便线上排查 */
export async function GET(req: Request) {
  const url = process.env.DATABASE_URL;
  const withOcr = new URL(req.url).searchParams.get("ocr") === "1";
  const info: Record<string, unknown> = {
    ok: false,
    hasUrl: Boolean(url),
    host: null,
    db: false,
    error: null,
    ocr: { configured: Boolean(process.env.QIANFAN_API_KEY), key: maskKey(process.env.QIANFAN_API_KEY) },
  };
  if (url) {
    try {
      info.host = new URL(url).host;
    } catch {
      info.host = "invalid";
    }
  }
  if (!url) {
    info.error = "DATABASE_URL 未配置";
    return NextResponse.json(info);
  }
  try {
    const { db } = await import("@/db");
    const { sql } = await import("drizzle-orm");
    await db.execute(sql`select 1`);
    info.db = true;
    info.ok = true;
  } catch (e) {
    info.error = describe(e);
  }
  if (withOcr && process.env.QIANFAN_API_KEY) {
    info.ocr = { ...(info.ocr as object), check: await checkOCRKey(process.env.QIANFAN_API_KEY) };
  }
  return NextResponse.json(info);
}
