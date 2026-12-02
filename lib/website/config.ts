import { VenueSlug } from "../types";

/**
 * Venues whose public website is built on the shared site_* tables
 * (supabase/migrations/006_website_content.sql) and managed from the
 * Website section of this dashboard. Add a venue here once its site reads
 * from those tables.
 *
 * siteUrl is where the live site is (also used to resolve relative image /
 * PDF paths like /images/events/trivia.jpg for previews). Until the new
 * Vicar site is on thevicar.com.au, set NEXT_PUBLIC_VICAR_SITE_URL to its
 * Vercel URL.
 */
export interface WebsiteConfig {
  siteUrl: string;
  repo: string;
  pages: { label: string; path: string }[];
  /** Section keys menus can be attached to on the site. */
  menuOutlets: { key: string; label: string }[];
}

export const WEBSITE_CONFIG: Partial<Record<VenueSlug, WebsiteConfig>> = {
  vicar: {
    siteUrl: process.env.NEXT_PUBLIC_VICAR_SITE_URL || "https://thevicar.com.au",
    repo: "https://github.com/JUSTINAPP/the-vicar-website",
    pages: [
      { label: "Home", path: "/" },
      { label: "What's On", path: "/whats-on" },
      { label: "Eat & Drink", path: "/eat-drink" },
      { label: "Functions", path: "/functions" },
      { label: "Bottle Shop", path: "/bottle-shop" },
      { label: "Our Story", path: "/about" },
      { label: "Contact", path: "/contact" },
      { label: "Bookings", path: "/bookings" },
      { label: "FAQs", path: "/faqs" },
      { label: "Careers", path: "/careers" },
    ],
    menuOutlets: [
      { key: "bistro", label: "The Bistro" },
      { key: "rosas", label: "Rosa's" },
      { key: "brunch", label: "Bottomless Brunch" },
      { key: "group", label: "Group dining" },
      { key: "functions", label: "Functions" },
    ],
  },
};

/** Turn a site-relative path (/images/x.jpg) into a full URL for previews. */
export function resolveSiteUrl(venue: VenueSlug, url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^https?:\/\//.test(url)) return url;
  const base = WEBSITE_CONFIG[venue]?.siteUrl;
  return base ? `${base.replace(/\/$/, "")}${url.startsWith("/") ? "" : "/"}${url}` : url;
}
