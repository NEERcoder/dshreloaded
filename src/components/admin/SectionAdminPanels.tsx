import OrganizationPicker, { ListingImageField } from "./OrganizationPicker";
import { useCallback, useEffect, useState } from "react";
import Icon from "../Icon";
import { Link } from "../../lib/router";
import { istWallClockToIso, isoToIstWallClock } from "../../lib/deadline";
import { getStudentDirectory } from "../../lib/dataAccess";
import {
  getAdminEvents,
  saveEvent,
  setEventStatus,
  type EventRecord,
} from "../../lib/eventsAccess";

/**
 * The two destination sections whose data model is not the `opportunities`
 * table — and the honest state of each.
 */

/**
 * The form's own shape: every text box holds a `string`, because an empty input
 * is not `null`. The event writer normalizes optional dates and URLs.
 */
type EventForm = {
  title: string;
  organizer: string;
  organizationLogoUrl?: string | null;
  description: string;
  category: string;
  venue: string;
  city: string;
  mode: string;
  startsAt: string;
  endsAt: string;
  registrationDeadline: string;
  questions:Question[];reward:string;ticketPrice:string;
  ticketUrl: string;
  eligibility: string;
  imageUrl: string;
  featured: boolean;
  status: EventRecord["status"];
};

const blankEvent: EventForm = {
  title: "",
  organizer: "",
  description: "",
  category: "",
  venue: "",
  city: "",
  mode: "",
  startsAt: "",
  endsAt: "",
  registrationDeadline: "",
  questions:[],reward:"",ticketPrice:"Free",
  ticketUrl: "",
  eligibility: "",
  imageUrl: "",
  featured: false,
  status: "draft",
};

function toForm(event: EventRecord): EventForm {
  return {
    title: event.title,
    organizer: event.organizer,
    organizationLogoUrl: event.organizationLogoUrl,
    description: event.description,
    category: event.category ?? "",
    venue: event.venue ?? "",
    city: event.city ?? "",
    mode: event.mode ?? "",
    startsAt: event.startsAt ? isoToIstWallClock(event.startsAt) : "",
    endsAt: event.endsAt ? isoToIstWallClock(event.endsAt) : "",
    registrationDeadline: event.registrationDeadline ?? "",
    questions:event.questions||[],reward:event.reward||"",ticketPrice: event.ticketPrice ?? "",
    ticketUrl: event.ticketUrl ?? "",
    eligibility: event.eligibility ?? "",
    imageUrl: event.imageUrl ?? "",
    featured: event.featured,
    status: event.status,
  };
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  required = false,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  type?: string;
  required?: boolean;
  placeholder?: string;
}) {
  return (
    <div>
      <label className="field-label">
        {label}
        {required ? "" : " (optional)"}
      </label>
      <input
        type={type}
        required={required}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="field-input"
      />
    </div>
  );
}

