import { and, asc, eq, isNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { photos, questions, reviews } from "@/db/schema";

export type ReviewItem = {
  reviewId: string;
  questionId: string;
  round: number;
  scheduledDate: string;
  subject: string;
  qtype: string;
  title: string;
  content: string;
  bbox: [number, number, number, number] | null;
  photoId: string | null;
  photoW: number;
  photoH: number;
  studyDate: string;
};

const reviewCols = {
  reviewId: reviews.id,
  questionId: questions.id,
  round: reviews.round,
  scheduledDate: reviews.scheduledDate,
  subject: questions.subject,
  qtype: questions.qtype,
  title: questions.title,
  content: questions.content,
  bbox: questions.bbox,
  photoId: questions.photoId,
  photoW: sql<number>`coalesce(${photos.width}, 1000)`,
  photoH: sql<number>`coalesce(${photos.height}, 1000)`,
  studyDate: questions.studyDate,
};

export async function getDueReviews(userId: string, today: string) {
  return (await db
    .select(reviewCols)
    .from(reviews)
    .innerJoin(questions, eq(questions.id, reviews.questionId))
    .leftJoin(photos, eq(photos.id, questions.photoId))
    .where(
      and(
        eq(reviews.userId, userId),
        isNull(reviews.doneDate),
        lte(reviews.scheduledDate, today),
      ),
    )
    .orderBy(asc(reviews.scheduledDate), asc(questions.createdAt))) as ReviewItem[];
}

export async function getReviewsOn(
  userId: string,
  date: string,
  mode: "pending" | "done",
) {
  return (await db
    .select(reviewCols)
    .from(reviews)
    .innerJoin(questions, eq(questions.id, reviews.questionId))
    .leftJoin(photos, eq(photos.id, questions.photoId))
    .where(
      and(
        eq(reviews.userId, userId),
        mode === "pending"
          ? and(isNull(reviews.doneDate), eq(reviews.scheduledDate, date))
          : eq(reviews.doneDate, date),
      ),
    )
    .orderBy(asc(questions.createdAt))) as ReviewItem[];
}

export async function getQuestionsStudiedOn(userId: string, date: string) {
  return await db
    .select({
      id: questions.id,
      subject: questions.subject,
      qtype: questions.qtype,
      title: questions.title,
      content: questions.content,
      bbox: questions.bbox,
      photoId: questions.photoId,
      photoW: sql<number>`coalesce(${photos.width}, 1000)`,
      photoH: sql<number>`coalesce(${photos.height}, 1000)`,
    })
    .from(questions)
    .leftJoin(photos, eq(photos.id, questions.photoId))
    .where(and(eq(questions.userId, userId), eq(questions.studyDate, date)))
    .orderBy(asc(questions.createdAt));
}
