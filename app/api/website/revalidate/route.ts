import { NextRequest, NextResponse } from "next/server";
import { WEBSITE_CONFIG } from "@/lib/website/config";
import { VenueSlug } from "@/lib/types";

// Server-side hop to the venue site's /api/revalidate, so the shared secret
// never reaches the browser. middleware.ts already requires a signed-in
// dashboard user for every /api route.
const SECRETS: Partial<Record<VenueSlug, string | undefined>> = {
  vicar: process.env.VICAR_REVALIDATE_SECRET,
};

export async function POST(request: NextRequest) {
  const venue = request.nextUrl.searchParams.get("venue") as VenueSlug | null;
  const config = venue ? WEBSITE_CONFIG[venue] : undefined;
  const secret = venue ? SECRETS[venue] : undefined;

  if (!venue || !config) return NextResponse.json({ error: "No website for this venue" }, { status: 404 });
  if (!secret) return NextResponse.json({ error: "Revalidate secret not set" }, { status: 501 });

  try {
    const res = await fetch(`${config.siteUrl.replace(/\/$/, "")}/api/revalidate`, {
      method: "POST",
      headers: { "x-revalidate-secret": secret },
      cache: "no-store",
    });
    return NextResponse.json({ ok: res.ok }, { status: res.ok ? 200 : 502 });
  } catch {
    return NextResponse.json({ error: "Could not reach the website" }, { status: 502 });
  }
}
