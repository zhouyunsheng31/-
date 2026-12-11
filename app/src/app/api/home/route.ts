import { NextResponse } from "next/server";
import { and, count, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { questions, reviews } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { getDueReviews } from "@/lib/queries";
import { addDays, isDateStr } from "@/lib/srs";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const today = new URL(req.url).searchParams.get("today");
  if (!isDateStr(today)) {
    return NextResponse.json({ error: "today required" }, { status: 400 });
  }
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({
      user: null,
      due: [],
      doneToday: 0,
      totalQuestions: 0,
      streak: 0,
      upcoming: 0,
    });
  }

  const due = await getDueReviews(user.id, today);

  const [{ n: doneToday }] = await db
    .select({ n: count() })
    .from(reviews)
    .where(and(eq(reviews.userId, user.id), eq(reviews.doneDate, today)));
  const [{ n: totalQuestions }] = await db
    .select({ n: count() })
    .from(questions)
    .where(eq(questions.userId, user.id));
  const [{ n: upcoming }] = await db
    .select({ n: count() })
    .from(reviews)
    .where(
      and(
        eq(reviews.userId, user.id),
        sql`${reviews.doneDate} is null and ${reviews.scheduledDate} > ${today}`,
      ),
    );

  // 连续学习天数（有新题或完成复习的天）
  const active = await db.execute<{ d: string }>(sql`
    select d from (
      select study_date as d from questions where user_id = ${user.id}
      union
      select done_date as d from reviews where user_id = ${user.id} and done_date is not null
    ) t order by d desc limit 400`);
  const days = new Set(active.rows.map((r) => r.d));
  let streak = 0;
  let cursor = days.has(today) ? today : addDays(today, -1);
  while (days.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  void isNotNull;

  return NextResponse.json({
    user,
    due,
    doneToday,
    totalQuestions,
    streak,
    upcoming,
  });
}
