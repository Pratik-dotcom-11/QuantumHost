import { requirePageUser } from "@/lib/auth";
import { decryptSecret, maskSecret } from "@/lib/crypto";
import type { AiProviderType } from "@/types/database";
import { SettingsClient } from "@/components/settings/settings-client";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { supabase, user } = await requirePageUser();

  const [{ data: profile }, { data: aiRow }] = await Promise.all([
    supabase
      .from("profiles")
      .select("email, full_name, plan")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("ai_configurations")
      .select("provider, model, base_url, encrypted_api_key, is_enabled")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  const authProviders = Array.isArray(user.app_metadata?.providers)
    ? (user.app_metadata.providers as string[])
    : user.app_metadata?.provider
    ? [String(user.app_metadata.provider)]
    : ["email"];

  let maskedKey: string | null = null;
  if (aiRow?.encrypted_api_key) {
    try {
      maskedKey = maskSecret(decryptSecret(aiRow.encrypted_api_key));
    } catch {
      maskedKey = "••••••";
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-medium tracking-[-0.025em] text-[#f7f3ec]">
          Account Settings
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your profile, Google authentication, account security, and AI build diagnostics credentials.
        </p>
      </div>
      <SettingsClient
        initialProfile={{
          email: profile?.email || user.email || "",
          fullName: profile?.full_name || user.email?.split("@")[0] || "Developer",
          plan: profile?.plan || "developer",
        }}
        authProviders={authProviders}
        initialAiConfig={{
          provider: (aiRow?.provider || process.env.AI_PROVIDER || "gemini") as AiProviderType,
          model: aiRow?.model || process.env.AI_MODEL || "gemini-2.5-flash",
          baseUrl: aiRow?.base_url || process.env.AI_BASE_URL || null,
          hasUserApiKey: Boolean(aiRow?.encrypted_api_key),
          maskedKey,
          isEnabled: aiRow?.is_enabled ?? true,
        }}
        serverAiConfigured={Boolean(process.env.AI_API_KEY?.trim())}
      />
    </div>
  );
}