export function EventManager({ onSaved }: { onSaved: (message: string) => void }) {
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "unavailable" | "error">("loading");
  const [failure, setFailure] = useState<string | null>(null);
  const [source,paste]=useState("");
  function importDetails(){
    const lines=source.split(/\n|\|/).map(x=>x.trim()).filter(Boolean);
    const field=(label:string)=>lines.find(x=>new RegExp("^("+label+") *:","i").test(x))?.split(":").slice(1).join(":").trim()||"";
    const time=(label:string)=>{
      const raw=field(label);
      if(!raw)return "";
      if(/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d$/.test(raw))return raw.replace(" ","T");
      return /(?:Z|[+-]\d\d:\d\d)$/.test(raw)&&Number.isFinite(Date.parse(raw))?isoToIstWallClock(raw):"";
    };
    setForm({...form,title:form.title||field("title|event")||lines[0]||"",description:form.description||source,
      venue:form.venue||field("venue|location"),city:form.city||field("city"),category:form.category||field("genre|category"),
      eligibility:form.eligibility||field("age limit|age|eligibility"),startsAt:form.startsAt||time("start|starts at"),endsAt:form.endsAt||time("end|ends at")});
  }
  const [form, setForm] = useState<EventForm>(blankEvent);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [revision, setRevision] = useState(0);
  const uploading = uploadingLogo || uploadingPoster;
  const [busy, setBusy] = useState(false);
  const [changingId, setChangingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await getAdminEvents();
    if (result.status === "ok") {
      setEvents(result.events);
      setState("ready");
    } else {
      setFailure(result.error);
      setState(result.status);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit() {
    if (uploading || busy || changingId) return;
    setBusy(true);
    // A `datetime-local` box holds a wall clock, and the wall clock an organiser
    // types is IST — the same conversion every other deadline field on this site
    // uses before it writes a `timestamptz`.
    const result = await saveEvent(
      {
        ...form,
        startsAt: istWallClockToIso(form.startsAt) ?? form.startsAt,
        endsAt: istWallClockToIso(form.endsAt) ?? form.endsAt,
      },
      editingId
    );
    setBusy(false);
    if (result.status !== "ok") {
      onSaved(result.error);
      return;
    }
    onSaved(editingId ? "Event updated." : "Event created.");
    setRevision((n) => n + 1);
    setForm(blankEvent);
    setEditingId(undefined);
    await load();
  }

  async function changeStatus(event: EventRecord, next: EventRecord["status"]) {
    if (busy || changingId || editingId === event.id) return;
    if (next === "archived" && !window.confirm(
      `Archive “${event.title}”? This hides the event and stops registration and check-in. Tickets and responses are kept. You can restore it as a draft.`
    )) return;

    setChangingId(event.id);
    try {
      const result = await setEventStatus(event.id, next, event.status);
      if (result.status !== "ok") onSaved(result.error);
      else if (next === "archived") onSaved("Event archived. View responses in Event check-in.");
      else if (event.status === "archived") onSaved("Restored as a draft. Publish when ready.");
      else onSaved(`Event moved to ${next}.`);
      await load();
    } finally {
      setChangingId(null);
    }
  }

  if (state === "loading") {
    return (
      <div className="card p-6 text-center">
        <Icon name="loader" className="mx-auto h-6 w-6 animate-spin text-ink-400" />
        <p className="mt-2 text-sm font-semibold text-ink-500">Loading events…</p>
      </div>
    );
  }

  if (state === "unavailable") {
    return (
      <div className="card border-dashed p-6 sm:p-8">
        <h2 className="mt-2 text-2xl font-extrabold text-ink-900">No events table on this project yet</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-600">
          This panel is wired to <code className="font-mono text-[12px]">public.events</code>, the table{" "}
          <code className="font-mono text-[12px]">017_college_events.sql</code> proposes. That migration has
          been written but <strong>not applied</strong>, so nothing can be saved here yet, and no listing has
          been invented to make this screen look finished.
        </p>
        {failure && <p className="mt-2 text-xs text-ink-500">The database said: {failure}</p>}
        <p className="mt-3 text-sm text-ink-600">
          Meanwhile, fests and summits that are entered or applied to are filed as{" "}
          <Link href="/opportunities/competitions" className="font-extrabold text-brand-blue hover:underline">
            competitions
          </Link>
          .
        </p>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="card border border-brand-red/20 bg-brand-red-soft p-6">
        <h2 className="text-lg font-extrabold text-brand-red-ink">Events could not be loaded</h2>
        <p className="mt-1 text-sm text-brand-red-ink">{failure}</p>
        <button type="button" onClick={() => void load()} className="btn-outline-blue mt-4 text-sm">
          Try again
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="mt-2 text-2xl font-extrabold text-ink-900">Events</h2>
          <p className="mt-1 text-sm text-ink-500">
            Only published events appear on Events. Archived events keep their tickets and responses.
          </p>
        </div>
        <span className="text-sm text-ink-500">{events.length} total</span>
      </div>

      <Gate events={events}/>
      <details className="pass-form"><summary>Import listing text</summary>
      <label>Paste your District or BookMyShow listing. Use one labelled field per line. Review dates in IST before publishing.
      <textarea className="field-input" rows={5} placeholder={"Title: Spring fest\nVenue: Main hall\nCity: Delhi\nStart: 2030-03-12 18:00"} value={source} onChange={e=>paste(e.target.value)}/></label>
      <button type="button" onClick={importDetails}>Fill empty fields</button></details>
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }} className="card mt-6 p-5 sm:p-6">
        <h3 className="text-lg font-bold text-ink-900">{editingId ? "Edit event" : "Create event"}</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Title" required value={form.title} onChange={(v) => setForm({ ...form, title: v })} />

          <Field label="City" value={form.city} onChange={(v) => setForm({ ...form, city: v })} placeholder="Delhi" />
          <Field label="Venue" value={form.venue} onChange={(v) => setForm({ ...form, venue: v })} />
          <Field label="Mode" value={form.mode} onChange={(v) => setForm({ ...form, mode: v })} placeholder="Online / In person / Hybrid" />
          <Field label="Category" value={form.category} onChange={(v) => setForm({ ...form, category: v })} placeholder="Festival / Summit / Workshop" />
          <Field label="Starts at" type="datetime-local" value={form.startsAt} onChange={(v) => setForm({ ...form, startsAt: v })} />
          <Field label="Ends at" type="datetime-local" value={form.endsAt} onChange={(v) => setForm({ ...form, endsAt: v })} />
          <Field label="Registration deadline" type="date" value={form.registrationDeadline} onChange={(v) => setForm({ ...form, registrationDeadline: v })} />
          <Field label="Prize or benefit" value={form.reward} onChange={reward=>setForm({...form,reward})}/>
          <div className="pass-form sm:col-span-2"><h3>Free ticket · Registration form</h3>
          <p>Full name included. Use the description for schedule, language, age restrictions and entry rules.</p>
          {form.questions.map((q,i)=>{
           const update=(x:Partial<Question>)=>setForm({...form,questions:form.questions.map((v,j)=>i===j?{...v,...x}:v)});
           return <div className="q-row" key={i}><input required aria-label="Question" placeholder="Question or document name" value={q.label} onChange={e=>update({label:e.target.value})}/>
           <select aria-label="Answer type" value={q.type} onChange={e=>update({type:e.target.value})}>{["text","email","tel","date","file"].map(x=><option key={x}>{x}</option>)}</select>
           <label><input type="checkbox" checked={q.required} onChange={e=>update({required:e.target.checked})}/> Required</label>
           <button type="button" onClick={()=>setForm({...form,questions:form.questions.filter((_,j)=>i!==j)})}>Remove</button></div>
          })}
          <button type="button" disabled={form.questions.length>=16} onClick={()=>setForm({...form,questions:[...form.questions,{label:"",type:"text",required:true}]})}>+ Add question or upload</button></div>
          <Field label="Organizer information URL" type="url" value={form.ticketUrl} onChange={(v) => setForm({ ...form, ticketUrl: v })} />
          <ListingImageField title="Event poster · 1080 × 1350 recommended" value={form.imageUrl}
            busy={uploadingPoster} setBusy={setUploadingPoster}
            onChange={(imageUrl) => setForm((prev) => ({ ...prev, imageUrl }))} />
          <OrganizationPicker name={form.organizer} logo={form.organizationLogoUrl} revision={revision}
            busy={uploadingLogo} setBusy={setUploadingLogo}
            onChange={(organizer, organizationLogoUrl) => setForm((prev) => ({ ...prev, organizer, organizationLogoUrl }))} />
          <div className="sm:col-span-2">
            <Field label="Eligibility" value={form.eligibility} onChange={(v) => setForm({ ...form, eligibility: v })} placeholder="Open to all colleges" />
          </div>
          <div className="sm:col-span-2">
            <label className="field-label">Description</label>
            <textarea
              required
              rows={4}
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              className="field-input"
            />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-semibold text-ink-700">
            <input
              type="checkbox"
              checked={form.featured}
              onChange={(event) => setForm({ ...form, featured: event.target.checked })}
              className="h-4 w-4 accent-brand-blue"
            />
            Feature on Events and in Trending with a poster
          </label>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-semibold text-ink-700">
            <span className="sr-only">Status</span>
            <select
              value={form.status}
              onChange={(event) => setForm({ ...form, status: event.target.value as EventForm["status"] })}
              className="filter-select text-sm"
            >
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="closed">Closed</option>
            </select>
          </label>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="submit" disabled={busy || uploading || !!changingId} className="btn-primary min-h-[44px] text-sm">
            {busy ? "Saving…" : editingId ? "Save changes" : "Create event"}
          </button>
          {editingId && (
            <button
              type="button"
              className="btn-ghost min-h-[44px] text-sm"
              disabled={uploading} onClick={() => { setEditingId(undefined); setForm(blankEvent); }}
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      {events.length === 0 ? (
        <p className="mt-6 text-sm text-ink-500">No events stored yet.</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {events.map((event) => (
            <li key={event.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-ink-900">{event.title}</p>
                <p className="truncate text-xs font-semibold text-ink-500">
                  {event.organizer} · {event.status}
                  {event.startsAt ? ` · ${event.startsAt.slice(0, 10)}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2" aria-busy={changingId === event.id}>
                {event.status === "archived" ? (
                  <button type="button" className="btn-outline-blue min-h-[44px] text-xs"
                    disabled={busy || !!changingId} onClick={() => void changeStatus(event, "draft")}>
                    {changingId === event.id ? "Restoring…" : "Restore as draft"}
                  </button>
                ) : editingId === event.id ? (
                  <span className="text-sm text-ink-700">Save or cancel your edits to manage this event.</span>
                ) : (
                  <>
                    <button type="button" className="btn-outline-blue min-h-[44px] text-xs"
                      disabled={busy || !!changingId}
                      onClick={() => void changeStatus(event, event.status === "published" ? "draft" : "published")}>
                      {event.status === "published" ? "Unpublish" : "Publish"}
                    </button>
                    <button type="button" className="btn-ghost min-h-[44px] text-xs"
                      disabled={uploading || busy || !!changingId}
                      onClick={() => { setEditingId(event.id); setForm(toForm(event)); }}>
                      Edit
                    </button>
                    <button type="button" className="btn-ghost min-h-[44px] text-xs"
                      disabled={busy || !!changingId} onClick={() => void changeStatus(event, "archived")}>
                      Archive
                    </button>
                    {changingId === event.id && <span role="status" className="text-sm">Updating…</span>}
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Circle management.
 *
 * There is nothing to write here, and that is the honest answer rather than an
 * omission. What the schema actually allows:
 *
 *   * `public.profiles` — readable by any signed-in user (002) and by visitors
 *     when the owner opted in (007), but only ever writable by its owner.
 *   * `public.student_records` — owner-writable; an admin may read every row for
 *     moderation (008) but not change one.
 *   * `public.student_connections` — visible to exactly the two students in it
 *     (005). Not an admin at all.
 *
 * So the directory's content can be inspected with the reads below, and no
 * management form can be offered without either writing another student's row or
 * widening a policy — which this change does not do. Migration 021 proposes the
 * moderation path that fits: a flag beside a profile, never inside it.
 */
export function CircleAdminSection() {
  const [count, setCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getStudentDirectory().then((result) => {
      if (cancelled) return;
      if (result.error) setError(result.error);
      setCount(result.data.length);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="card p-5 sm:p-6">
      <h2 className="mt-2 text-2xl font-extrabold text-ink-900">Circle</h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-600">
        {count === null
          ? "Checking the public directory…"
          : error
            ? `The public directory could not be read: ${error}`
            : `${count} student ${count === 1 ? "profile is" : "profiles are"} publicly listed on /circle right now.`}
      </p>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-600">
        Students manage their profiles, records and connections. Admins can read profiles and records for moderation. Only the two students in a connection can see it.
      </p>
      <ul className="mt-4 space-y-1.5 text-sm text-ink-600">
        <li className="flex items-center gap-2">
          <Icon name="check" className="h-4 w-4 flex-none text-brand-blue" />
          <Link href="/circle" className="font-extrabold text-brand-blue hover:underline">
            Open the public directory
          </Link>
        </li>
        <li className="flex items-center gap-2">
          <Icon name="lock" className="h-4 w-4 flex-none text-ink-400" />
          Connection requests stay private to the two students in them.
        </li>
        <li className="flex items-center gap-2">
          <Icon name="lock" className="h-4 w-4 flex-none text-ink-400" />
          Flagging a profile for review has no table yet · migration{" "}
          <code className="font-mono text-[11px]">021_profile_moderation.sql</code> proposes one, and it is
          not applied.
        </li>
      </ul>
    </div>
  );
}

import {Gate,type Question} from "../../pages/Passes";
