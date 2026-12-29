import { sql } from "./db";

export async function enforceRateLimit(key: string, limit: number, windowMinutes: number): Promise<void> {
  const rows = await sql<{ count: number }>(
    `insert into rate_limits (key, window_start, count)
     values ($1, now(), 1)
     on conflict (key) do update set
       count = case
         when rate_limits.window_start < now() - ($2::text || ' minutes')::interval then 1
         else rate_limits.count + 1
       end,
       window_start = case
         when rate_limits.window_start < now() - ($2::text || ' minutes')::interval then now()
         else rate_limits.window_start
       end
     returning count`,
    [key, String(windowMinutes)],
  );
  const count = Number(rows[0]?.count ?? 1);
  if (count > limit) {
    throw new Error("Too many requests. Wait a few minutes and try again.");
  }
}
