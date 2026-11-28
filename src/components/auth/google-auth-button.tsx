"use client";

import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import type { GoogleAuthStatus } from "@/lib/auth/google-provider";
import { sanitizeRelativeRedirectPath } from "@/lib/security/redirect";
import { createClient } from "@/lib/supabase/client";
import { GoogleAuthSetupModal } from "@/components/auth/google-auth-setup-modal";
import { Button } from "@/components/ui/button";

interface GoogleAuthButtonProps {
  nextPath?: string;
  disabled?: boolean;
  initialOpenSetup?: boolean;
  onError?: (message: string | null) => void;
  onLoadingChange?: (loading: boolean) => void;
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export function GoogleAuthButton({
  nextPath = "/dashboard",
  disabled = false,
  initialOpenSetup = false,
  onError,
  onLoadingChange,
}: GoogleAuthButtonProps) {
  const safeNext = sanitizeRelativeRedirectPath(nextPath, "/dashboard");
  const [oauthLoading, setOauthLoading] = useState(false);
  const [setupModalOpen, setSetupModalOpen] = useState(false);
  const [googleStatus, setGoogleStatus] = useState<GoogleAuthStatus | null>(null);
  const [retryFeedback, setRetryFeedback] = useState<string | null>(null);

  function setBusy(busy: boolean) {
    setOauthLoading(busy);
    onLoadingChange?.(busy);
  }

  useEffect(() => {
    if (!initialOpenSetup) return;
    fetch("/api/auth/google/check?fresh=1", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: GoogleAuthStatus) => {
        setGoogleStatus(data);
        setSetupModalOpen(true);
      })
      .catch(() => {
        setSetupModalOpen(true);
      });
  }, [initialOpenSetup]);

  async function startGoogleFlow(forceFresh = false) {
    onError?.(null);
    if (forceFresh) {
      setRetryFeedback(null);
    }
    setBusy(true);
    try {
      const checkRes = await fetch(`/api/auth/google/check${forceFresh ? "?fresh=1" : ""}`, {
        cache: "no-store",
      });

      if (checkRes.ok) {
        const status = (await checkRes.json()) as GoogleAuthStatus;
        setGoogleStatus(status);

        if (!status.configured) {
          setBusy(false);
          if (forceFresh) {
            setRetryFeedback(
              `Checked at ${new Date().toLocaleTimeString()}: Google OAuth is still disabled in Supabase. Save your Google Client ID & Secret in Supabase Dashboard first.`
            );
          }
          setSetupModalOpen(true);
          return;
        }
      }

      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          queryParams: {
            access_type: "offline",
            prompt: "consent",
          },
        },
      });
      if (oauthError) {
        const msg = oauthError.message.toLowerCase();
        if (msg.includes("unsupported provider") || msg.includes("not enabled")) {
          setSetupModalOpen(true);
        } else {
          onError?.(oauthError.message);
        }
        setBusy(false);
      } else {
        setSetupModalOpen(false);
      }
    } catch (err) {
      onError?.(err instanceof Error ? err.message : "Google OAuth failed.");
      setBusy(false);
    }
  }

  return (
    <>
      <GoogleAuthSetupModal
        open={setupModalOpen}
        status={googleStatus}
        onClose={() => {
          setSetupModalOpen(false);
          setRetryFeedback(null);
        }}
        onRetry={() => startGoogleFlow(true)}
        retrying={oauthLoading}
        retryFeedback={retryFeedback}
      />

      <Button
        type="button"
        variant="outline"
        className="w-full"
        onClick={() => startGoogleFlow(false)}
        disabled={oauthLoading || disabled}
      >
        {oauthLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleIcon />}
        Continue with Google
      </Button>
    </>
  );
}
