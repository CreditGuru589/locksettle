import { requireDealRole } from "@/lib/deal-auth";
import { cancelDeal } from "@/lib/deals";
import { enforceRateLimit } from "@/lib/rate-limit";
import { jsonError } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await enforceRateLimit("release:global", 30, 60);
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    await requireDealRole(id, body.buyerToken, "buyer");
    const deal = await cancelDeal(id);
    return Response.json({ deal });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return jsonError(error, message === "Deal not found" ? 404 : 400);
  }
}
