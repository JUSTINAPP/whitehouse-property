"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarDays, Eye, EyeOff, Loader2, Plus, Repeat, Trash2, X } from "lucide-react";
import { WebsiteGate, ErrorNote, inputCls, labelCls } from "@/components/website/website-gate";
import { FileField } from "@/components/website/file-field";
import { ToastViewport, useToast } from "@/components/ui/toast";
import { resolveSiteUrl } from "@/lib/website/config";
import {
  DAY_NAMES,
  WEEK_ORDER,
  daysLabel,
  deleteEvent,
  listEvents,
  publishToSite,
  slugify,
  upsertEvent,
  type EventKind,
  type SiteEvent,
} from "@/lib/website/data";
import { Venue, VenueSlug } from "@/lib/types";
import { cn } from "@/lib/utils";

type Draft = Omit<SiteEvent, "id" | "updated_at"> & { id?: string };

function emptyDraft(venue: VenueSlug, kind: EventKind): Draft {
  return {
    venue_slug: venue,
    kind,
    title: "",
    slug: "",
    days: [],
    starts_at: null,
    ends_at: null,
    time_label: "",
    price_label: "",
    summary: "",
    body: "",
    image_url: null,
    cta_label: "",
    cta_url: "",
    featured: false,
    published: true,
    sort_order: 100,
  };
}

// <input type="datetime-local"> works in local time; store ISO.
const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);

function formatWhen(e: SiteEvent) {
  if (e.kind === "weekly") return daysLabel(e.days ?? []);
  if (!e.starts_at) return "No date";
  return new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(
    new Date(e.starts_at)
  );
}

export default function WebsiteWhatsOnPage() {
  return (
    <WebsiteGate
      title="What's On"
      subtitle="Weekly specials and one-off events shown on the website's What's On page, home page and week grid."
      path="/whats-on"
    >
      {({ venue }) => <Editor venue={venue} />}
    </WebsiteGate>
  );
}

