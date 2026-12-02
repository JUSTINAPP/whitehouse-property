"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { WebsiteGate, ErrorNote, inputCls, labelCls } from "@/components/website/website-gate";
import { ToastViewport, useToast } from "@/components/ui/toast";
import { DAY_NAMES, WEEK_ORDER, getSettings, publishToSite, saveSettings, type SiteSettings } from "@/lib/website/data";
import { Venue } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function WebsiteSettingsPage() {
  return (
    <WebsiteGate
      title="Hours & Announcements"
      subtitle="Opening hours, the announcement bar across the top of every page, and the table booking link."
    >
      {({ venue }) => <Editor venue={venue} />}
    </WebsiteGate>
  );
}

function blank(venue: Venue): SiteSettings {
  return {
    venue_slug: venue.slug,
    announcement_enabled: false,
    announcement_text: "",
    announcement_url: "",
    booking_url: "",
    hours: [],
    venue_hours: WEEK_ORDER.map((day) => ({ day, open: "10:00", close: "22:00" })),
  };
}

function Card({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-white p-5">
      <h2 className="text-sm font-semibold text-ink">{title}</h2>
      {hint && <p className="mt-0.5 text-xs text-ink-soft">{hint}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

function Editor({ venue }: { venue: Venue }) {
  const [s, setS] = useState<SiteSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const { toast, showToast } = useToast();

  useEffect(() => {
    let cancelled = false;
    getSettings(venue.slug).then((res) => {
      if (cancelled) return;
      if (res.error) setError(res.error);
      else setS(res.data ?? blank(venue));
    });
    return () => {
      cancelled = true;
    };
  }, [venue]);

  const update = (patch: Partial<SiteSettings>) => {
    setS((prev) => (prev ? { ...prev, ...patch } : prev));
    setDirty(true);
  };

  async function save() {
    if (!s) return;
    setSaving(true);
    const clean = (v: string | null) => (v && v.trim() ? v.trim() : null);
    const res = await saveSettings({
      ...s,
      announcement_text: clean(s.announcement_text),
      announcement_url: clean(s.announcement_url),
      booking_url: clean(s.booking_url),
      hours: s.hours
        .map((h) => ({ label: h.label.trim(), lines: h.lines.map((l) => l.trim()).filter(Boolean) }))
        .filter((h) => h.label),
    });
    setSaving(false);
    if (res.error) return showToast(res.error, "error");
    setS(res.data);
    setDirty(false);
    const live = await publishToSite(venue.slug);
    showToast(live ? "Saved. Live on the site." : "Saved. It'll show on the site within 5 minutes.");
  }

  if (error) return <ErrorNote error={error} />;
  if (!s)
    return (
      <div className="flex items-center gap-2 py-10 text-sm text-ink-soft">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading…
      </div>
    );

  return (
    <div className="space-y-5 pb-20">
      <Card title="Announcement bar" hint="A thin gold bar above the header on every page.">
        <label className="flex items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={s.announcement_enabled}
            onChange={(e) => update({ announcement_enabled: e.target.checked })}
            className="h-4 w-4"
          />
          Show the announcement bar
        </label>
        <div className={cn("grid gap-4 sm:grid-cols-[2fr_1fr]", !s.announcement_enabled && "opacity-50")}>
          <div>
            <label className={labelCls}>Message</label>
            <input
              value={s.announcement_text ?? ""}
              onChange={(e) => update({ announcement_text: e.target.value })}
              className={inputCls}
              maxLength={120}
              placeholder="NYE tickets on sale now"
            />
          </div>
          <div>
            <label className={labelCls}>Link (optional)</label>
            <input
              value={s.announcement_url ?? ""}
              onChange={(e) => update({ announcement_url: e.target.value })}
              className={inputCls}
              placeholder="/whats-on/nye"
            />
          </div>
        </div>
      </Card>

      <Card title="Table bookings" hint="Where every 'Book a table' button on the site goes (SevenRooms).">
        <input
          value={s.booking_url ?? ""}
          onChange={(e) => update({ booking_url: e.target.value })}
          className={inputCls}
          placeholder="https://www.sevenrooms.com/..."
        />
      </Card>

      <Card title="Opening hours (as shown on the site)" hint="Shown in the footer, menu, contact and bottle shop pages. One line per row.">
        {s.hours.map((h, i) => (
          <div key={i} className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-[1fr_2fr_auto]">
            <input
              value={h.label}
              onChange={(e) => update({ hours: s.hours.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}
              className={inputCls}
              placeholder="The Bistro"
            />
            <textarea
              value={h.lines.join("\n")}
              onChange={(e) => update({ hours: s.hours.map((x, j) => (j === i ? { ...x, lines: e.target.value.split("\n") } : x)) })}
              rows={Math.max(2, h.lines.length)}
              className={cn(inputCls, "resize-y")}
              placeholder={"Lunch & dinner, 7 days\n11:30am – 9pm"}
            />
            <button
              onClick={() => update({ hours: s.hours.filter((_, j) => j !== i) })}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-soft hover:bg-rose-50 hover:text-rose-600"
              title="Remove"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
        <button
          onClick={() => update({ hours: [...s.hours, { label: "", lines: [""] }] })}
          className="flex items-center gap-1 text-xs font-medium hover:underline"
          style={{ color: venue.accent }}
        >
          <Plus className="h-3.5 w-3.5" /> Add a block
        </button>
      </Card>

      <Card title="Venue open / close times" hint={`Drives the "Open now" bar on the home page. Use 24:00 for midnight.`}>
        <div className="grid gap-2 sm:grid-cols-2">
          {WEEK_ORDER.map((day) => {
            const row = s.venue_hours.find((h) => h.day === day) ?? { day, open: "", close: "" };
            const setRow = (patch: Partial<typeof row>) =>
              update({
                venue_hours: [...s.venue_hours.filter((h) => h.day !== day), { ...row, ...patch }].sort((a, b) => a.day - b.day),
              });
            return (
              <div key={day} className="flex items-center gap-2">
                <span className="w-10 text-sm font-medium text-ink">{DAY_NAMES[day]}</span>
                <input value={row.open} onChange={(e) => setRow({ open: e.target.value })} className={inputCls} placeholder="10:00" />
                <span className="text-ink-soft">–</span>
                <input value={row.close} onChange={(e) => setRow({ close: e.target.value })} className={inputCls} placeholder="24:00" />
              </div>
            );
          })}
        </div>
      </Card>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-white/95 px-6 py-3 backdrop-blur lg:pl-80">
        <div className="mx-auto flex max-w-5xl items-center justify-end gap-3">
          {dirty && <span className="text-xs text-ink-soft">Unsaved changes</span>}
          <button
            onClick={save}
            disabled={saving || !dirty}
            className="flex items-center gap-1.5 rounded-lg px-5 py-2 text-sm font-medium text-white disabled:opacity-50"
            style={{ backgroundColor: venue.accent }}
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save &amp; publish
          </button>
        </div>
      </div>
      <ToastViewport toast={toast} />
    </div>
  );
}
