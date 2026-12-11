import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  username: text("username").unique(),
  passwordHash: text("password_hash"),
  isGuest: boolean("is_guest").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  token: text("token").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at").notNull(),
});

export const photos = pgTable("photos", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  data: text("data").notNull(), // base64 (no data: prefix)
  mime: text("mime").notNull().default("image/jpeg"),
  width: integer("width").notNull().default(1000),
  height: integer("height").notNull().default(1000),
  studyDate: text("study_date").notNull(),
  engine: text("engine"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type Bbox = [number, number, number, number]; // normalized 0..1000

export const questions = pgTable(
  "questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    photoId: uuid("photo_id").references(() => photos.id, {
      onDelete: "cascade",
    }),
    idx: integer("idx").notNull().default(0),
    subject: text("subject").notNull().default("综合"),
    qtype: text("qtype").notNull().default("解答题"),
    title: text("title").notNull().default(""),
    content: text("content").notNull().default(""),
    bbox: jsonb("bbox").$type<Bbox | null>(),
    studyDate: text("study_date").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("questions_user_idx").on(t.userId, t.studyDate)],
);

export const reviews = pgTable(
  "reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    questionId: uuid("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    round: integer("round").notNull(),
    scheduledDate: text("scheduled_date").notNull(),
    doneDate: text("done_date"),
    grade: text("grade"),
  },
  (t) => [index("reviews_user_idx").on(t.userId, t.scheduledDate)],
);
