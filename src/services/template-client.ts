import { TemplateSchema, type TemplateInput } from "@/domain/templates";
import { CLIENT_HEADER } from "@/napster/avery-session";

type SaveInput = TemplateInput | { name: string; fromCurrentInspection: true };

async function requestTemplate(url: string, method: string, input?: SaveInput) {
  const response = await fetch(url, {
    method,
    headers: { ...CLIENT_HEADER, "Content-Type": "application/json" },
    ...(input ? { body: JSON.stringify(input) } : {}),
  }).catch(() => null);
  const body = await response?.json().catch(() => null);
  if (!response?.ok) {
    const messages: Record<string, string> = {
      TEMPLATE_LIMIT: "You have 50 templates. Delete one before creating another.",
      MEMBER_ACCOUNT_REQUIRED: "Sign in with a member account to manage templates.",
      AUTH_REQUIRED: "Your session expired. Sign in again to save your template.",
      TEMPLATE_NOT_FOUND: "This template is no longer available. Reload the page to update your list.",
      INVALID_INPUT: "Check the template limits: name 60 characters, description 200, 1–30 rooms, room names 40, and 1–30 items per room with labels up to 80 characters.",
    };
    throw new Error(messages[body?.error] ?? "Couldn't save the change. Please try again.");
  }
  return body;
}

export async function saveTemplate(input: SaveInput, id?: string) {
  const body = await requestTemplate(id ? `/api/templates/${encodeURIComponent(id)}` : "/api/templates", id ? "PUT" : "POST", input);
  const parsed = TemplateSchema.safeParse(body?.template);
  if (!parsed.success) throw new Error("The server returned an invalid template. Reload the page to check whether it saved.");
  return parsed.data;
}

export async function removeTemplate(id: string) {
  const body = await requestTemplate(`/api/templates/${encodeURIComponent(id)}`, "DELETE");
  if (body?.ok !== true) throw new Error("Couldn't confirm deletion. Reload the page to check your templates.");
}
