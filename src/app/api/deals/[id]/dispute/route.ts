import { requireDealRole } from "@/lib/deal-auth";
import { openDispute, withdrawDispute } from "@/lib/deals";
import { enforceRateLimit } from "@/lib/rate-limit";
import { jsonError, readString } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await enforceRateLimit("deals:global", 30, 60);
    const { id } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;
    if (body.action === "withdraw") {
      await requireDealRole(id, body.partyToken, "party");
      const deal = await withdrawDispute(id);
      return Response.json({ deal });
    }
    const openedBy = body.openedBy === "seller" ? "seller" : "buyer";
    await requireDealRole(id, openedBy === "seller" ? body.sellerToken : body.buyerToken, openedBy);
    const deal = await openDispute(id, {
      openedBy,
      reason: readString(body.reason, "Dispute reason", 8, 500),
      evidenceNotes: readString(body.evidenceNotes, "Evidence notes", 8, 2000),
    });
    return Response.json({ deal });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return jsonError(error, message === "Deal not found" ? 404 : 400);
  }
}
