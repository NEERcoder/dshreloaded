import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import type { Question } from "../../pages/Passes";

type Registration = {holder: string; attendee: string; used: string | null};
type Answer = Question & {value: string};
const PAGE = 50;

function Attachment({path}: {path: string}) {
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  async function download() {
    setState("busy");
    try {
      const {data, error} = await supabase!.storage.from("event-docs")
        .download(path, {}, {cache: "no-store", signal: AbortSignal.timeout?.(30000)});
      if (error || !data) throw Error();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(data);
      const ext: Record<string,string> = {"image/jpeg":"jpg","image/png":"png","application/pdf":"pdf"};
      link.download = "attachment." + (ext[data.type] || "bin");
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      setState("idle");
    } catch {
      setState("error");
    }
  }
  return <>
    <button type="button" disabled={state==="busy"} onClick={download}>
      {state==="busy" ? "Downloading…" : "Download file"}
    </button>
    {state==="error" && <span role="alert">Download failed. Try again.</span>}
  </>;
}

function Answers({eventId, holder}: {eventId: string; holder: string}) {
  const [answers, setAnswers] = useState<Answer[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void supabase!.from("event_passes").select("answers").eq("event_id",eventId)
      .eq("holder",holder).abortSignal(controller.signal).maybeSingle().then(({error,data}) => {
        if (controller.signal.aborted) return;
        if (error || !Array.isArray(data?.answers)) setFailed(true);
        else setAnswers(data.answers);
      });
    return () => controller.abort();
  }, [eventId,holder,attempt]);

  if (failed) return <p role="alert">Couldn’t load answers. <button type="button"
    onClick={() => { setFailed(false); retry(n => n+1); }}>Retry</button></p>;
  if (!answers) return <p role="status">Loading answers…</p>;
  if (!answers.length) return <p>No additional questions.</p>;
  return <>{answers.map((a,i) => <p key={i}>{a.label} · {a.type==="file" && a.value
    ? <Attachment path={a.value}/> : a.value || "No answer"}</p>)}</>;
}

function Row({eventId, person}: {eventId: string; person: Registration}) {
  const [open, setOpen] = useState(false);
  return <details onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{person.attendee} · {person.used ? "Checked in" : "Issued"}</summary>
    {open && <Answers eventId={eventId} holder={person.holder}/>}
  </details>;
}

function Roster({eventId}: {eventId: string}) {
  const [rows, setRows] = useState<Registration[]>([]);
  const [next, setNext] = useState<number | null>(0);
  const [failed, setFailed] = useState(false);
  const [offset, load] = useState<number | null>(0);
  useEffect(() => {
    if (offset===null) return;
    const controller = new AbortController();
    // One lookahead row avoids a separate count query. Never fetch QR tokens here.
    void supabase!.from("event_passes").select("holder,attendee,used").eq("event_id",eventId)
      .order("issued").order("holder").range(offset,offset+PAGE).abortSignal(controller.signal)
      .then(({error,data}) => {
        if (controller.signal.aborted) return;
        setFailed(!!error);
        if (!error) {
          setRows(prev => [...prev, ...data.slice(0,PAGE)]);
          setNext(data.length>PAGE ? offset+PAGE : null);
        }
        load(null);
      });
    return () => controller.abort();
  }, [eventId, offset]);

  return <>
    {rows.map(person => <Row key={person.holder} eventId={eventId} person={person}/>)}
    {failed && <p role="alert">Couldn’t load registrations.</p>}
    {offset!==null ? <p role="status">Loading registrations…</p>
      : next!==null ? <button type="button" onClick={() => {setFailed(false); load(next);}}>
        {failed ? "Retry" : "Show more registrations"}</button>
      : !rows.length && <p>No registrations yet.</p>}
  </>;
}

export default function EventResponses({eventId, revision}: {eventId: string; revision: number}) {
  const [open, setOpen] = useState(false);
  return <details onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>Registrations and form responses</summary>
    {open && <Roster key={revision} eventId={eventId}/>}
  </details>;
}
