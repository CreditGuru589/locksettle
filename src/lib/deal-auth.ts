import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { sql } from "./db";

export type DealRole = "buyer" | "seller";

export function newActionToken(): string {
  return randomBytes(24).toString("base64url");
}

export function hashActionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function requireDealRole(
  dealId: string,
  token: unknown,
  role: DealRole | "party",
): Promise<DealRole> {
  if (typeof token !== "string" || token.length < 16 || token.length > 80) {
    throw new AuthError("This action needs the buyer or seller approval key from the browser that opened the deal");
  }
  const rows = await sql<{ buyer_token_hash: string | null; seller_token_hash: string | null }>(
    `select buyer_token_hash, seller_token_hash from deals where id = $1`,
    [dealId],
  );
  const row = rows[0];
  if (!row) throw new Error("Deal not found");
  const presented = hashActionToken(token);
  const buyerMatch = row.buyer_token_hash ? hashesEqual(presented, row.buyer_token_hash) : false;
  const sellerMatch = row.seller_token_hash ? hashesEqual(presented, row.seller_token_hash) : false;
  if (role === "buyer" && buyerMatch) return "buyer";
  if (role === "seller" && sellerMatch) return "seller";
  if (role === "party" && buyerMatch) return "buyer";
  if (role === "party" && sellerMatch) return "seller";
  throw new AuthError("This action needs the buyer or seller approval key from the browser that opened the deal");
}

export async function requireBothDealRoles(
  dealId: string,
  buyerToken: unknown,
  sellerToken: unknown,
): Promise<void> {
  await requireDealRole(dealId, buyerToken, "buyer");
  await requireDealRole(dealId, sellerToken, "seller");
}

export class AuthError extends Error {
  status = 401;
}

function hashesEqual(left: string, right: string): boolean {
  const a = Buffer.from(left, "hex");
  const b = Buffer.from(right, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
