import { NextResponse } from "next/server";
import { sanitizeRelativeRedirectPath } from "@/lib/security/redirect";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const type = searchParams.get("type"); // "signup", "recovery", "email_change"
  const oauthError = searchParams.get("error");
  const oauthErrorCode = searchParams.get("error_code");
  const oauthErrorDesc = searchParams.get("error_description");
  const safeNext = sanitizeRelativeRedirectPath(searchParams.get("next"), "/dashboard");

  // Handle error redirects from Supabase
  if (oauthError || oauthErrorCode || oauthErrorDesc) {
    const errUrl = new URL("/login", origin);
    if (oauthError) errUrl.searchParams.set("error", oauthError);
    if (oauthErrorCode) errUrl.searchParams.set("error_code", oauthErrorCode);
    if (oauthErrorDesc) errUrl.searchParams.set("error_description", oauthErrorDesc);
    return NextResponse.redirect(errUrl);
  }

  // Handle PKCE code exchange (Supabase email verification, password recovery, etc.)
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // For password recovery, redirect to reset-password page
      if (type === "recovery") {
        return NextResponse.redirect(`${origin}/reset-password`);
      }
      // For email verification (signup), redirect to dashboard
      return NextResponse.redirect(`${origin}${safeNext}`);
    }
    // Exchange failed — link may have expired or been used already
    const errUrl = new URL("/login", origin);
    errUrl.searchParams.set("error", "auth_link_invalid");
    errUrl.searchParams.set("error_description",
      type === "recovery"
        ? "Your password reset link has expired or is invalid. Please request a new one."
        : "Your verification link has expired or is invalid. Please sign up again or request a new verification email."
    );
    return NextResponse.redirect(errUrl);
  }

  // No code provided — redirect with error
  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
