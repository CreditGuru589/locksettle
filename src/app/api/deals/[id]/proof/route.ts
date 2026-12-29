import { requireDealRole } from "@/lib/deal-auth";
import { submitProof } from "@/lib/deals";
import { enforceRateLimit } from "@/lib/rate-limit";
import { jsonError, readOptionalUrl, readString } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await enforceRateLimit("deals:global", 30, 60);
    const { id } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;
    await requireDealRole(id, body.sellerToken, "seller");
    const notes = readString(body.notes, "Delivery notes", 8, 2000);
    const carrier = typeof body.carrier === "string" ? body.carrier.trim().slice(0, 80) : "";
    const trackingNumber =
      typeof body.trackingNumber === "string" ? body.trackingNumber.trim().slice(0, 80) : "";
    const transferUrl = readOptionalUrl(body.transferUrl, "Transfer URL");
    const deal = await submitProof(id, {
      notes,
      carrier: carrier || undefined,
      trackingNumber: trackingNumber || undefined,
      transferUrl: transferUrl || undefined,
    });
    return Response.json({ deal });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return jsonError(error, message === "Deal not found" ? 404 : 400);
  }
}
