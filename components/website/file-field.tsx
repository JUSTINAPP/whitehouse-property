"use client";

import { useRef, useState } from "react";
import { FileText, Loader2, Upload, X } from "lucide-react";
import { VenueSlug } from "@/lib/types";
import { resolveSiteUrl } from "@/lib/website/config";
import { uploadSiteFile } from "@/lib/website/data";
import { inputCls } from "./website-gate";

/** Upload to Supabase Storage, or paste a URL / site path. */
export function FileField({
  venue,
  kind,
  value,
  onChange,
}: {
  venue: VenueSlug;
  kind: "images" | "menus";
  value: string | null;
  onChange: (url: string | null) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const preview = resolveSiteUrl(venue, value);

  async function handle(file: File) {
    setError(null);
    setUploading(true);
    const res = await uploadSiteFile(file, venue, kind);
    setUploading(false);
    if (res.error) setError(res.error);
    else onChange(res.data);
  }

  return (
    <div className="space-y-2">
      {value && kind === "images" && preview && (
        <div className="relative w-40 overflow-hidden rounded-lg border border-border">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="" className="aspect-square w-full object-cover" />
          <button
            type="button"
            onClick={() => onChange(null)}
            className="absolute right-1.5 top-1.5 rounded-full bg-black/60 p-1 text-white hover:bg-black/80"
            aria-label="Remove image"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {value && kind === "menus" && preview && (
        <a href={preview} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm text-ink underline">
          <FileText className="h-4 w-4" /> Open current PDF
        </a>
      )}
      <div className="flex gap-2">
        <input
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value || null)}
          placeholder={kind === "images" ? "Upload, or paste an image URL" : "Upload, or paste a PDF URL"}
          className={inputCls}
        />
        <input
          ref={ref}
          type="file"
          accept={kind === "images" ? "image/*" : "application/pdf"}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handle(f);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => ref.current?.click()}
          disabled={uploading}
          className="flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-ink hover:bg-cream-dim disabled:opacity-60"
        >
          {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          Upload
        </button>
      </div>
      {error && <p className="text-xs text-rose-600">{error}</p>}
    </div>
  );
}
