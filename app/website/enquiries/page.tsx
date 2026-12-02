"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Mail, Phone } from "lucide-react";
import { WebsiteGate, ErrorNote } from "@/components/website/website-gate";
import { ToastViewport, useToast } from "@/components/ui/toast";
import { listEnquiries, setEnquiryStatus, type EnquiryKind, type EnquiryStatus, type SiteEnquiry } from "@/lib/website/data";
import { Venue } from "@/lib/types";
import { cn } from "@/lib/utils";

const KIND_LABELS: Record<EnquiryKind, string> = { function: "Function", contact: "Contact", careers: "Careers" };
const STATUS_LABELS: Record<EnquiryStatus, string> = { new: "New", in_progress: "In progress", done: "Done", spam: "Spam" };
const STATUS_STYLES: Record<EnquiryStatus, string> = {
  new: "bg-amber-100 text-amber-800",
  in_progress: "bg-sky-100 text-sky-800",
  done: "bg-emerald-100 text-emerald-800",
  spam: "bg-cream-dim text-ink-soft",
};

export default function WebsiteEnquiriesPage() {
  return (
    <WebsiteGate
      title="Website Enquiries"
      subtitle="Function, contact and careers forms submitted on the website."
      path="/functions#enquire"
    >
      {({ venue }) => <Inbox venue={venue} />}
    </WebsiteGate>
  );
}

function Inbox({ venue }: { venue: Venue }) {
  const [rows, setRows] = useState<SiteEnquiry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<EnquiryKind | "all">("all");
  const [showDone, setShowDone] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const { toast, showToast } = useToast();

  const load = useCallback(async () => {
    const res = await listEnquiries(venue.slug);
    if (res.error) setError(res.error);
    else setRows(res.data);
  }, [venue.slug]);

  useEffect(() => {
    load(); // eslint-disable-line react-hooks/set-state-in-effect -- initial fetch for the selected venue
  }, [load]);

  async function changeStatus(id: string, status: EnquiryStatus) {
    const res = await setEnquiryStatus(id, status);
    if (res.error) return showToast(res.error, "error");
    setRows((prev) => prev?.map((r) => (r.id === id ? { ...r, status } : r)) ?? prev);
  }

  if (error) return <ErrorNote error={error} />;
  if (!rows)
    return (
      <div className="flex items-center gap-2 py-10 text-sm text-ink-soft">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading…
      </div>
    );

  const visible = rows.filter(
    (r) => (kind === "all" || r.kind === kind) && (showDone || (r.status !== "done" && r.status !== "spam"))
  );
  const fmt = (iso: string) =>
    new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(["all", "function", "contact", "careers"] as const).map((k) => {
          const count = rows.filter((r) => (k === "all" || r.kind === k) && r.status === "new").length;
          return (
            <button
              key={k}
              onClick={() => setKind(k)}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-sm font-medium",
                kind === k ? "border-transparent text-white" : "border-border bg-white text-ink-soft"
              )}
              style={kind === k ? { backgroundColor: venue.accent } : undefined}
            >
              {k === "all" ? "All" : KIND_LABELS[k]}
              {count > 0 && <span className="ml-1.5 text-xs opacity-75">{count} new</span>}
            </button>
          );
        })}
        <label className="ml-auto flex items-center gap-2 text-sm text-ink-soft">
          <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
          Show done &amp; spam
        </label>
      </div>

      {visible.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-white px-6 py-10 text-center text-sm text-ink-soft">
          No enquiries to show.
        </p>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-white">
          {visible.map((r) => (
            <div key={r.id}>
              <button onClick={() => setOpen(open === r.id ? null : r.id)} className="flex w-full items-center gap-4 px-4 py-3 text-left hover:bg-cream/60">
                <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", STATUS_STYLES[r.status])}>
                  {STATUS_LABELS[r.status]}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink">
                    {r.name}
                    <span className="ml-2 font-normal text-ink-soft">{KIND_LABELS[r.kind]}</span>
                  </span>
                  <span className="block truncate text-xs text-ink-soft">
                    {[r.event_date && `For ${r.event_date}`, r.guests && `${r.guests} guests`, r.occasion, r.space]
                      .filter(Boolean)
                      .join(" · ") || r.message}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-ink-soft">{fmt(r.created_at)}</span>
              </button>
              {open === r.id && (
                <div className="space-y-4 border-t border-border bg-cream/40 px-4 py-4">
                  <div className="flex flex-wrap gap-4 text-sm">
                    <a href={`mailto:${r.email}`} className="flex items-center gap-1.5 text-ink hover:underline">
                      <Mail className="h-4 w-4" /> {r.email}
                    </a>
                    {r.phone && (
                      <a href={`tel:${r.phone}`} className="flex items-center gap-1.5 text-ink hover:underline">
                        <Phone className="h-4 w-4" /> {r.phone}
                      </a>
                    )}
                  </div>
                  {r.message && <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink">{r.message}</p>}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Status</span>
                    {(Object.keys(STATUS_LABELS) as EnquiryStatus[]).map((st) => (
                      <button
                        key={st}
                        onClick={() => changeStatus(r.id, st)}
                        className={cn(
                          "rounded-lg border px-2.5 py-1 text-xs font-medium",
                          r.status === st ? "border-ink/30 bg-white text-ink" : "border-border text-ink-soft hover:text-ink"
                        )}
                      >
                        {STATUS_LABELS[st]}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <ToastViewport toast={toast} />
    </div>
  );
}
