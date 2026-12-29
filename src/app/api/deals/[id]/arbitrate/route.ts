import { requireBothDealRoles } from "@/lib/deal-auth";
import { releaseDisputedDeal } from "@/lib/deals";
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
    await requireBothDealRoles(id, body.buyerToken, body.sellerToken);
    const deal = await releaseDisputedDeal(id);
    return Response.json({ deal });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "Deal not found" ? 404 : message.startsWith("Too many requests") ? 429 : 400;
    return jsonError(error, status);
  }
}
