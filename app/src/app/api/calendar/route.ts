import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { isDateStr } from "@/lib/srs";

export const dynamic = "force-dynamic";

type Row = { d: string; n: number };

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const from = sp.get("from");
  const to = sp.get("to");
  if (!isDateStr(from) || !isDateStr(to)) {
    return NextResponse.json({ error: "from/to required" }, { status: 400 });
  }
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ days: {} });

  const studied = await db.execute<Row>(sql`
    select study_date as d, count(*)::int as n from questions
    where user_id = ${user.id} and study_date between ${from} and ${to} group by 1`);
  const done = await db.execute<Row>(sql`
    select done_date as d, count(*)::int as n from reviews
    where user_id = ${user.id} and done_date between ${from} and ${to} group by 1`);
  const pending = await db.execute<Row>(sql`
    select scheduled_date as d, count(*)::int as n from reviews
    where user_id = ${user.id} and done_date is null and scheduled_date between ${from} and ${to} group by 1`);

  const days: Record<string, { studied: number; done: number; pending: number }> = {};
  const get = (d: string) => (days[d] ??= { studied: 0, done: 0, pending: 0 });
  for (const r of studied.rows) get(r.d).studied = r.n;
  for (const r of done.rows) get(r.d).done = r.n;
  for (const r of pending.rows) get(r.d).pending = r.n;
  return NextResponse.json({ days });
}
