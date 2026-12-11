import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * 健康检查：始终返回 200 的 JSON，便于线上排查。
 * 数据库连接在请求内部动态加载，避免模块加载阶段抛错导致 500。
 */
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
    info.error = e instanceof Error ? e.message : String(e);
  }
  return NextResponse.json(info);
}
