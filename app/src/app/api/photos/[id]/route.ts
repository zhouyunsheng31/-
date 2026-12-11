import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { photos } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user || !/^[0-9a-f-]{36}$/.test(id)) {
    return new Response("Not found", { status: 404 });
  }
  const [p] = await db
    .select({ data: photos.data, mime: photos.mime })
    .from(photos)
    .where(and(eq(photos.id, id), eq(photos.userId, user.id)))
    .limit(1);
  if (!p) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(p.data, "base64"), {
    headers: {
      "Content-Type": p.mime,
      // 照片按 id 不可变，浏览器可长期缓存，避免每次复习都回源拉 base64 大图
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
