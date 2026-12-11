import { TemplateIdSchema, TemplateInputSchema } from "@/domain/templates";
import { deleteTemplate, updateTemplate } from "@/server/inspections/service";
import { requireTemplateMember, templateFailure, templateJson } from "@/server/templates-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

function invalidId(id: string) {
  if (id.startsWith("builtin-")) return templateJson({ error: "BUILTIN_TEMPLATE_READ_ONLY" }, 400);
  if (!TemplateIdSchema.safeParse(id).success) return templateJson({ error: "INVALID_TEMPLATE_ID" }, 400);
  return null;
}

export async function PUT(request: Request, context: Context) {
  try {
    const auth = await requireTemplateMember(request);
    if (auth.error) return auth.error;
    const { id } = await context.params;
    const invalid = invalidId(id);
    if (invalid) return invalid;
    const parsed = TemplateInputSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return templateJson({ error: "INVALID_INPUT", issues: parsed.error.issues }, 400);
    return templateJson({ template: await updateTemplate(auth.supabase, auth.user.id, id, parsed.data) });
  } catch (error) {
    return templateFailure(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  try {
    const auth = await requireTemplateMember(request);
    if (auth.error) return auth.error;
    const { id } = await context.params;
    const invalid = invalidId(id);
    if (invalid) return invalid;
    await deleteTemplate(auth.supabase, auth.user.id, id);
    return templateJson({ ok: true });
  } catch (error) {
    return templateFailure(error);
  }
}
