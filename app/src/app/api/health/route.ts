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

/** 健康检查：始终返回 200 的 JSON，方便线上排查连接问题 */
export async function GET() {
  const url = process.env.DATABASE_URL;
  const info: Record<string, unknown> = {
    ok: false,
    hasUrl: Boolean(url),
    host: null,
    db: false,
    error: null,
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
  return NextResponse.json(info);
}
