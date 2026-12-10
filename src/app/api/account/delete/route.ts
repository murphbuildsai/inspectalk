import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 100;

/** Account lifecycle only: inspection edits still go through the domain engine. */
export async function POST(request: Request) {
  const auth = await requireUser(request);
  if (auth.error) return auth.error;
  const { supabase, user } = auth;
  const fail = (error: string) => NextResponse.json({ error }, { status: 502 });

  try {
    const { data: profile, error: profileError } = await supabase
      .from("profiles").select("is_demo").eq("id", user.id).single();
    if (profileError) return fail("ACCOUNT_LOOKUP_FAILED");
    if (!profile || profile.is_demo || user.is_anonymous) {
      return NextResponse.json({ error: "MEMBER_ACCOUNT_REQUIRED" }, { status: 403 });
    }

    const bucket = supabase.storage.from("finding-photos");
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data: inspections, error } = await supabase.from("inspections")
        .select("id").eq("owner_id", user.id).order("id").range(offset, offset + PAGE_SIZE - 1);
      if (error || !inspections) return fail("PHOTO_CLEANUP_FAILED");

      for (const inspection of inspections) {
        // List actual objects, including uploads orphaned before attachment to a finding.
        // Finish pagination before removing objects, so deletion cannot shift the offsets.
        const paths: string[] = [];
        for (let photoOffset = 0; ; photoOffset += PAGE_SIZE) {
          const { data: photos, error: listError } = await bucket.list(inspection.id, {
            limit: PAGE_SIZE, offset: photoOffset, sortBy: { column: "name", order: "asc" },
          });
          if (listError || !photos) return fail("PHOTO_CLEANUP_FAILED");
          for (const photo of photos) paths.push(`${inspection.id}/${photo.name}`);
          if (photos.length < PAGE_SIZE) break;
        }
        for (let start = 0; start < paths.length; start += PAGE_SIZE) {
          const { error: removeError } = await bucket.remove(paths.slice(start, start + PAGE_SIZE));
          if (removeError) return fail("PHOTO_CLEANUP_FAILED");
        }
      }
      if (inspections.length < PAGE_SIZE) break;
    }

    const { error: deleteError } = await supabase.rpc("delete_my_account");
    if (deleteError) return fail("ACCOUNT_DELETE_FAILED");
  } catch {
    return fail("ACCOUNT_DELETE_FAILED");
  }

  // Auth deletion revokes the account. Local scope clears this browser's cookies even if
  // the now-deleted user's token is refused by Auth or its network request fails.
  await supabase.auth.signOut({ scope: "local" });
  return NextResponse.json({ ok: true });
}
