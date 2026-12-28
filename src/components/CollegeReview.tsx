import { useLayoutEffect, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { createAnonymousReview, type CollegeRecord, type ReviewRecord } from "../lib/dataAccess";
import { Link } from "../lib/router";
import Icon from "./Icon";
import StarRating from "./StarRating";
import "./college.css";

type Review = Pick<ReviewRecord, "name" | "rating" | "review"> & Partial<ReviewRecord>;

export function ReviewPreview({ review }: { review: Review }) {
  const [expanded, setExpanded] = useState(false);
  const [clipped, setClipped] = useState(false);
  const text = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!text.current || expanded) return;
    const paragraph = text.current;
    const measure = () => setClipped(paragraph.scrollHeight > paragraph.clientHeight + 1);
    const observer = new ResizeObserver(measure);
    observer.observe(paragraph);
    measure();
    return () => observer.disconnect();
  }, [expanded, review.review]);
  return (
    <article className="review-note">
      <header>
        <span className="review-note__avatar" aria-hidden="true">{review.name.slice(0, 1).toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate">{review.name}</h3>
          {review.collegeSlug ? (
            <Link className="block truncate" href={`/explore/${review.collegeSlug}`}>{review.collegeName}</Link>
          ) : review.createdAt && (
            <time dateTime={review.createdAt}>{new Date(review.createdAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}</time>
          )}
        </div>
        {review.rating > 0 && <StarRating value={review.rating} className="review-stars" />}
      </header>
      <p ref={text} className={expanded ? "" : "line-clamp-3"}>{review.review}</p>
      {clipped && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? "Show less" : "Read more"}
      </button>}
    </article>
  );
}

const ratings = ["Choose a rating", "Poor", "Fair", "Good", "Very good", "Excellent"];

