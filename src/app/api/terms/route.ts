import { draftDealTerms } from "@/lib/deal-engine";
import { jsonError, readInspectionDays, readPrice, readString, readTemplate } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const terms = draftDealTerms({
      template: readTemplate(body.template),
      title: readString(body.title, "Item or service", 3, 120),
      description: readString(body.description, "Description", 10, 2000),
      priceUsd: readPrice(body.priceUsd),
      inspectionDays: readInspectionDays(body.inspectionDays),
    });
    return Response.json({ terms });
  } catch (error) {
    return jsonError(error);
  }
}
