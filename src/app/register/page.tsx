"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { QuantumLogo } from "@/components/motion/quantum-logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validatePassword(pw: string): string | null {
  if (pw.length < 8) return "Password must be at least 8 characters.";
  if (!/[A-Z]/.test(pw)) return "Password must contain at least one uppercase letter.";
  if (!/[0-9]/.test(pw)) return "Password must contain at least one number.";
  return null;
}

export default function RegisterPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState("");

  function validate(): boolean {
    const errs: Record<string, string> = {};
    if (!fullName.trim()) errs.fullName = "Full name is required.";
    if (!EMAIL_REGEX.test(email.trim())) errs.email = "Enter a valid email address.";
    const pwErr = validatePassword(password);
    if (pwErr) errs.password = pwErr;
    if (password !== confirmPassword) errs.confirmPassword = "Passwords do not match.";
    if (!agreedToTerms) errs.terms = "You must accept the terms and conditions.";
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!validate()) return;
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: fullName.trim() },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard&type=signup`,
        },
      });
      if (signUpError) {
        if (signUpError.message.toLowerCase().includes("already registered") ||
            signUpError.message.toLowerCase().includes("user already exists")) {
          setError("An account with this email already exists. Try signing in instead.");
        } else {
          setError(signUpError.message);
        }
        return;
      }

      // If session is returned immediately (email confirmation disabled), go to dashboard
      if (data.session) {
        // Upsert profile row
        await supabase.from("profiles").upsert({
          id: data.user!.id,
          full_name: fullName.trim(),
          email: email.trim(),
        });
        toast({ title: "Account created", description: "Your QuantumHost workspace is ready.", variant: "success" });
        router.push("/dashboard");
        router.refresh();
      } else {
        // Email confirmation required
        setRegisteredEmail(email.trim());
        setConfirmationSent(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendVerification() {
    if (!registeredEmail) return;
    const supabase = createClient();
    await supabase.auth.resend({
      type: "signup",
      email: registeredEmail,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard&type=signup`,
      },
    });
    toast({ title: "Verification email resent", description: `Check ${registeredEmail} again.`, variant: "success" });
  }

  if (confirmationSent) {
    return (
      <div className="qh-grid-subtle relative flex min-h-screen flex-col items-center justify-center bg-[#0b0907] px-4 py-12 text-[#f7f3ec]">
        <div className="qh-amber-glow pointer-events-none absolute inset-0" />
        <Card className="relative z-10 w-full max-w-md border-[#2a231b] bg-[#14110e]/95 shadow-2xl shadow-black/60 backdrop-blur-md">
          <CardContent className="space-y-4 pt-8 pb-8">
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="rounded-full bg-emerald-500/15 p-4 border border-emerald-500/30">
                <CheckCircle2 className="h-8 w-8 text-emerald-400" />
              </div>
              <div>
                <h2 className="text-xl font-semibold text-[#f7f3ec]">Check your inbox</h2>
                <p className="mt-2 text-sm text-[#9a9084]">
                  We sent a verification link to{" "}
                  <span className="font-medium text-[#f4ba4a]">{registeredEmail}</span>.
                  <br />
                  Open it to activate your account before signing in.
                </p>
              </div>
              <div className="mt-2 w-full space-y-2">
                <Button asChild className="w-full">
                  <Link href="/login">Return to Sign In</Link>
                </Button>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={handleResendVerification}
                >
                  Resend verification email
                </Button>
              </div>
              <p className="text-xs text-[#7c7369] mt-1">
                Verification links expire in 24 hours. Check your spam folder if you don&apos;t see the email.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="qh-grid-subtle relative flex min-h-screen flex-col items-center justify-center bg-[#0b0907] px-4 py-12 text-[#f7f3ec]">
      <div className="qh-amber-glow pointer-events-none absolute inset-0" />

      <div className="relative z-10 mb-6 w-full max-w-md">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9a9084] transition-colors hover:text-[#f7f3ec]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to QuantumHost
        </Link>
      </div>

      <Card className="relative z-10 w-full max-w-md border-[#2a231b] bg-[#14110e]/95 shadow-2xl shadow-black/60 backdrop-blur-md">
        <CardHeader className="space-y-3 text-center">
          <div className="mx-auto flex justify-center">
            <QuantumLogo size="md" showText={false} />
          </div>
          <CardTitle className="text-xl font-medium text-[#f7f3ec]">
            Create your QuantumHost account
          </CardTitle>
          <CardDescription>
            Deploy Beyond Limits — drag-and-drop builds, live deployment URLs, and telemetry.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {error ? (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/12 p-3 text-xs text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <form onSubmit={handleRegister} className="space-y-3.5">
            {/* Full name */}
            <div className="space-y-1.5">
              <Label htmlFor="fullName">Full name</Label>
              <Input
                id="fullName"
                type="text"
                placeholder="Ada Lovelace"
                value={fullName}
                onChange={(e) => { setFullName(e.target.value); setFieldErrors((p) => ({ ...p, fullName: "" })); }}
                required
                autoComplete="name"
              />
              {fieldErrors.fullName ? <p className="text-[11px] text-rose-400">{fieldErrors.fullName}</p> : null}
            </div>

            {/* Email */}
            <div className="space-y-1.5">
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                type="email"
                placeholder="ada@quantumhost.dev"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setFieldErrors((p) => ({ ...p, email: "" })); }}
                required
                autoComplete="email"
              />
              {fieldErrors.email ? <p className="text-[11px] text-rose-400">{fieldErrors.email}</p> : null}
            </div>

            {/* Password */}
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Min 8 chars, 1 uppercase, 1 number"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setFieldErrors((p) => ({ ...p, password: "" })); }}
                  required
                  autoComplete="new-password"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9a9084] hover:text-[#f7f3ec] transition-colors"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {fieldErrors.password ? <p className="text-[11px] text-rose-400">{fieldErrors.password}</p> : null}
            </div>

            {/* Confirm password */}
            <div className="space-y-1.5">
              <Label htmlFor="confirmPassword">Confirm password</Label>
              <div className="relative">
                <Input
                  id="confirmPassword"
                  type={showConfirm ? "text" : "password"}
                  placeholder="Repeat your password"
                  value={confirmPassword}
                  onChange={(e) => { setConfirmPassword(e.target.value); setFieldErrors((p) => ({ ...p, confirmPassword: "" })); }}
                  required
                  autoComplete="new-password"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9a9084] hover:text-[#f7f3ec] transition-colors"
                  aria-label={showConfirm ? "Hide password" : "Show password"}
                >
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {fieldErrors.confirmPassword ? <p className="text-[11px] text-rose-400">{fieldErrors.confirmPassword}</p> : null}
            </div>

            {/* Terms */}
            <div className="flex items-start gap-2.5">
              <input
                id="terms"
                type="checkbox"
                checked={agreedToTerms}
                onChange={(e) => { setAgreedToTerms(e.target.checked); setFieldErrors((p) => ({ ...p, terms: "" })); }}
                className="mt-0.5 h-4 w-4 rounded border-[#26201a] bg-[#0f0c0a] accent-[#f4ba4a]"
              />
              <label htmlFor="terms" className="text-xs text-[#9a9084] leading-relaxed">
                I agree to the{" "}
                <Link href="/docs" className="font-medium text-[#f4ba4a] hover:underline">Terms of Service</Link>
                {" "}and{" "}
                <Link href="/docs" className="font-medium text-[#f4ba4a] hover:underline">Privacy Policy</Link>
              </label>
            </div>
            {fieldErrors.terms ? <p className="text-[11px] text-rose-400 -mt-2">{fieldErrors.terms}</p> : null}

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Create Account
            </Button>
          </form>

          <p className="text-center text-xs text-[#9a9084]">
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-[#f4ba4a] hover:underline">
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
