import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  getQuestionsStudiedOn,
  getReviewsOn,
} from "@/lib/queries";
import { isDateStr } from "@/lib/srs";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const date = new URL(req.url).searchParams.get("date");
  if (!isDateStr(date)) {
    return NextResponse.json({ error: "date required" }, { status: 400 });
  }
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ studied: [], done: [], pending: [] });
  const [studied, done, pending] = await Promise.all([
    getQuestionsStudiedOn(user.id, date),
    getReviewsOn(user.id, date, "done"),
    getReviewsOn(user.id, date, "pending"),
  ]);
  return NextResponse.json({ studied, done, pending });
}
