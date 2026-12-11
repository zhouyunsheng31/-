import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { questions } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { makeTitle } from "@/lib/ocr";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  await db
    .delete(questions)
    .where(and(eq(questions.id, id), eq(questions.userId, user.id)));
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as {
    content?: string;
    subject?: string;
    qtype?: string;
  };
  const set: Partial<{ content: string; title: string; subject: string; qtype: string }> = {};
  if (typeof body.content === "string") {
    set.content = body.content.slice(0, 6000);
    set.title = makeTitle(body.content) || body.content.slice(0, 24);
  }
  if (typeof body.subject === "string") set.subject = body.subject.slice(0, 8);
  if (typeof body.qtype === "string") set.qtype = body.qtype.slice(0, 8);
  if (!Object.keys(set).length) return NextResponse.json({ ok: true });
  await db
    .update(questions)
    .set(set)
    .where(and(eq(questions.id, id), eq(questions.userId, user.id)));
  return NextResponse.json({ ok: true });
}
