"use client";

import { useCallback, useEffect, useState } from "react";
import { Eye, EyeOff, FileText, Loader2, Plus, Trash2 } from "lucide-react";
import { WebsiteGate, ErrorNote, inputCls, labelCls } from "@/components/website/website-gate";
import { FileField } from "@/components/website/file-field";
import { ToastViewport, useToast } from "@/components/ui/toast";
import { WebsiteConfig, resolveSiteUrl } from "@/lib/website/config";
import { deleteMenu, listMenus, publishToSite, upsertMenu, type SiteMenu } from "@/lib/website/data";
import { Venue } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function WebsiteMenusPage() {
  return (
    <WebsiteGate
      title="Menus"
      subtitle="The PDF menu buttons on the website. Upload a new PDF when a menu changes and it replaces the old one straight away."
      path="/eat-drink"
    >
      {({ venue, config }) => <Editor venue={venue} config={config} />}
    </WebsiteGate>
  );
}

type Draft = Omit<SiteMenu, "id" | "updated_at"> & { id?: string };

function Editor({ venue, config }: { venue: Venue; config: WebsiteConfig }) {
  const [menus, setMenus] = useState<SiteMenu[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const { toast, showToast } = useToast();

  const load = useCallback(async () => {
    const res = await listMenus(venue.slug);
    if (res.error) setError(res.error);
    else {
      setError(null);
      setMenus(res.data);
    }
  }, [venue.slug]);

  useEffect(() => {
    load(); // eslint-disable-line react-hooks/set-state-in-effect -- initial fetch for the selected venue
  }, [load]);

  async function persist(row: Draft, message: string) {
    if (!row.title.trim() || !row.pdf_url.trim()) return showToast("Add a button label and a PDF.", "error");
    setSaving(true);
    const res = await upsertMenu({ ...row, title: row.title.trim(), pdf_url: row.pdf_url.trim() });
    setSaving(false);
    if (res.error) return showToast(res.error, "error");
    setEditing(null);
    await load();
    const live = await publishToSite(venue.slug);
    showToast(live ? `${message} Live on the site.` : `${message} It'll show on the site within 5 minutes.`);
  }

  async function remove(m: SiteMenu) {
    if (!window.confirm(`Remove "${m.title}" from the website? This can't be undone.`)) return;
    const res = await deleteMenu(m.id);
    if (res.error) return showToast(res.error, "error");
    await load();
    await publishToSite(venue.slug);
    showToast("Removed.");
  }

  const outletLabel = (key: string) => config.menuOutlets.find((o) => o.key === key)?.label ?? key;

  return (
    <div className="space-y-6">
      {error && <ErrorNote error={error} />}
      {!menus && !error && (
        <div className="flex items-center gap-2 py-10 text-sm text-ink-soft">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      )}

      {menus &&
        config.menuOutlets.map((outlet) => {
          const rows = menus.filter((m) => m.outlet === outlet.key);
          return (
            <section key={outlet.key} className="rounded-xl border border-border bg-white">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <h2 className="text-sm font-semibold text-ink">{outlet.label}</h2>
                <button
                  onClick={() =>
                    setEditing({
                      venue_slug: venue.slug,
                      outlet: outlet.key,
                      title: "",
                      pdf_url: "",
                      published: true,
                      sort_order: (rows.at(-1)?.sort_order ?? 0) + 10,
                    })
                  }
                  className="flex items-center gap-1 text-xs font-medium hover:underline"
                  style={{ color: venue.accent }}
                >
                  <Plus className="h-3.5 w-3.5" /> Add menu
                </button>
              </div>
              {rows.length === 0 ? (
                <p className="px-4 py-4 text-sm text-ink-soft">No menu buttons in this section.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {rows.map((m) => (
                    <li key={m.id} className={cn("flex items-center gap-3 px-4 py-3", !m.published && "opacity-55")}>
                      <FileText className="h-4 w-4 shrink-0 text-ink-soft" />
                      <button onClick={() => setEditing({ ...m })} className="min-w-0 flex-1 text-left">
                        <span className="block truncate text-sm font-medium text-ink">{m.title}</span>
                        <span className="block truncate text-xs text-ink-soft">{m.pdf_url}</span>
                      </button>
                      <a
                        href={resolveSiteUrl(venue.slug, m.pdf_url) ?? "#"}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-medium text-ink-soft hover:text-ink"
                      >
                        Open
                      </a>
                      <button
                        onClick={() => persist({ ...m, published: !m.published }, m.published ? "Hidden." : "Published.")}
                        title={m.published ? "Hide" : "Show"}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-soft hover:bg-cream-dim"
                      >
                        {m.published ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                      </button>
                      <button
                        onClick={() => remove(m)}
                        title="Remove"
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-soft hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:p-8" onClick={() => setEditing(null)}>
          <div className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold text-ink">
              {editing.id ? "Edit menu" : "Add menu"} · {outletLabel(editing.outlet)}
            </h2>
            <div>
              <label className={labelCls}>Button label</label>
              <input
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                className={inputCls}
                placeholder="Summer Bistro Menu"
              />
            </div>
            <div>
              <label className={labelCls}>Section</label>
              <select value={editing.outlet} onChange={(e) => setEditing({ ...editing, outlet: e.target.value })} className={inputCls}>
                {config.menuOutlets.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>PDF</label>
              <FileField venue={venue.slug} kind="menus" value={editing.pdf_url || null} onChange={(v) => setEditing({ ...editing, pdf_url: v ?? "" })} />
            </div>
            <div>
              <label className={labelCls}>Order (lower shows first)</label>
              <input
                type="number"
                value={editing.sort_order}
                onChange={(e) => setEditing({ ...editing, sort_order: Number(e.target.value) || 0 })}
                className={inputCls}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setEditing(null)} className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-ink">
                Cancel
              </button>
              <button
                onClick={() => persist(editing, editing.id ? "Saved." : "Added.")}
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
      )}
      <ToastViewport toast={toast} />
    </div>
  );
}
