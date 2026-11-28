"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import type { GoogleAuthStatus } from "@/lib/auth/google-provider";
import { Button } from "@/components/ui/button";

interface GoogleAuthSetupModalProps {
  open: boolean;
  status: GoogleAuthStatus | null;
  onClose: () => void;
  onRetry: () => Promise<void>;
  retrying?: boolean;
  retryFeedback?: string | null;
}

export function GoogleAuthSetupModal({
  open,
  status,
  onClose,
  onRetry,
  retrying = false,
  retryFeedback = null,
}: GoogleAuthSetupModalProps) {
  const [copiedField, setCopiedField] = useState<"callback" | "origin" | null>(null);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const supabaseCallbackUrl =
    status?.supabaseCallbackUrl || "https://ufmfbsrthpjahrnawirg.supabase.co/auth/v1/callback";
  const jsOrigin =
    status?.instructions.appUrl ||
    (typeof window !== "undefined" ? window.location.origin : "http://localhost:3000");
  const supabaseDashboardUrl =
    status?.instructions.supabaseDashboardUrl ||
    "https://supabase.com/dashboard/project/ufmfbsrthpjahrnawirg/auth/providers";
  const googleConsoleUrl =
    status?.instructions.googleCloudConsoleUrl || "https://console.cloud.google.com/apis/credentials";

  async function handleCopy(text: string, field: "callback" | "origin") {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="google-setup-title"
    >
      <div className="relative my-auto max-h-[92dvh] w-full max-w-xl overflow-x-hidden overflow-y-auto rounded-2xl border border-[#2a231b] bg-[#14110e] p-4 text-[#f7f3ec] shadow-2xl shadow-black/80 sm:p-6">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close setup dialog"
          className="absolute right-3 top-3 rounded-lg p-1.5 text-[#9a9084] transition-colors hover:bg-[#211c16] hover:text-[#f7f3ec] cursor-pointer sm:right-4 sm:top-4"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#f4ba4a]/35 bg-[#f4ba4a]/12 text-[#f4ba4a] sm:h-11 sm:w-11">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1 space-y-1 pr-7">
            <h2 id="google-setup-title" className="text-base font-medium text-[#f7f3ec] sm:text-lg">
              Enable Google OAuth Provider
            </h2>
            <p className="text-xs leading-relaxed text-[#9a9084]">
              Google Sign-In is not enabled in your Supabase Auth settings yet, so QuantumHost paused
              before redirecting to an HTTP 400 error.
            </p>
          </div>
        </div>

        <div className="mt-4 flex min-w-0 items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#f4ba4a]" />
          <p className="min-w-0 flex-1 break-words font-medium text-amber-100">
            {status?.message ||
              "Supabase returned: Unsupported provider: provider is not enabled."}
          </p>
        </div>

        {retryFeedback ? (
          <div className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 py-2 text-xs text-rose-200">
            {retryFeedback}
          </div>
        ) : null}

        <div className="mt-4 space-y-3.5 sm:mt-5">
          <div className="min-w-0 space-y-3 rounded-xl border border-[#2a231b] bg-[#0e0c0a] p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#f4ba4a]">
                Configure Google Cloud + Supabase
              </span>
              <span className="shrink-0 rounded-full border border-[#2a231b] bg-[#1a1612] px-2 py-0.5 text-[10px] text-[#9a9084]">
                Official OAuth Flow
              </span>
            </div>

            <ol className="space-y-3 text-xs text-[#d6cfc5]">
              <li className="flex min-w-0 gap-2">
                <span className="shrink-0 font-semibold text-[#f4ba4a]">1.</span>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <span className="block break-words">
                    Open{" "}
                    <a
                      href={googleConsoleUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#f4ba4a] hover:underline"
                    >
                      Google Cloud Console &rarr; Credentials
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>{" "}
                    and create an <strong>OAuth 2.0 Client ID (Web application)</strong>:
                  </span>
                  <div className="space-y-1">
                    <span className="text-[11px] text-[#9a9084]">Authorized JavaScript origin:</span>
                    <div className="flex min-w-0 items-center gap-2 rounded-lg border border-[#2a231b] bg-[#14110e] px-2.5 py-1.5 font-mono text-[11px] text-[#f7f3ec]">
                      <span className="min-w-0 flex-1 truncate select-all">{jsOrigin}</span>
                      <button
                        type="button"
                        onClick={() => handleCopy(jsOrigin, "origin")}
                        className="inline-flex shrink-0 items-center gap-1 rounded border border-[#2a231b] bg-[#1f1a15] px-2 py-1 text-[10px] text-[#f7f3ec] hover:border-[#f4ba4a]/50 cursor-pointer"
                      >
                        {copiedField === "origin" ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] text-[#9a9084]">Authorized redirect URI:</span>
                    <div className="flex min-w-0 items-center gap-2 rounded-lg border border-[#2a231b] bg-[#14110e] px-2.5 py-1.5 font-mono text-[11px] text-[#f7f3ec]">
                      <span className="min-w-0 flex-1 truncate select-all">{supabaseCallbackUrl}</span>
                      <button
                        type="button"
                        onClick={() => handleCopy(supabaseCallbackUrl, "callback")}
                        className="inline-flex shrink-0 items-center gap-1 rounded border border-[#2a231b] bg-[#1f1a15] px-2 py-1 text-[10px] text-[#f7f3ec] hover:border-[#f4ba4a]/50 cursor-pointer"
                      >
                        {copiedField === "callback" ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </li>

              <li className="flex min-w-0 gap-2">
                <span className="shrink-0 font-semibold text-[#f4ba4a]">2.</span>
                <div className="min-w-0 flex-1 space-y-1">
                  <span className="block break-words">
                    Open{" "}
                    <a
                      href={supabaseDashboardUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#f4ba4a] hover:underline"
                    >
                      Supabase Authentication &rarr; Providers &rarr; Google
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                    , toggle <strong>Google enabled</strong> ON, paste your Google{" "}
                    <strong>Client ID</strong> and <strong>Client Secret</strong>, and click{" "}
                    <strong>Save</strong>.
                  </span>
                </div>
              </li>
            </ol>
          </div>
        </div>

        <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose} disabled={retrying}>
            Use Email Instead
          </Button>
          <Button type="button" onClick={onRetry} disabled={retrying}>
            {retrying ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Verify &amp; Continue with Google
          </Button>
        </div>
      </div>
    </div>
  );
}
