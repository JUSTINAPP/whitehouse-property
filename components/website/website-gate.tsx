"use client";

import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { ReactNode } from "react";
import { useVenue } from "@/context/venue-context";
import { VENUES } from "@/lib/venues";
import { WEBSITE_CONFIG, WebsiteConfig } from "@/lib/website/config";
import { PageHeader } from "@/components/ui/page-header";
import { IntegrationNote } from "@/components/ui/integration-note";
import { Venue } from "@/lib/types";

/**
 * Wraps every Website page: shows the header + "View live site" link, and
 * only renders the editor when the selected venue's site is managed here.
 */
export function WebsiteGate({
  title,
  subtitle,
  path = "/",
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  path?: string;
  action?: ReactNode;
  children: (ctx: { venue: Venue; config: WebsiteConfig }) => ReactNode;
}) {
  const { venue, setVenueSlug } = useVenue();
  const config = WEBSITE_CONFIG[venue.slug];
  const managed = VENUES.filter((v) => WEBSITE_CONFIG[v.slug]);

  return (
    <div className="mx-auto max-w-5xl px-6 py-8 lg:px-10">
      <PageHeader
        title={title}
        subtitle={config ? subtitle : undefined}
        action={
          config && (
            <div className="flex flex-wrap items-center gap-2">
              {action}
              <a
                href={`${config.siteUrl}${path}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-cream-dim"
              >
                View on site
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )
        }
      />
      {config ? (
        children({ venue, config })
      ) : (
        <div className="space-y-4">
          <IntegrationNote
            text={`${venue.name}'s website isn't managed from the dashboard yet. Website editing is set up for: ${managed
              .map((v) => v.name)
              .join(", ")}.`}
          />
          <div className="flex flex-wrap gap-2">
            {managed.map((v) => (
              <button
                key={v.slug}
                onClick={() => setVenueSlug(v.slug)}
                className="rounded-lg px-4 py-2 text-sm font-medium text-white"
                style={{ backgroundColor: v.accent }}
              >
                Switch to {v.name}
              </button>
            ))}
            <Link href="/" className="rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium text-ink">
              Back to overview
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export function ErrorNote({ error }: { error: string }) {
  return <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>;
}

export const inputCls =
  "w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-ink outline-none transition focus:border-ink/40";
export const labelCls = "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-soft";
