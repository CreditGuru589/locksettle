import { getPublicDeal } from "@/lib/deals";
import { jsonError } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const deal = await getPublicDeal(id);
    return Response.json({ deal });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return jsonError(error, message === "Deal not found" ? 404 : 400);
  }
}