export function ReviewDialog({ colleges, college, onClose }: {
  colleges?: CollegeRecord[];
  college?: CollegeRecord;
  onClose: () => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [collegeId, setCollegeId] = useState(college?.id ?? "");
  const [name, setName] = useState("");
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [review, setReview] = useState("");
  const [error, setError] = useState("");
  const [attempted, attempt] = useState(false);
  const [confirmClose, confirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useLayoutEffect(() => {
    const dialog = modal.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const problems={
    college: !collegeId ? "Choose the college you attended." : "",
    rating: !rating ? "Select a rating from 1 to 5 stars." : "",
    name: !name.trim() ? "Enter a name or nickname for your public review." : "",
    review: review.trim().length < 10 ? "Write at least 10 characters, excluding leading and trailing spaces." : "",
  };
  type Field=keyof typeof problems;
  const describe=(key:Field,hint?:string)=>{
    const invalid=attempted && !!problems[key];
    return {"aria-invalid":invalid || undefined,"aria-describedby":[invalid && id+key,hint].filter(Boolean).join(" ")||undefined};
  };
  const note=(key:Field)=>attempted && problems[key] &&
    <span id={id+key} className="review-problem">{problems[key]}</span>;
  const requestClose=()=>{
    if (busy) return;
    if (!submitted && (review.trim() || name.trim() || rating)) confirm(true);
    else onClose();
  };
  useLayoutEffect(()=>{
    if (confirmClose || submitted) modal.current?.querySelector<HTMLButtonElement>("[data-review-action]")?.focus();
  },[confirmClose,submitted]);
  const resume=()=>{
    confirm(false);
    requestAnimationFrame(()=>modal.current?.querySelector("textarea")?.focus());
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || submitted || confirmClose) return;
    attempt(true);
    setError("");
    if (Object.values(problems).some(Boolean)) {
      requestAnimationFrame(()=>modal.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    if(!navigator.onLine) {
      setError("You’re offline. Your text is still here. Reconnect before submitting.");
      return;
    }
    setBusy(true);
    try {
      const result = await createAnonymousReview({ collegeId, name: name.trim(), rating, review: review.trim() });
      if(result.error) setError("We couldn’t confirm your review. Keep this window open and check your connection before trying again.");
      else setSubmitted(true);
    } catch {
      setError("We couldn’t confirm submission. Your review is still here. Check your connection.");
    } finally { setBusy(false); }
  }

  return (
    <dialog ref={modal} className="review-dialog" aria-labelledby={id} data-swipe-ignore
      onCancel={(event) => { event.preventDefault(); if(confirmClose) resume(); else requestClose(); }}
      onClick={(event) => { if (event.target === modal.current) requestClose(); }}>
      {confirmClose && <section className="review-discard">
        <h2 id={id}>Discard this review?</h2>
        <p>Your changes will be lost if you leave.</p>
        <button type="button" data-review-action className="btn-primary" onClick={resume}>Keep writing</button>
        <button type="button" className="btn-ghost" onClick={onClose}>Discard review</button>
      </section>}
      {!confirmClose && <form onSubmit={submit} noValidate aria-busy={busy}>
        <header className="flex items-start justify-between gap-2">
          <div>
            <h2 id={id}>{submitted ? "Thanks for your review" : "Write a review"}</h2>
            <p>{college?.name ?? (submitted ? colleges?.find((c) => c.id === collegeId)?.name : "Choose the college you attended.")}</p>
          </div>
          <button className="review-dialog__close" type="button" aria-label="Close review" disabled={busy} onClick={requestClose}>
            <Icon name="close" className="h-5 w-5" />
          </button>
        </header>
        {!submitted && <fieldset className="grid min-w-0 gap-3" disabled={busy}>
          {!college && <label>College
            <select required aria-label="College" {...describe("college")} className="field-input" value={collegeId} onChange={(e) => setCollegeId(e.target.value)}>
              <option value="">Select a college</option>
              {colleges?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>{note("college")}
          </label>}
          <fieldset className="review-rate" onMouseLeave={() => setHover(0)}>
            <legend>Overall rating</legend>
            <div className="flex items-center">
              {[1,2,3,4,5].map((value) => (
                <label key={value} onMouseEnter={() => setHover(value)}>
                  <input className="sr-only" type="radio" {...describe("rating")} name="rating" value={value}
                    aria-label={`${value} star${value === 1 ? "" : "s"}`} required checked={value === rating}
                    onChange={() => setRating(value)} />
                  <Icon name="star" fill={value <= (hover || rating) ? "currentColor" : "none"}
                    className={value <= (hover || rating) ? "is-selected" : ""} />
                </label>
              ))}
            </div>
            <span>{ratings[hover || rating]}</span>
          </fieldset>
          {note("rating")}
          <label>Display name
            <input className="field-input" aria-label="Display name" {...describe("name",id+"-display")} required maxLength={100} value={name} onChange={(e) => setName(e.target.value)}
              autoComplete="nickname" placeholder="Name or nickname" />
            <span id={id+"-display"} className="review-hint">Shown publicly if your review is approved.</span>
            {note("name")}
          </label>
          <label>Your experience
            <textarea aria-label="Your experience" {...describe("review",id+"-length")} className="field-input" rows={3} required minLength={10} maxLength={3000} value={review}
              onChange={(e) => setReview(e.target.value)} placeholder="What do you wish you’d known about classes, campus or student life?" />
            <span className="review-count" id={id+"-length"}>At least 10 characters · {review.length}/3000</span>
            {note("review")}
          </label>
        </fieldset>}
        {(review.trim() || submitted) && <div>
          <h3 className="mb-1 text-xs font-bold">{submitted ? "Pending approval" : "Review preview"}</h3>
          <ReviewPreview review={{ name: name.trim() || "Display name", rating, review: review.trim() }} />
        </div>}
        {error && <p role="alert" className="text-sm font-bold text-red-700">{error}</p>}
        {submitted ? (
          <>
            <p role="status">Only you can see this preview. Your review will appear publicly after approval.</p>
            <button type="button" data-review-action className="btn-primary" onClick={onClose}>Done</button>
          </>
        ) : (
          <>
            <p>No sign-in required. We check reviews before publishing them.</p>
            <button className="btn-primary" type="submit" disabled={busy}>
              {busy ? "Submitting…" : "Submit review"} <Icon name="arrow" className="h-4 w-4" />
            </button>
          </>
        )}
      </form>}
    </dialog>
  );
}
