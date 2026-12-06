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
      max: 2,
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
  try {
    const result = await pool.query<T>(sql, params);
    return result.rows;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      msg.includes("MaxClientsInSessionMode") ||
      msg.includes("Connection terminated") ||
      msg.includes("timeout")
    ) {
      await new Promise((resolve) => setTimeout(resolve, 150));
      const retry = await pool.query<T>(sql, params);
      return retry.rows;
    }
    throw err;
  }
}
