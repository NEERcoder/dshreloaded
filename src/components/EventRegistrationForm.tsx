import {readDraft, saveDraft, forgetDraft} from "../lib/tabDraft";
import {useId, useLayoutEffect, useRef, useState} from "react";
import {perStep, ticketFields, ticketProblem, type TicketQuestion} from "../lib/ticketFields";

type Props = {
  owner:string;
  organizer:string;
  eventId:string;
  questions:TicketQuestion[];
  busy:boolean;
  checking:boolean;
  error:string;
  clearError:()=>void;
  register:(answers:FormData)=>void;
};

export default function EventRegistrationForm({owner,eventId,organizer,questions,busy,checking,error,clearError,register}:Props) {
  const fields = ticketFields(questions);
  const kind = `event-${eventId}` as const;
  const [initial] = useState(()=>readDraft(owner,kind));
  const [remember,setRemember] = useState(!!initial);
  const [draftFailed,setDraftFailed] = useState(false);
  // Never remember arbitrary organizer prompts, even when they are text fields.
  const collegeField = fields.find(f=>f.type==="text" && /^(college|college name|name of college|university)$/i.test(f.label));
  function rememberBasics(enabled:boolean) {
    setDraftFailed(false);
    if (!enabled) {
      forgetDraft(owner,kind);
      setRemember(false);
      return;
    }
    const inputs=form.current?.elements;
    const text=(name:string)=>(inputs?.namedItem(name) as HTMLInputElement|null)?.value;
    const ok=saveDraft(owner,kind,{fullName:text("name"),college:collegeField && text(collegeField.name)});
    if (!ok) forgetDraft(owner,kind);
    setRemember(ok);
    setDraftFailed(!ok);
  }
  const pages = Math.ceil(fields.length/perStep);
  const long = pages>1;
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [invalid, setInvalid] = useState<Record<string,string>>({});
  const form = useRef<HTMLFormElement>(null);
  const permission=useRef<HTMLInputElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const notice = useRef<HTMLParagraphElement>(null);
  const uid = useId();
  const nextFocus = useRef("");
  const reviewing = long && step===pages;
  const locked = busy || checking;

  useLayoutEffect(()=>{
    if (!nextFocus.current) return;
    const target = nextFocus.current==="title" ? title.current :
      form.current?.elements.namedItem(nextFocus.current);
    nextFocus.current="";
    if (target instanceof HTMLElement) {
      target.focus({preventScroll:true});
      target.scrollIntoView({block:"center",behavior:"instant"});
    }
  },[step,invalid]);
  useLayoutEffect(()=>{
    if (error && !busy) {
      notice.current?.focus({preventScroll:true});
      notice.current?.scrollIntoView({block:"nearest"});
    }
  },[busy,error]);

  function go(page:number, focus="title") {
    nextFocus.current=focus;
    setStep(page);
    setInvalid({});
    clearError();
  }

  function submit() {
    if (!form.current || busy) return;
    // All pages remain mounted, including file inputs, so Back never loses an upload.
    const data = new FormData(form.current);
    if (checking) { register(data); return; }
    const problems:Record<string,string> = {};
    let first=-1;
    fields.forEach((field,i)=>{
      if (!reviewing && Math.floor(i/perStep)!==step) return;
      const input = form.current!.elements.namedItem(field.name) as HTMLInputElement;
      const message = ticketProblem(field,data.get(field.name),!input.validity.valid && !input.validity.valueMissing);
      if (message) {
        if (first<0) first=i;
        problems[field.name]=message;
      }
    });
    clearError();
    if (first>=0) {
      nextFocus.current=fields[first].name;
      setStep(Math.floor(first/perStep));
      setInvalid(problems);
      return;
    }
    if (long && !reviewing) {
      if (step===pages-1) setAnswers(fields.map(field=>{
        const value=data.get(field.name);
        return typeof value==="string" ? value.trim() : value?.name ?? "";
      }));
      go(step+1);
    } else if (data.get("shareEvent")!=="yes") {
      nextFocus.current="shareEvent";
      setInvalid({shareEvent:"Confirm how your details will be used to get your ticket."});
    } else register(data);
  }

  return <form ref={form} className="pass-form ticket-entry" noValidate aria-busy={busy}
    aria-labelledby={uid} onSubmit={e=>{e.preventDefault();submit();}}>
    <div className="ticket-heading">
      <h2 id={uid} ref={title} tabIndex={-1}>{reviewing ? "Review your answers" : "Free admission"}
        {long && <span>Step {step+1} of {pages+1}</span>}</h2>
      {long && <progress max={pages+1} value={step+1} aria-label="Registration progress"/>}
    </div>
    {fields.map((field,i)=>{
      const id=uid+"-"+i, upload=field.type==="file";
      const descriptions=[upload && id+"-help",invalid[field.name] && id+"-error"].filter(Boolean).join(" ");
      return <div key={field.name} className="ticket-field" hidden={Math.floor(i/perStep)!==step}>
        <label htmlFor={id}>{field.label}{!field.required && " (optional)"}</label>
        {upload && <small id={id+"-help"}>PDF, JPG or PNG · Up to 5 MB</small>}
        <input id={id} type={field.type} required={field.required} disabled={locked}
          defaultValue={i===0?initial?.fullName:field===collegeField?initial?.college:undefined}
          name={field.name} maxLength={i===0?100:1500} autoComplete={i===0?"name":undefined}
          accept={upload?".jpg,.jpeg,.png,.pdf":undefined} aria-invalid={!!invalid[field.name]}
          aria-describedby={descriptions||undefined} onChange={()=>{
            if (permission.current) permission.current.checked=false;
            if (remember && (i===0 || field===collegeField)) rememberBasics(true);
            if (invalid[field.name]) setInvalid(before=>({...before,[field.name]:""}));
            if(error) clearError();
          }}/>
        {invalid[field.name] && <p id={id+"-error"} className="field-problem">{invalid[field.name]}</p>}
      </div>;
    })}
    {reviewing && <dl className="ticket-review">
      {fields.map((field,i)=><div key={field.name}>
        <dt>{field.label}</dt><dd dir="auto">{answers[i]||"Skipped"}</dd>
        {!locked && <button type="button" aria-label={"Edit "+field.label}
          onClick={()=>go(Math.floor(i/perStep),field.name)}>Edit</button>}
      </div>)}
    </dl>}
    {Object.values(invalid).some(Boolean) && !invalid.shareEvent && <p role="alert">Check the highlighted answers before continuing.</p>}
    {step===0 && <label className="draft-choice">
      <input type="checkbox" disabled={locked} checked={remember} onChange={e=>rememberBasics(e.target.checked)}/>
      <span>Remember my name{collegeField?" and college":""} in this tab for one hour.
        <small>{remember && initial ? "Draft restored. " : ""}Other answers and files won’t be saved.</small>
      </span>
    </label>}
    {draftFailed && <p role="alert">This browser can’t save a draft. You can still register here.</p>}
    {(!long || reviewing) && !checking && <>
      <label className="draft-choice event-permission">
        <input key={organizer} ref={permission} name="shareEvent" type="checkbox" value="yes" required disabled={busy}
          aria-invalid={!!invalid.shareEvent} aria-describedby={invalid.shareEvent?uid+"-share-error":undefined}
          onChange={()=>{if(invalid.shareEvent)setInvalid({});}}/>
        <span>I agree to share my name{questions.length>0 ? ", answers and any uploads" : ""} with JAVLIN{organizer.trim() ? " and "+organizer : ""} only to manage this event registration.</span>
      </label>
      {invalid.shareEvent && <p className="field-problem" role="alert" id={uid+"-share-error"}>{invalid.shareEvent}</p>}
    </>}
    <div className="ticket-actions">
      <button className="btn-primary" type="submit" disabled={busy}>
        {checking ? (busy ? "Checking…" : "Check ticket") : busy ? "Issuing…" :
          !long || reviewing ? "Get free ticket" : step===pages-1 ? "Review answers" : "Continue"}
      </button>
      {step>0 && !checking && <button type="button" disabled={busy} onClick={()=>go(step-1)}>Back</button>}
    </div>
    <p tabIndex={-1} role="alert" ref={notice}>{error}</p>
  </form>;
}
