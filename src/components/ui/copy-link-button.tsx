"use client";

import React, { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

function resolveAbsoluteCopyUrl(rawUrl: string): string {
  if (/^https?:\/\//i.test(rawUrl)) return rawUrl;
  if (typeof window !== "undefined") {
    const cleanPath = rawUrl.startsWith("/") ? rawUrl : `/${rawUrl}`;
    return `${window.location.origin}${cleanPath}`;
  }
  return rawUrl;
}

export function CopyLinkButton({
  url,
  label = "Copy Link",
  copiedLabel = "Copied",
  toastTitle = "Project link copied",
  variant = "outline",
  size = "sm",
  className,
}: {
  url: string;
  label?: string;
  copiedLabel?: string;
  toastTitle?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
}) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const absoluteUrl = resolveAbsoluteCopyUrl(url);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(absoluteUrl);
      } else {
        const area = document.createElement("textarea");
        area.value = absoluteUrl;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        document.body.removeChild(area);
      }
      setCopied(true);
      toast({
        title: toastTitle,
        description: absoluteUrl,
        variant: "success",
      });
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({
        title: "Copy failed",
        description: `Copy manually: ${absoluteUrl}`,
        variant: "error",
      });
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={handleCopy}
      className={cn(
        copied && "border-emerald-500/45 bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/15",
        className
      )}
      aria-label={`Copy link ${url}`}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? copiedLabel : label}
    </Button>
  );
}
