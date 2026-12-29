import { MAX_SALE_USD, MIN_SALE_USD, clampSaleAmount } from "./fees";
import { isTemplateId, type TemplateId } from "./templates";

export function readString(value: unknown, field: string, min: number, max: number): string {
  if (typeof value !== "string") throw new Error(`${field} is required`);
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) {
    throw new Error(`${field} must be between ${min} and ${max} characters`);
  }
  return trimmed;
}

export function readTemplate(value: unknown): TemplateId {
  if (typeof value !== "string" || !isTemplateId(value)) {
    throw new Error("Choose one of the four sale templates");
  }
  return value;
}

export function readPrice(value: unknown): number {
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(amount) || amount < MIN_SALE_USD || amount > MAX_SALE_USD) {
    throw new Error(`Sale amount must be between $${MIN_SALE_USD} and $${MAX_SALE_USD.toLocaleString("en-US")}`);
  }
  return clampSaleAmount(amount);
}

export function readCurrency(value: unknown): "RLUSD" | "XRP" {
  if (value == null || value === "") return "RLUSD";
  if (value === "RLUSD" || value === "XRP") return value;
  throw new Error("Choose RLUSD or XRP");
}

export function readSettlementMode(value: unknown, currency: "RLUSD" | "XRP"): "token_escrow" | "multisig" | "xrp_escrow" {
  if (currency === "XRP") return "xrp_escrow";
  if (value == null || value === "" || value === "token_escrow") return "token_escrow";
  if (value === "multisig") return "multisig";
  throw new Error("Choose Token Escrow or the 2-of-3 Multi-Sig Vault");
}

export function readInspectionDays(value: unknown): number {
  const days = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(days) || days < 1 || days > 14) {
    throw new Error("Inspection window must be a whole number of days from 1 to 14");
  }
  return days;
}

export function readOptionalUrl(value: unknown, field: string): string {
  if (value == null || value === "") return "";
  if (typeof value !== "string") throw new Error(`${field} must be a URL`);
  const trimmed = value.trim();
  if (!trimmed) return "";
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`${field} must be a valid URL`);
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(`${field} must start with http:// or https://`);
  }
  if (trimmed.length > 500) throw new Error(`${field} is too long`);
  return trimmed;
}

export function jsonError(error: unknown, status = 400): Response {
  const message = error instanceof Error ? error.message : "Request failed";
  const safe = message.replace(/sEd[1-9A-HJ-NP-Za-km-z]{20,}/g, "[redacted]");
  const authStatus =
    error && typeof error === "object" && "status" in error && error.status === 401 ? 401 : status;
  return Response.json({ error: safe }, { status: authStatus });
}
