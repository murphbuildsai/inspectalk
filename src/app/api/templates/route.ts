import { CreateTemplateInputSchema, TemplateInputSchema } from "@/domain/templates";
import { withAdditions } from "@/domain/additions";
import { propertyOf } from "@/domain/property";
import { requireUser } from "@/server/auth";
import { createTemplate, getOrCreateCurrentInspection, listTemplates } from "@/server/inspections/service";
import { requireTemplateMember, templateFailure, templateJson } from "@/server/templates-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET: built-in templates plus the caller's own (D-072). */
export async function GET(request: Request) {
  try {
    const auth = await requireUser(request);
    if (auth.error) {
      auth.error.headers.set("Cache-Control", "no-store");
      return auth.error;
    }
    return templateJson(await listTemplates(auth.supabase));
  } catch (error) {
    return templateFailure(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireTemplateMember(request);
    if (auth.error) return auth.error;
    const parsed = CreateTemplateInputSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return templateJson({ error: "INVALID_INPUT", issues: parsed.error.issues }, 400);
    let input;
    if ("fromCurrentInspection" in parsed.data) {
      const inspection = await getOrCreateCurrentInspection(auth.supabase, auth.user.id);
      const property = withAdditions(propertyOf(inspection), inspection);
      const copied = TemplateInputSchema.safeParse({
        name: parsed.data.name,
        rooms: property.rooms.map((room) => ({ name: room.name, items: room.checklist.map((item) => item.label) })),
      });
      if (!copied.success) return templateJson({ error: "INVALID_INPUT", message: "The current inspection exceeds the template limits.", issues: copied.error.issues }, 400);
      input = copied.data;
    } else {
      input = parsed.data;
    }
    return templateJson({ template: await createTemplate(auth.supabase, auth.user.id, input) }, 201);
  } catch (error) {
    return templateFailure(error);
  }
}
