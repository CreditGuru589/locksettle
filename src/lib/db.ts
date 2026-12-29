// Database access for LockSettle on Cloudflare Pages.
// Deals are stored in the Cloudflare D1 database bound as DB on the Pages project.

type D1Like = {
  prepare(query: string): {
    bind(...values: unknown[]): { all<T>(): Promise<{ results: T[] }> };
  };
};

async function getD1(): Promise<D1Like | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const env = getCloudflareContext().env as unknown as { DB?: D1Like };
    return env.DB ?? null;
  } catch {
    return null;
  }
}

// Translate the Postgres dialect used by the app to SQLite (Cloudflare D1).
function toSqlite(text: string): string {
  return text
    .replace(/now\(\)\s*-\s*\(\$(\d+)::text\s*\|\|\s*' minutes'\)::interval/g,
      "strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-' || ?$1 || ' minutes')")
    .replace(/\$(\d+)::(jsonb|text)/g, "?$1")
    .replace(/\$(\d+)/g, "?$1")
    .replace(/\bnow\(\)/g, "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')");
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const d1 = await getD1();
  if (!d1) {
    throw new Error("Database is not available: bind a Cloudflare D1 database as DB");
  }
  const bound = params.map((p) => (p === undefined ? null : p));
  const stmt = d1.prepare(toSqlite(text));
  const result = await (bound.length ? stmt.bind(...bound) : stmt.bind()).all<T>();
  return result.results;
}
