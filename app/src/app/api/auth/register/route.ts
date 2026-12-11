import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, getSessionUser, hashPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    username?: string;
    password?: string;
  };
  const username = (body.username ?? "").trim();
  const password = body.password ?? "";
  if (!/^[\w\u4e00-\u9fa5-]{2,20}$/.test(username)) {
    return NextResponse.json(
      { error: "用户名需为 2-20 位字母、数字、下划线或汉字" },
      { status: 400 },
    );
  }
  if (password.length < 6) {
    return NextResponse.json({ error: "密码至少 6 位" }, { status: 400 });
  }
  const exist = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, username))
    .limit(1);
  if (exist.length) {
    return NextResponse.json({ error: "用户名已被占用" }, { status: 409 });
  }

  const current = await getSessionUser();
  const passwordHash = hashPassword(password);
  if (current?.isGuest) {
    // 访客数据原地升级为正式账号，之前拍的题全部保留
    await db
      .update(users)
      .set({ username, passwordHash, isGuest: false })
      .where(eq(users.id, current.id));
    return NextResponse.json({
      user: { id: current.id, username, isGuest: false },
      kept: true,
    });
  }
  const [u] = await db
    .insert(users)
    .values({ username, passwordHash, isGuest: false })
    .returning();
  await createSession(u.id);
  return NextResponse.json({
    user: { id: u.id, username, isGuest: false },
    kept: false,
  });
}
