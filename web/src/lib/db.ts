import { Pool, type QueryResultRow } from "pg";

declare global {
  var __examtithiPool: Pool | undefined;
}

export function getDbPool(): Pool {
  if (!globalThis.__examtithiPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not configured");
    }
    const useSsl =
      connectionString.includes("supabase.com") ||
      connectionString.includes("sslmode=require") ||
      connectionString.includes("sslmode=verify-ca") ||
      connectionString.includes("sslmode=verify-full");
    const strictVerify =
      connectionString.includes("sslmode=verify-ca") ||
      connectionString.includes("sslmode=verify-full");
    globalThis.__examtithiPool = new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 10_000,
      ssl: useSsl ? { rejectUnauthorized: strictVerify } : undefined,
    });
  }
  return globalThis.__examtithiPool;
}

export async function dbQuery<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const pool = getDbPool();
  const result = await pool.query<T>(sql, params);
  return result.rows;
}
