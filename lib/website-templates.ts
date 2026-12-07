export const WEBSITE_TEMPLATES = [
  // id stays "signuture": it is stored on tenants. Renaming it needs a migration.
  { id: "signuture", label: "Signature (current)" },
  { id: "luxe", label: "Luxe" },
  { id: "minimalist", label: "Minimalist" },
  { id: "urban", label: "Urban" },
  { id: "professional", label: "Professional" },
  { id: "playful", label: "Playful" },
] as const;

export type WebsiteTemplateId = (typeof WEBSITE_TEMPLATES)[number]["id"];

export function normalizeWebsiteTemplate(value: string | null | undefined): WebsiteTemplateId {
  if (value === "signature") return "signuture";
  if (value === "minimal") return "minimalist";

  return WEBSITE_TEMPLATES.some((template) => template.id === value)
    ? (value as WebsiteTemplateId)
    : "signuture";
}
