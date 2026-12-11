import { drizzle } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required");
}

/**
 * 托管 Postgres（Supabase / Neon 等）一般用自签或私有 CA 证书，
 * Node 的信任链里没有，因此 sslmode=require 时会报 SELF_SIGNED_CERT_IN_CHAIN。
 * 这里按连接串推断：只要不是本机地址，就启用 TLS 但跳过证书链校验。
 */
function buildConfig(connectionString: string): PoolConfig {
  const config: PoolConfig = {
    connectionString,
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  };
  try {
    const u = new URL(connectionString);
    const local = ["localhost", "127.0.0.1", "::1"].includes(u.hostname);
    const sslmode = u.searchParams.get("sslmode");
    if (!local && sslmode !== "disable") {
      config.ssl = { rejectUnauthorized: false };
    }
  } catch {
    // 连接串不合法时交给 pg 自己报错
  }
  return config;
}

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

export const pool =
  globalForDb.__arenaNextJsPostgresqlPool ?? new Pool(buildConfig(databaseUrl));

if (process.env.NODE_ENV !== "production") {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

export const db = drizzle(pool);
