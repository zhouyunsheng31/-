import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { photos, questions, reviews, users } from "@/db/schema";
import { createSession, getSessionUser, verifyPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    username?: string;
    password?: string;
  };
  const username = (body.username ?? "").trim();
  const password = body.password ?? "";
  const [u] = await db
    .select()
    .from(users)
    .where(eq(users.username, username))
    .limit(1);
  if (!u || !verifyPassword(password, u.passwordHash)) {
    return NextResponse.json({ error: "用户名或密码错误" }, { status: 401 });
  }

  // 如果当前是带有数据的访客，把访客数据并入该账号
  const current = await getSessionUser();
  let merged = false;
  if (current?.isGuest && current.id !== u.id) {
    await db.update(photos).set({ userId: u.id }).where(eq(photos.userId, current.id));
    await db
      .update(questions)
      .set({ userId: u.id })
      .where(eq(questions.userId, current.id));
    await db.update(reviews).set({ userId: u.id }).where(eq(reviews.userId, current.id));
    await db.delete(users).where(eq(users.id, current.id));
    merged = true;
  }
  await createSession(u.id);
  return NextResponse.json({
    user: { id: u.id, username: u.username, isGuest: false },
    merged,
  });
}
