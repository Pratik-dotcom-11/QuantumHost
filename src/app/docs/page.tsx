import Link from "next/link";
import {
  BookOpen,
  Cpu,
  Database,
  Globe,
  Lock,
  Sparkles,
  Terminal,
} from "lucide-react";
import { AuthAwareCtaButton } from "@/components/auth/auth-aware-link";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import {
  ScrollReveal,
  SpotlightCard,
  StaggerGroup,
  StaggerItem,
} from "@/components/motion/primitives";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const DOC_SECTIONS = [
  {
    id: "architecture",
    icon: Cpu,
    title: "System Architecture",
    file: "docs/ARCHITECTURE.md",
    summary:
      "12 separated subsystems separating the Next.js control plane from Redis/BullMQ orchestration, isolated build workers, and Cloudflare R2/edge delivery.",
  },
  {
    id: "lifecycle",
    icon: Terminal,
    title: "Deployment Lifecycle & Guide",
    file: "docs/DEPLOYMENT_GUIDE.md",
    summary:
      "Drag-and-drop ZIP/folder extraction, static & framework validation, isolated sandbox builds, immutable uploads, atomic promotion, and rollbacks.",
  },
  {
    id: "database",
    icon: Database,
    title: "Database Schema & RLS",
    file: "docs/DATABASE_SCHEMA.md",
    summary:
      "Supabase PostgreSQL 17 tables, project_uploads metadata, monotonic deployment numbering triggers, and strict per-tenant Row Level Security policies.",
  },
  {
    id: "security",
    icon: Lock,
    title: "Security Architecture",
    file: "docs/SECURITY.md",
    summary:
      "Google OAuth with Supabase RLS, Zip-Slip archive traversal guards, AES-256-GCM secret encryption, worker env sanitization, and log redaction.",
  },
  {
    id: "hosting",
    icon: Globe,
    title: "Hosting & Provider Research",
    file: "docs/PROVIDER_RESEARCH.md",
    summary:
      "Provider-independent static hosting across Cloudflare Pages Direct Upload, QuantumHost Edge, Cloudflare R2 / Supabase Storage, and TLS verification.",
  },
  {
    id: "api",
    icon: Sparkles,
    title: "REST API & Environment Reference",
    file: "docs/API_DOCUMENTATION.md",
    summary:
      "Authenticated control-plane endpoints for uploads, deployments, domains, monitoring probes, metered usage, and AI diagnostics.",
  },
];

export default function DocsPage() {
  return (
    <div className="min-h-screen bg-[#0b0907] text-[#f7f3ec]">
      <PublicHeader />

      <main className="mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-20">
        <ScrollReveal className="max-w-3xl">
          <Badge>
            <BookOpen className="h-3.5 w-3.5" />
            QuantumHost Documentation
          </Badge>
          <h1 className="font-display mt-5 text-4xl font-medium tracking-[-0.025em] text-[#f7f3ec]">
            Developer &amp; Infrastructure Reference
          </h1>
          <p className="mt-3 text-sm text-[#9a9084] sm:text-base">
            Explore the technical specifications, API contracts, security boundaries, and deployment
            workflows powering QuantumHost.
          </p>
        </ScrollReveal>

        <StaggerGroup className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3" viewport={false} stagger={0.055}>
          {DOC_SECTIONS.map((doc) => {
            const Icon = doc.icon;
            return (
              <StaggerItem key={doc.id} className="flex">
                <SpotlightCard className="w-full">
                  <Card id={doc.id} className="h-full border-0 bg-transparent shadow-none">
                    <CardHeader>
                      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-[#d49b4b]/30 bg-[#2a1d0e]/70 text-[#f4ba4a]">
                        <Icon className="h-5 w-5" />
                      </div>
                      <CardTitle>{doc.title}</CardTitle>
                      <CardDescription className="font-mono text-[11px] text-[#f4ba4a]">
                        {doc.file}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <p className="text-xs leading-relaxed text-[#9a9084]">{doc.summary}</p>
                    </CardContent>
                  </Card>
                </SpotlightCard>
              </StaggerItem>
            );
          })}
        </StaggerGroup>

        <ScrollReveal className="mt-12">
          <div className="relative overflow-hidden rounded-3xl border border-[#2c2319] bg-[#14110e] p-8 text-[#f7f3ec] shadow-2xl">
          <div className="qh-amber-glow pointer-events-none absolute inset-0" />
          <div className="relative z-10">
            <div className="flex items-center gap-2 text-base font-medium text-[#f7f3ec]">
              <Globe className="h-5 w-5 text-[#f4ba4a]" />
              Quickstart: Deploy Your First Project
            </div>
            <p className="mt-1 text-xs text-[#9a9084]">
              Follow these steps to configure credentials and launch your first isolated build.
            </p>
            <ol className="mt-5 list-decimal space-y-2 pl-5 text-xs leading-relaxed text-[#d7cfc3] sm:text-sm">
              <li>
                Create a QuantumHost account via{" "}
                <Link href="/register" className="text-[#f4ba4a] hover:underline">
                  /register
                </Link>{" "}
                or sign in with Google.
              </li>
              <li>
                Open{" "}
                <Link href="/projects/new" className="text-[#f4ba4a] hover:underline">
                  New Deployment
                </Link>{" "}
                and drag-and-drop your frontend project folder or ZIP archive.
              </li>
              <li>
                Review automated validation &amp; Deploy Intelligence warnings, adjust build settings
                or encrypted environment variables if needed, and launch deployment.
              </li>
              <li>
                Monitor real-time build logs, receive your verified live URL, and attach custom domains
                or run uptime health checks.
              </li>
            </ol>

            <div className="mt-6">
              <AuthAwareCtaButton
                size="sm"
                guestHref="/register"
                guestLabel="Create Account"
                authHref="/projects/new"
                authLabel="Import Repository"
              />
            </div>
          </div>
          </div>
        </ScrollReveal>
      </main>
      <PublicFooter />
    </div>
  );
}
