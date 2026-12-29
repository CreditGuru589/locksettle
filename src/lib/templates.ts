export const TEMPLATES = [
  {
    id: "physical",
    name: "Vehicle Sale",
    short: "Cars, trucks, and titled vehicles",
    detail: "A $15,000 RLUSD vehicle sale with tracked delivery and a buyer inspection window.",
    proofLabel: "Carrier tracking and inspection notes",
  },
  {
    id: "digital",
    name: "Domain Name Sale",
    short: "Domains and digital transfers",
    detail: "A $2,500 RLUSD domain sale with registrar transfer proof before release.",
    proofLabel: "Transfer URL and registrar proof",
  },
  {
    id: "services",
    name: "Freelance Milestone",
    short: "Freelance, agency, and delivery milestones",
    detail: "A $500 RLUSD milestone with deliverable proof and buyer approval.",
    proofLabel: "Deliverable link and milestone notes",
  },
  {
    id: "custom",
    name: "High-Value Goods",
    short: "Watches, equipment, and other high-value items",
    detail: "An $8,000 RLUSD high-value goods sale with inspection proof before release.",
    proofLabel: "Delivery notes and supporting links",
  },
] as const;

export type TemplateId = (typeof TEMPLATES)[number]["id"];

export function isTemplateId(value: string): value is TemplateId {
  return TEMPLATES.some((template) => template.id === value);
}

export function templateById(id: TemplateId) {
  return TEMPLATES.find((template) => template.id === id) ?? TEMPLATES[3];
}
