import { createClient, type Client as LibsqlClient, type InValue } from "@libsql/client";

// Single shared Turso/libSQL client — the SAME database the Galaxy bot-server uses.
// One source of truth across the bots, Nova, and this dashboard.
let _client: LibsqlClient | null = null;

export function db(): LibsqlClient {
  if (_client) return _client;
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;
  if (!url) {
    throw new Error(
      "TURSO_DATABASE_URL is not set. Add it (and TURSO_AUTH_TOKEN) to .env.local or Vercel env."
    );
  }
  _client = createClient({ url, authToken });
  return _client;
}

// Small helpers so route code stays terse.
export async function all<T = any>(sql: string, args: InValue[] = []): Promise<T[]> {
  const rs = await db().execute({ sql, args });
  return rs.rows as unknown as T[];
}

export async function one<T = any>(sql: string, args: InValue[] = []): Promise<T | null> {
  const rows = await all<T>(sql, args);
  return rows.length ? rows[0] : null;
}

export async function run(sql: string, args: InValue[] = []) {
  return db().execute({ sql, args });
}

export async function batch(statements: { sql: string; args?: InValue[] }[]) {
  return db().batch(
    statements.map((s) => ({ sql: s.sql, args: s.args ?? [] })),
    "write"
  );
}
