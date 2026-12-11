import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { reviews } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { addDays, buildSchedule, isDateStr } from "@/lib/srs";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * grade:
 *  good   记得 → 完成本轮，按原计划继续
 *  hard   模糊 → 完成本轮，剩余复习整体顺延 1 天
 *  forgot 忘了 → 完成本轮，并从明天起重新开始艾宾浩斯序列
 */
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as {
    grade?: string;
    today?: string;
  };
  const { grade, today } = body;
  if (!isDateStr(today) || !["good", "hard", "forgot"].includes(grade ?? "")) {
    return NextResponse.json({ error: "参数错误" }, { status: 400 });
  }

  const [rv] = await db
    .select()
    .from(reviews)
    .where(and(eq(reviews.id, id), eq(reviews.userId, user.id)))
    .limit(1);
  if (!rv) return NextResponse.json({ error: "不存在" }, { status: 404 });
  if (rv.doneDate) return NextResponse.json({ ok: true });

  await db
    .update(reviews)
    .set({ doneDate: today, grade })
    .where(eq(reviews.id, id));

  const pendingWhere = and(
    eq(reviews.questionId, rv.questionId),
    isNull(reviews.doneDate),
  );

  if (grade === "forgot") {
    await db.delete(reviews).where(pendingWhere);
    const sched = buildSchedule(today);
    await db.insert(reviews).values(
      sched.map((s) => ({
        questionId: rv.questionId,
        userId: user.id,
        round: s.round,
        scheduledDate: s.scheduledDate,
      })),
    );
  } else if (grade === "hard") {
    const pend = await db.select().from(reviews).where(pendingWhere);
    for (const p of pend) {
      // 仍在今天或以前的逾期项不动，其余顺延
      const base = p.scheduledDate > today ? p.scheduledDate : today;
      await db
        .update(reviews)
        .set({ scheduledDate: addDays(base, 1) })
        .where(eq(reviews.id, p.id));
    }
  }
  return NextResponse.json({ ok: true });
}
