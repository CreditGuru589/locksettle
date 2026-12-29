import { requireDealRole } from "@/lib/deal-auth";
import { releaseDeal } from "@/lib/deals";
import { enforceRateLimit } from "@/lib/rate-limit";
import { jsonError } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await enforceRateLimit("release:global", 30, 60);
    const { id } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;
    await requireDealRole(id, body.buyerToken, "buyer");
    const deal = await releaseDeal(id, {
      checklistConfirmed: body.checklistConfirmed === true,
      checkedCount: typeof body.checkedCount === "number" ? body.checkedCount : 0,
    });
    return Response.json({ deal });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "Deal not found" ? 404 : message.startsWith("Too many requests") ? 429 : 400;
    return jsonError(error, status);
  }
}
