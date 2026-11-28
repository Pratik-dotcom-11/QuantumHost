import { NextResponse } from "next/server";
import { checkGoogleAuthStatus } from "@/lib/auth/google-provider";
import { resolveRequestAppUrl } from "@/lib/env";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const fresh = url.searchParams.get("fresh") === "1";
  const origin = resolveRequestAppUrl(request);

  const status = await checkGoogleAuthStatus(fresh, origin);
  return NextResponse.json(status, {
    status: 200,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
