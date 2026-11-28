"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useClientAuth } from "@/lib/supabase/use-client-auth";
import { Button, type ButtonProps } from "@/components/ui/button";

interface AuthAwareCtaButtonProps extends Omit<ButtonProps, "asChild"> {
  guestHref: string;
  guestLabel: string;
  authHref: string;
  authLabel: string;
  showArrow?: boolean;
}

export function AuthAwareCtaButton({
  guestHref,
  guestLabel,
  authHref,
  authLabel,
  showArrow = true,
  ...buttonProps
}: AuthAwareCtaButtonProps) {
  const isAuth = useClientAuth(false);

  return (
    <Button asChild {...buttonProps}>
      <Link href={isAuth ? authHref : guestHref}>
        {isAuth ? authLabel : guestLabel}
        {showArrow ? <ArrowRight className="h-4 w-4" /> : null}
      </Link>
    </Button>
  );
}
