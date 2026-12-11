import { defineConfig } from "drizzle-kit";

/** 只从环境变量读取连接串，避免把数据库口令写进仓库 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
});
