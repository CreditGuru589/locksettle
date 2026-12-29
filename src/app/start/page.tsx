import { StartDeal } from "@/components/StartDeal";
import { isTemplateId } from "@/lib/templates";

export default async function StartPage({
  searchParams,
}: {
  searchParams: Promise<{ template?: string }>;
}) {
  const params = await searchParams;
  const template = params.template && isTemplateId(params.template) ? params.template : "physical";
  return <StartDeal initialTemplate={template} />;
}
