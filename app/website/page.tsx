"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarDays, CodeXml, ExternalLink, FileText, Inbox, Megaphone } from "lucide-react";
import { WebsiteGate, ErrorNote } from "@/components/website/website-gate";
import { WebsiteConfig } from "@/lib/website/config";
import { getSettings, listEnquiries, listEvents, listMenus } from "@/lib/website/data";
import { Venue } from "@/lib/types";

export default function WebsiteOverviewPage() {
  return (
    <WebsiteGate title="Website" subtitle="Manage what's on the venue's public website. Changes go live as soon as you save.">
      {({ venue, config }) => <Overview venue={venue} config={config} />}
    </WebsiteGate>
  );
}

interface Stats {
  weekly: number;
  events: number;
  menus: number;
  announcement: string | null;
  newEnquiries: number;
}

function Overview({ venue, config }: { venue: Venue; config: WebsiteConfig }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listEvents(venue.slug), listMenus(venue.slug), getSettings(venue.slug), listEnquiries(venue.slug)]).then(
      ([ev, me, se, en]) => {
        if (cancelled) return;
        const err = ev.error || me.error || se.error || en.error;
        if (err) return setError(err);
        const now = Date.now();
        setStats({
          weekly: ev.data!.filter((e) => e.kind === "weekly" && e.published).length,
          events: ev.data!.filter((e) => e.kind === "event" && e.published && e.starts_at && new Date(e.starts_at).getTime() >= now).length,
          menus: me.data!.filter((m) => m.published).length,
          announcement: se.data?.announcement_enabled ? se.data.announcement_text : null,
          newEnquiries: en.data!.filter((e) => e.status === "new").length,
        });
      }
    );
    return () => {
      cancelled = true;
    };
  }, [venue.slug]);

  const tiles = [
    {
      href: "/website/whats-on",
      icon: CalendarDays,
      label: "What's On",
      value: stats ? `${stats.weekly} weekly · ${stats.events} upcoming` : "…",
    },
    { href: "/website/menus", icon: FileText, label: "Menus", value: stats ? `${stats.menus} live PDFs` : "…" },
    {
      href: "/website/settings",
      icon: Megaphone,
      label: "Hours & announcements",
      value: stats ? (stats.announcement ? `Bar on: "${stats.announcement}"` : "Announcement bar off") : "…",
    },
    {
      href: "/website/enquiries",
      icon: Inbox,
      label: "Enquiries",
      value: stats ? (stats.newEnquiries ? `${stats.newEnquiries} new` : "All caught up") : "…",
    },
  ];

  return (
    <div className="space-y-8">
      {error && <ErrorNote error={error} />}

      <div className="grid gap-4 sm:grid-cols-2">
        {tiles.map((t) => (
          <Link key={t.href} href={t.href} className="group rounded-xl border border-border bg-white p-5 shadow-sm transition hover:shadow-md">
            <t.icon className="h-5 w-5" style={{ color: venue.accent }} />
            <p className="mt-3 text-sm font-semibold text-ink">{t.label}</p>
            <p className="mt-1 truncate text-sm text-ink-soft">{t.value}</p>
          </Link>
        ))}
      </div>

      <section>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-soft">Pages on {config.siteUrl.replace(/^https?:\/\//, "")}</h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {config.pages.map((p) => (
            <a
              key={p.path}
              href={`${config.siteUrl}${p.path}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-lg border border-border bg-white px-4 py-2.5 text-sm text-ink hover:bg-cream-dim"
            >
              {p.label}
              <ExternalLink className="h-3.5 w-3.5 text-ink-soft" />
            </a>
          ))}
        </div>
      </section>

      <a
        href={config.repo}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 text-sm text-ink-soft hover:text-ink"
      >
        <CodeXml className="h-4 w-4" /> Website code on GitHub
      </a>
    </div>
  );
}