function Editor({ venue }: { venue: Venue }) {
  const [events, setEvents] = useState<SiteEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<EventKind>("weekly");
  const [draft, setDraft] = useState<Draft | null>(null);
  const { toast, showToast } = useToast();

  const load = useCallback(async () => {
    const res = await listEvents(venue.slug);
    if (res.error) setError(res.error);
    else {
      setError(null);
      setEvents(res.data);
    }
  }, [venue.slug]);

  useEffect(() => {
    load(); // eslint-disable-line react-hooks/set-state-in-effect -- initial fetch for the selected venue
  }, [load]);

  async function afterSave(message: string) {
    await load();
    const live = await publishToSite(venue.slug);
    showToast(live ? `${message} Live on the site.` : `${message} It'll show on the site within 5 minutes.`);
  }

  async function togglePublished(e: SiteEvent) {
    const res = await upsertEvent({ ...e, published: !e.published });
    if (res.error) showToast(res.error, "error");
    else afterSave(e.published ? "Hidden." : "Published.");
  }

  const [now] = useState(() => Date.now());
  const list = (events ?? []).filter((e) => e.kind === tab);
  const sorted =
    tab === "weekly"
      ? [...list].sort(
          (a, b) =>
            Math.min(...(a.days?.length ? a.days : [0]).map((d) => WEEK_ORDER.indexOf(d))) -
              Math.min(...(b.days?.length ? b.days : [0]).map((d) => WEEK_ORDER.indexOf(d))) || a.sort_order - b.sort_order
        )
      : [...list].sort((a, b) => new Date(b.starts_at ?? 0).getTime() - new Date(a.starts_at ?? 0).getTime());

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-border bg-white p-1">
          {(
            [
              ["weekly", "Weekly specials", Repeat],
              ["event", "One-off events", CalendarDays],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition",
                tab === key ? "text-white" : "text-ink-soft hover:text-ink"
              )}
              style={tab === key ? { backgroundColor: venue.accent } : undefined}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
              <span className="text-xs opacity-70">{(events ?? []).filter((e) => e.kind === key).length}</span>
            </button>
          ))}
        </div>
        <button
          onClick={() => setDraft(emptyDraft(venue.slug, tab))}
          className="flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium text-white"
          style={{ backgroundColor: venue.accent }}
        >
          <Plus className="h-4 w-4" />
          {tab === "weekly" ? "Add weekly special" : "Add event"}
        </button>
      </div>

      {error ? (
        <ErrorNote error={error} />
      ) : !events ? (
        <div className="flex items-center gap-2 py-10 text-sm text-ink-soft">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : sorted.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-white px-6 py-10 text-center text-sm text-ink-soft">
          Nothing here yet.
        </p>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-white">
          {sorted.map((e) => {
            const past = e.kind === "event" && e.starts_at && new Date(e.ends_at ?? e.starts_at).getTime() < now;
            const img = resolveSiteUrl(venue.slug, e.image_url);
            return (
              <div key={e.id} className={cn("flex items-center gap-4 p-3 pr-4", (!e.published || past) && "opacity-55")}>
                <button onClick={() => setDraft({ ...e })} className="flex min-w-0 flex-1 items-center gap-4 text-left">
                  {img ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={img} alt="" className="h-14 w-14 shrink-0 rounded-md bg-cream-dim object-cover" />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md bg-cream-dim">
                      <CalendarDays className="h-5 w-5 text-ink-soft" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{e.title}</p>
                    <p className="mt-0.5 truncate text-xs" style={{ color: venue.accent }}>
                      {formatWhen(e)}
                      {e.time_label ? ` · ${e.time_label}` : ""}
                      {e.price_label ? ` · ${e.price_label}` : ""}
                    </p>
                    {e.summary && <p className="mt-0.5 truncate text-xs text-ink-soft">{e.summary}</p>}
                  </div>
                </button>
                {past && <span className="rounded-full bg-cream-dim px-2 py-0.5 text-[10px] font-medium text-ink-soft">Past</span>}
                <button
                  onClick={() => togglePublished(e)}
                  title={e.published ? "Hide from site" : "Show on site"}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-soft hover:bg-cream-dim hover:text-ink"
                >
                  {e.published ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {draft && (
        <EventModal
          venue={venue}
          draft={draft}
          existingSlugs={(events ?? []).filter((e) => e.id !== draft.id).map((e) => e.slug)}
          onClose={() => setDraft(null)}
          onSaved={(msg) => {
            setDraft(null);
            afterSave(msg);
          }}
          onError={(msg) => showToast(msg, "error")}
        />
      )}
      <ToastViewport toast={toast} />
    </div>
  );
}

function EventModal({
  venue,
  draft: initial,
  existingSlugs,
  onClose,
  onSaved,
  onError,
}: {
  venue: Venue;
  draft: Draft;
  existingSlugs: string[];
  onClose: () => void;
  onSaved: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [d, setD] = useState<Draft>(initial);
  const [saving, setSaving] = useState(false);
  const isNew = !initial.id;
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((prev) => ({ ...prev, [k]: v }));

  async function save() {
    if (!d.title.trim()) return onError("Add a title.");
    if (d.kind === "weekly" && !d.days.length) return onError("Pick at least one day.");
    if (d.kind === "event" && !d.starts_at) return onError("Add a start date and time.");
    let slug = slugify(d.slug || d.title);
    if (existingSlugs.includes(slug)) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
    setSaving(true);
    const clean = (v: string | null) => (v && v.trim() ? v.trim() : null);
    const res = await upsertEvent({
      ...d,
      slug,
      title: d.title.trim(),
      time_label: clean(d.time_label),
      price_label: clean(d.price_label),
      summary: clean(d.summary),
      body: clean(d.body),
      cta_label: clean(d.cta_label),
      cta_url: clean(d.cta_url),
      days: d.kind === "weekly" ? d.days : [],
      starts_at: d.kind === "event" ? d.starts_at : null,
      ends_at: d.kind === "event" ? d.ends_at : null,
    });
    setSaving(false);
    if (res.error) onError(res.error);
    else onSaved(isNew ? "Added." : "Saved.");
  }

  async function remove() {
    if (!d.id || !window.confirm(`Delete "${d.title}"? This can't be undone. (Hiding it keeps it for later.)`)) return;
    const res = await deleteEvent(d.id);
    if (res.error) onError(res.error);
    else onSaved("Deleted.");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:p-8" onClick={onClose}>
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2 className="text-lg font-semibold text-ink">
            {isNew ? (d.kind === "weekly" ? "New weekly special" : "New event") : "Edit"}
          </h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-ink-soft hover:bg-cream-dim">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 px-6 py-5">
          <div>
            <label className={labelCls}>Title</label>
            <input value={d.title} onChange={(e) => set("title", e.target.value)} className={inputCls} placeholder="Tuesday Trivia" />
          </div>

          {d.kind === "weekly" ? (
            <div>
              <label className={labelCls}>Runs on</label>
              <div className="flex flex-wrap gap-1.5">
                {WEEK_ORDER.map((day) => {
                  const on = d.days.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => set("days", on ? d.days.filter((x) => x !== day) : [...d.days, day])}
                      className={cn(
                        "rounded-lg border px-3 py-1.5 text-sm font-medium transition",
                        on ? "border-transparent text-white" : "border-border bg-white text-ink-soft hover:text-ink"
                      )}
                      style={on ? { backgroundColor: venue.accent } : undefined}
                    >
                      {DAY_NAMES[day]}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Starts</label>
                <input
                  type="datetime-local"
                  value={toLocalInput(d.starts_at)}
                  onChange={(e) => set("starts_at", fromLocalInput(e.target.value))}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Ends (optional)</label>
                <input
                  type="datetime-local"
                  value={toLocalInput(d.ends_at)}
                  onChange={(e) => set("ends_at", fromLocalInput(e.target.value))}
                  className={inputCls}
                />
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Time label</label>
              <input value={d.time_label ?? ""} onChange={(e) => set("time_label", e.target.value)} className={inputCls} placeholder="From 7pm" />
            </div>
            <div>
              <label className={labelCls}>Price / deal</label>
              <input value={d.price_label ?? ""} onChange={(e) => set("price_label", e.target.value)} className={inputCls} placeholder="$20 rump steak" />
            </div>
          </div>

          <div>
            <label className={labelCls}>Short summary (cards)</label>
            <input value={d.summary ?? ""} onChange={(e) => set("summary", e.target.value)} className={inputCls} maxLength={180} />
          </div>
          <div>
            <label className={labelCls}>Full description</label>
            <textarea
              value={d.body ?? ""}
              onChange={(e) => set("body", e.target.value)}
              rows={5}
              className={cn(inputCls, "resize-y")}
              placeholder="Leave a blank line between paragraphs."
            />
          </div>

          <div>
            <label className={labelCls}>Image (square works best, 1080 × 1080)</label>
            <FileField venue={venue.slug} kind="images" value={d.image_url} onChange={(v) => set("image_url", v)} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Button label (optional)</label>
              <input value={d.cta_label ?? ""} onChange={(e) => set("cta_label", e.target.value)} className={inputCls} placeholder="Book tickets" />
            </div>
            <div>
              <label className={labelCls}>Button link (default: table booking)</label>
              <input value={d.cta_url ?? ""} onChange={(e) => set("cta_url", e.target.value)} className={inputCls} placeholder="https://..." />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>URL slug</label>
              <input value={d.slug} onChange={(e) => set("slug", e.target.value)} className={inputCls} placeholder={slugify(d.title) || "auto"} />
            </div>
            <div>
              <label className={labelCls}>Order (lower shows first)</label>
              <input type="number" value={d.sort_order} onChange={(e) => set("sort_order", Number(e.target.value) || 0)} className={inputCls} />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={d.published} onChange={(e) => set("published", e.target.checked)} className="h-4 w-4" />
            Show on the website
          </label>
        </div>

        <div className="flex items-center justify-between border-t border-border px-6 py-4">
          {!isNew ? (
            <button onClick={remove} className="flex items-center gap-1.5 text-sm font-medium text-rose-600 hover:text-rose-700">
              <Trash2 className="h-4 w-4" /> Delete
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button onClick={onClose} className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-ink">
              Cancel
            </button>
            <button
              onClick={save}
              disabled={saving}
              className="flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
              style={{ backgroundColor: venue.accent }}
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
