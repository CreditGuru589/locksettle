import { evidencePackage } from "@/lib/deals";
import { jsonError } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const pack = await evidencePackage(id);
    return Response.json(pack, {
      headers: {
        "content-disposition": `attachment; filename="locksettle-${id}-evidence.json"`,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return jsonError(error, message === "Deal not found" ? 404 : 400);
  }
}
