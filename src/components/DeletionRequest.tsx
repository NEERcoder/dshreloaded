import { useRef, useState } from "react";
import "./deletion-request.css";

const contact="hello@javlin.space";
const subject="JAVLIN account deletion request";
const body=[
  "Hello JAVLIN,",
  "",
  "Please delete my JAVLIN account and associated personal data.",
  "Please tell me how to verify ownership, confirm completion and explain which records, if any, you must keep.",
  "",
  "Thank you."
].join("\r\n");

// The mail link is constant. Never append account details, session data or tokens.
const mailto="mailto:"+contact+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(body);

export default function DeletionRequest() {
  const [feedback,setFeedback]=useState("");
  const [manual,setManual]=useState(false);
  const fallback=useRef<HTMLTextAreaElement>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(body);
      setManual(false);
      setFeedback("Request copied. Paste it into an email to "+contact+" and send it.");
    } catch {
      setManual(true);
      setFeedback("Select and copy the request below, then email it to "+contact+".");
      requestAnimationFrame(()=>{fallback.current?.focus();fallback.current?.select();});
    }
  }

  return <details className="delete-request" onToggle={event=>{
    if(!event.currentTarget.open){setFeedback("");setManual(false);}
  }}>
    <summary>Request account deletion</summary>
    <p>Email <strong>{contact}</strong> from the address on your account. If you signed up by phone or lost access, ask us for a secure way to verify ownership.</p>
    <p>We aim to reply within 48 hours and complete deletion within 30 days of your request. We’ll explain any records we need to keep for legal or verification purposes.</p>
    <p>Never include passwords, one-time codes or ID documents. Review the draft and press Send in your email app. Opening it leaves your account unchanged.</p>
    <div>
      <a href={mailto} onClick={()=>setFeedback("If your email app didn’t open, copy the request and email it to "+contact+".")}>Open email draft</a>
      <button type="button" onClick={copy}>Copy request</button>
    </div>
    <p role="status">{feedback}</p>
    {manual && <textarea ref={fallback} aria-label="Account deletion request to copy" readOnly rows={6} value={body}/>}
  </details>;
}
