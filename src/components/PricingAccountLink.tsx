"use client";

import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

const LINK_CLASS = "inline-flex min-h-11 items-center text-sm text-mint hover:underline";

/**
 * The pricing page header link. The page itself is static and public, so it renders "Sign in" first; once the
 * browser finds a member session (not a guest), the link becomes "Back to app". Reads the local session only,
 * with no network request.
 */
export function PricingAccountLink() {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    let active = true;
    supabase.auth.getSession()
      .then(({ data }) => {
        const user = data.session?.user;
        if (active) setSignedIn(Boolean(user && !user.is_anonymous));
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  return signedIn
    ? <a href="/" className={LINK_CLASS}>Back to app</a>
    : <a href="/login" className={LINK_CLASS}>Sign in</a>;
}
