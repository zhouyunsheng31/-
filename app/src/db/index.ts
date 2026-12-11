import { drizzle } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required");
}

/**
 * 把连接串拆成离散字段再交给 pg。
 *
 * 为什么不直接传 connectionString：pg 内部会用 `pg-connection-string` 解析连接串，
 * 并把解析结果 Object.assign 到配置上——`sslmode=require` 会被解析成 `ssl: {}`，
 * 直接覆盖掉我们设置的 `ssl.rejectUnauthorized`，于是托管 Postgres（Supabase / Neon
 * 等使用自签或私有 CA 证书）就报 SELF_SIGNED_CERT_IN_CHAIN。
 *
 * 这里显式拆分：非本机地址一律启用 TLS，并按需关闭证书链校验。
 */
function buildConfig(raw: string): PoolConfig {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    // 非标准 URL（unix socket 等）直接透传，让 pg 自行处理
    return { connectionString: raw };
  }

  const sslmode = u.searchParams.get("sslmode") ?? "";
  const host = u.hostname;
  const isLocal = ["localhost", "127.0.0.1", "::1", "0.0.0.0"].includes(host);

  const config: PoolConfig = {
    host,
    port: u.port ? Number(u.port) : 5432,
    user: decodeURIComponent(u.username) || undefined,
    password: decodeURIComponent(u.password) || undefined,
    database: decodeURIComponent(u.pathname.replace(/^\//, "")) || undefined,
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  };

  // sslmode=disable → 明示不要 TLS；verify-full/verify-ca → 走完整校验；其余 → TLS 但不校验链
  if (sslmode === "disable") {
    config.ssl = false;
  } else if (sslmode === "verify-full" || sslmode === "verify-ca") {
    config.ssl = true;
  } else if (!isLocal) {
    config.ssl = { rejectUnauthorized: false };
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
