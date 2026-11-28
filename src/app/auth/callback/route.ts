import { NextResponse } from "next/server";
import { sanitizeRelativeRedirectPath } from "@/lib/security/redirect";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const oauthError = searchParams.get("error");
  const oauthErrorCode = searchParams.get("error_code");
  const oauthErrorDesc = searchParams.get("error_description");
  const safeNext = sanitizeRelativeRedirectPath(searchParams.get("next"), "/dashboard");

  if (oauthError || oauthErrorCode || oauthErrorDesc) {
    const combined = `${oauthError || ""} ${oauthErrorDesc || ""}`.toLowerCase();
    if (combined.includes("unsupported provider") || combined.includes("provider is not enabled")) {
      return NextResponse.redirect(
        `${origin}/login?error=google_setup_required&next=${encodeURIComponent(safeNext)}`
      );
    }
    const errUrl = new URL("/login", origin);
    if (oauthError) errUrl.searchParams.set("error", oauthError);
    if (oauthErrorCode) errUrl.searchParams.set("error_code", oauthErrorCode);
    if (oauthErrorDesc) errUrl.searchParams.set("error_description", oauthErrorDesc);
    return NextResponse.redirect(errUrl);
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${safeNext}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
