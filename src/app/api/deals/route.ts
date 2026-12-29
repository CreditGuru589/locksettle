import { createLockedDeal } from "@/lib/deals";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  jsonError,
  readCurrency,
  readInspectionDays,
  readPrice,
  readSettlementMode,
  readString,
  readTemplate,
} from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;

export async function POST(request: Request) {
  try {
    await enforceRateLimit("deals:global", 30, 60);
    const body = (await request.json()) as Record<string, unknown>;
    const sessionId = readString(body.sessionId, "Wallet session", 8, 40);
    const currency = readCurrency(body.currency);
    const created = await createLockedDeal({
      sessionId,
      template: readTemplate(body.template),
      title: readString(body.title, "Item or service", 3, 120),
      description: readString(body.description, "Description", 10, 2000),
      priceUsd: readPrice(body.priceUsd),
      inspectionDays: readInspectionDays(body.inspectionDays),
      demoCancelWindow: body.demoCancelWindow === true,
      currency,
      settlementMode: readSettlementMode(body.settlementMode, currency),
    });
    return Response.json(created);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "Deal not found" ? 404 : message.startsWith("Too many requests") ? 429 : 400;
    return jsonError(error, status);
  }
}
