import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { VenueSlug } from "@/lib/types";

// Client-side reads/writes for the Website section. Uses the signed-in
// user's session: the site_* tables have RLS that lets "authenticated" do
// everything and the public site only read published rows.

export type EventKind = "weekly" | "event";

export interface SiteEvent {
  id: string;
  venue_slug: VenueSlug;
  kind: EventKind;
  title: string;
  slug: string;
  days: number[];
  starts_at: string | null;
  ends_at: string | null;
  time_label: string | null;
  price_label: string | null;
  summary: string | null;
  body: string | null;
  image_url: string | null;
  cta_label: string | null;
  cta_url: string | null;
  featured: boolean;
  published: boolean;
  sort_order: number;
  updated_at?: string;
}

export interface SiteMenu {
  id: string;
  venue_slug: VenueSlug;
  outlet: string;
  title: string;
  pdf_url: string;
  published: boolean;
  sort_order: number;
  updated_at?: string;
}

export interface HoursBlock {
  label: string;
  lines: string[];
}
export interface VenueDayHours {
  day: number;
  open: string;
  close: string;
}

export interface SiteSettings {
  venue_slug: VenueSlug;
  announcement_enabled: boolean;
  announcement_text: string | null;
  announcement_url: string | null;
  booking_url: string | null;
  hours: HoursBlock[];
  venue_hours: VenueDayHours[];
  updated_at?: string;
}

export type EnquiryKind = "function" | "contact" | "careers";
export type EnquiryStatus = "new" | "in_progress" | "done" | "spam";

export interface SiteEnquiry {
  id: string;
  venue_slug: VenueSlug;
  kind: EnquiryKind;
  name: string;
  email: string;
  phone: string | null;
  event_date: string | null;
  guests: string | null;
  occasion: string | null;
  space: string | null;
  message: string | null;
  status: EnquiryStatus;
  created_at: string;
}

export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

type Result<T> = { data: T; error: null } | { data: null; error: string };

function client() {
  const c = getSupabaseBrowserClient();
  if (!c) throw new Error("Supabase isn't configured in this environment.");
  return c;
}

function friendly(message: string): string {
  if (/relation .* does not exist|Could not find the table/i.test(message)) {
    return "The website tables don't exist yet. Run supabase/migrations/006_website_content.sql in the Supabase SQL Editor.";
  }
  return message;
}

async function run<T>(fn: () => PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<Result<T>> {
  try {
    const { data, error } = await fn();
    if (error) return { data: null, error: friendly(error.message) };
    return { data: data as T, error: null };
  } catch (e) {
    return { data: null, error: e instanceof Error ? e.message : "Something went wrong." };
  }
}

// Events
export const listEvents = (venue: VenueSlug) =>
  run<SiteEvent[]>(() =>
    client().from("site_events").select("*").eq("venue_slug", venue).order("kind").order("sort_order").order("starts_at")
  );
export const upsertEvent = (row: Partial<SiteEvent> & { venue_slug: VenueSlug }) =>
  run<SiteEvent>(() => client().from("site_events").upsert(row).select().single());
export const deleteEvent = (id: string) => run<null>(() => client().from("site_events").delete().eq("id", id));

// Menus
export const listMenus = (venue: VenueSlug) =>
  run<SiteMenu[]>(() => client().from("site_menus").select("*").eq("venue_slug", venue).order("sort_order"));
export const upsertMenu = (row: Partial<SiteMenu> & { venue_slug: VenueSlug }) =>
  run<SiteMenu>(() => client().from("site_menus").upsert(row).select().single());
export const deleteMenu = (id: string) => run<null>(() => client().from("site_menus").delete().eq("id", id));

// Settings
export const getSettings = (venue: VenueSlug) =>
  run<SiteSettings | null>(() => client().from("site_settings").select("*").eq("venue_slug", venue).maybeSingle());
export const saveSettings = (row: SiteSettings) =>
  run<SiteSettings>(() => client().from("site_settings").upsert(row).select().single());

// Enquiries
export const listEnquiries = (venue: VenueSlug) =>
  run<SiteEnquiry[]>(() =>
    client().from("site_enquiries").select("*").eq("venue_slug", venue).order("created_at", { ascending: false }).limit(500)
  );
export const setEnquiryStatus = (id: string, status: EnquiryStatus) =>
  run<null>(() => client().from("site_enquiries").update({ status }).eq("id", id));

// Uploads (public bucket "site-media")
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export async function uploadSiteFile(file: File, venue: VenueSlug, folder: "images" | "menus"): Promise<Result<string>> {
  if (folder === "images" && !file.type.startsWith("image/")) return { data: null, error: "Please choose an image." };
  if (folder === "menus" && file.type !== "application/pdf") return { data: null, error: "Please choose a PDF." };
  if (file.size > MAX_UPLOAD_BYTES) {
    return { data: null, error: `File is ${(file.size / 1024 / 1024).toFixed(1)}MB. The limit is 10MB.` };
  }
  try {
    const c = client();
    const ext = file.name.split(".").pop()?.toLowerCase() || (folder === "menus" ? "pdf" : "jpg");
    const base = file.name
      .replace(/\.[^.]+$/, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 50);
    const path = `${venue}/${folder}/${base || "file"}-${Date.now().toString(36)}.${ext}`;
    const { error } = await c.storage.from("site-media").upload(path, file, { contentType: file.type, cacheControl: "31536000" });
    if (error) return { data: null, error: `Upload failed: ${friendly(error.message)}` };
    return { data: c.storage.from("site-media").getPublicUrl(path).data.publicUrl, error: null };
  } catch (e) {
    return { data: null, error: e instanceof Error ? e.message : "Upload failed." };
  }
}

/** Ask the live site to refresh its cache so saved changes show immediately. */
export async function publishToSite(venue: VenueSlug): Promise<boolean> {
  try {
    const res = await fetch(`/api/website/revalidate?venue=${venue}`, { method: "POST" });
    return res.ok;
  } catch {
    return false;
  }
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

export function daysLabel(days: number[]): string {
  const set = [...new Set(days)].sort((a, b) => WEEK_ORDER.indexOf(a) - WEEK_ORDER.indexOf(b));
  if (!set.length) return "No days set";
  if (set.length === 7) return "Every day";
  if (set.length === 5 && [1, 2, 3, 4, 5].every((d) => set.includes(d))) return "Weekdays";
  return set.map((d) => DAY_NAMES[d]).join(" · ");
}
