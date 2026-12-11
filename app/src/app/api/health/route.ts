import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export const dynamic = "force-dynamic";

/** 健康检查：返回 200，db:false 时附带错误原因，便于线上排查 */
export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return NextResponse.json({ ok: true, db: true });
  } catch (e) {
    return NextResponse.json(
      {
        ok: false,
        db: false,
        error: e instanceof Error ? e.message : String(e),
        hasUrl: Boolean(process.env.DATABASE_URL),
        host: (() => {
          try {
            return new URL(process.env.DATABASE_URL ?? "").host;
          } catch {
            return null;
          }
        })(),
      },
      { status: 200 },
    );
  }
}
