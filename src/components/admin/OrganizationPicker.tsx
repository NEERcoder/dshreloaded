import { useEffect, useId, useState } from "react";
import { uploadOpportunityPoster } from "../../lib/dataAccess";
import { supabase } from "../../lib/supabase";
import { sanitizeExternalUrl } from "../../lib/urlSafety";
import OrganizationMark from "../OrganizationMark";
import Icon from "../Icon";

type Entry = { name: string; logo_url: string | null };

const normalize = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

export function ListingImageField({ title, value, onChange, busy, setBusy, organization }: {
  title: string;
  value?: string | null;
  onChange: (value: string) => void;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  organization?: string;
}) {
  const id = useId();
  const [error, setError] = useState("");
  async function upload(file: File) {
    if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError("Use a JPG, PNG, AVIF or WebP up to 5 MB.");
      return;
    }
    setError("");
    setBusy(true);
    const result = await uploadOpportunityPoster(file);
    setBusy(false);
    if (result.data) onChange(result.data);
    else setError(result.error || "Upload failed. Try again.");
  }
  return (
    <div className="min-w-0">
      <label className="field-label" htmlFor={id}>{title}</label>
      <div className="flex items-center gap-2">
        {organization !== undefined ? (
          <OrganizationMark name={organization} logo={value} className="h-11 w-11 rounded-xl" />
        ) : sanitizeExternalUrl(value) && (
          <img className="h-14 w-11 rounded-lg object-contain" alt="Poster preview" src={value!} />
        )}
        <input type="url" id={id} pattern="https://.+" className="field-input min-w-0 flex-1" disabled={busy}
          placeholder="https://…" value={value ?? ""} onChange={(e) => { setError(""); onChange(e.target.value); }} />
        <label className="btn-ghost cursor-pointer px-2 text-xs focus-within:ring-2">
          <Icon name="upload" className="h-4 w-4" /> {busy ? "Uploading…" : "Upload"}
          <input className="sr-only" aria-label={`Upload ${title}`} type="file" disabled={busy}
            accept="image/png,image/jpeg,image/webp,image/avif" onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void upload(file);
              e.target.value = "";
            }} />
        </label>
      </div>
      {error && <p role="alert" className="mt-1 text-xs text-brand-red-ink">{error}</p>}
    </div>
  );
}

export default function OrganizationPicker({ name, logo, onChange, busy, setBusy, revision }: {
  name: string;
  logo?: string | null;
  onChange: (name: string, logo: string | null) => void;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  revision: number;
}) {
  const id = useId();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const client = supabase;
    async function load() {
      if (!client) return;
      const records: Entry[] = [];
      for (;;) {
        const { data, error } = await client.from("organization_directory")
          .select("name,logo_url").order("name_key").range(records.length, records.length + 499);
        if (cancelled) return;
        if (error) { setFailed(true); return; }
        records.push(...data);
        if (data.length < 500) break;
      }
      setFailed(false);
      setEntries(records);
    }
    void load();
    return () => { cancelled = true; };
  }, [revision]);

  function select(value: string) {
    const match = entries.find((entry) => normalize(entry.name) === normalize(value));
    // Discard a saved mark when switching names, while allowing a new name to be corrected.
    const previous = entries.find((entry) => normalize(entry.name) === normalize(name));
    const keepLogo = normalize(value) && (!previous || normalize(value) === normalize(name));
    onChange(value, match ? match.logo_url : keepLogo ? logo ?? null : null);
  }

  return (
    <div className="grid min-w-0 gap-3 rounded-xl border border-surface-border bg-surface-soft p-3 sm:col-span-2 sm:grid-cols-2">
      {entries.length > 0 && (
        <select className="field-input !mt-0 min-w-0 sm:col-span-2" value="" disabled={busy}
          aria-label="Use saved organization" onChange={(e) => select(e.target.value)}>
          <option disabled value="">Use saved organization…</option>
          {entries.map((entry) => <option key={entry.name} value={entry.name}>{entry.name}</option>)}
        </select>
      )}
      <div className="min-w-0">
        <label htmlFor={id} className="field-label">Organization</label>
        <input id={id} required disabled={busy} pattern=".*\S.*" list={id + "-directory"}
          className="field-input" value={name} onChange={(e) => select(e.target.value)}
          placeholder="Choose saved or enter a new name" autoComplete="off" />
        <datalist id={id + "-directory"}>
          {entries.map((entry) => <option key={entry.name} value={entry.name} />)}
        </datalist>
      </div>
      <ListingImageField title="Organization logo" value={logo} organization={name} busy={busy} setBusy={setBusy}
        onChange={(url) => onChange(name, url || null)} />
      <p className="text-xs text-ink-600 sm:col-span-2" role="status">
        {failed ? "Directory unavailable. Saved names could not be loaded." :
          "Saving this listing adds the name and logo to the directory. Choose a saved name to reuse its logo."}
      </p>
    </div>
  );
}
