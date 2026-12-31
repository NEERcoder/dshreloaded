import { useState, useEffect } from "react";
import {
  admin,
  choose,
  answerText,
  emptyQuestion,
  explain,
  isChoice,
  labels,
  media,
  needsStorage,
  readRoster,
  settings,
  stamp,
  type Kind,
  type Paper,
  type Question,
  type Target,
  type Listed,
  type Review,
} from "./api";
import { adminSetStatus } from "../lib/applicationAccess";
import Icon from "../components/Icon";

const local = (iso: string) =>
  new Date(Date.parse(iso) - new Date(iso).getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
function create(): Paper {
  return {
    title: "",
    opportunity: "",
    opens: new Date().toISOString(),
    closes: new Date(Date.now() + 86400000).toISOString(),
    duration: 1800,
    kind: "quiz",
    published: false,
    settings: { ...settings },
    questions: [],
  };
}
function issue(q: Question) {
  if (!q.text.trim()) return "Add question text";
  if (
    isChoice(q) &&
    (q.options.some((x) => !x.trim()) ||
      q.options.length < 2 ||
      new Set(q.options.map((x) => x.trim())).size !== q.options.length)
  )
    return "Check options";
  if (
    (isChoice(q) || q.type === "blank") &&
    (!q.key || (isChoice(q) && q.key.split(",").some((k) => !q.options[+k])))
  )
    return "Check answer key";
  if (q.points <= 0 || q.seconds < 0 || q.penalty < 0)
    return "Check marks and time";
  return "";
}
function Editor({
  value,
  targets,
  back,
  ready,
}: {
  value: Paper;
  targets: Target[];
  back: () => void;
  ready: boolean;
}) {
  const [p, set] = useState(value),
    [tab, step] = useState(0),
    [msg, tell] = useState(""),
    [busy, wait] = useState(false),
    [paste, type] = useState(""),
    [reviewed, confirm] = useState(false);
  const video = p.kind === "interview",
    s = p.settings,
    qs = p.questions,
    target = targets.find((t) => t.id === p.opportunity);
  const patch = (change: Partial<Paper>) => {
    set({ ...p, ...change });
    confirm(false);
    tell("");
  };
  const policy = (change: Partial<typeof settings>) =>
    patch({ settings: { ...s, ...change } });
  const update = (i: number, v: Partial<Question>) =>
    patch({ questions: qs.map((q, j) => (j === i ? { ...q, ...v } : q)) });
  const invalid = qs.filter(issue);
  const duplicates = qs.filter((q, i) =>
    qs
      .slice(0, i)
      .some((x) => x.text.trim().toLowerCase() === q.text.trim().toLowerCase()),
  );
  const max = video ? 5 : 100;
  async function load(file?: File) {
    wait(true);
    try {
      const lib = await import("./import");
      const items = file ? await lib.importPaper(file) : lib.parseText(paste);
      if (!items.length)
        throw Error(
          "No numbered questions detected. Use the template or enter manually.",
        );
      if (qs.length + items.length > max)
        throw Error("Too many questions. Import up to " + max + " in total.");
      patch({ questions: [...qs, ...items] });
      type("");
      tell(
        items.length +
          " questions imported. Check answers and formatting before publishing.",
      );
    } catch (e) {
      tell(explain(e));
    } finally {
      wait(false);
    }
  }
  async function save(published: boolean) {
    wait(true);
    try {
      const v = {
        ...p,
        published,
        duration: video ? Math.max(120, qs.length * 33 + 90) : p.duration,
      };
      if (
        !p.opportunity ||
        !p.title.trim() ||
        !p.opens ||
        !p.closes ||
        Date.parse(p.opens) >= Date.parse(p.closes)
      )
        throw Error("Choose an opportunity, title and valid start window.");
      if (published && needsStorage(v)) await media("status");
      await admin("save", v);
      back();
    } catch (e) {
      tell(explain(e));
    } finally {
      wait(false);
    }
  }
  function num(
    name: string,
    v: number,
    cb: (v: number) => void,
    min = 0,
    max = 10000,
  ) {
    return (
      <label>
        {name}
        <input
          type="number"
          value={v}
          min={min}
          max={max}
          onChange={(e) => cb(Math.min(max, Math.max(+e.target.value, min)))}
        />
      </label>
    );
  }
  const types = Object.keys(labels).filter((k) => k !== "video") as Kind[];
  return (
    <>
      <div className="ax-row">
        <button className="ax-link" onClick={back}>
          ← Overview
        </button>
        <button disabled={busy} onClick={() => void save(false)}>
          Save draft
        </button>
      </div>
      <div className="ax-tabs">
        {["Setup", "Questions", "Rules", "Preview"].map((t, i) => (
          <button
            key={t}
            aria-pressed={tab === i}
            onClick={() => {
              step(i);
              tell("");
            }}
          >
            {i + 1} · {t}
          </button>
        ))}
      </div>
      {msg && (
        <p role="status" className="ax-note">
          {msg}
        </p>
      )}
      {tab === 0 && (
        <section className="ax-card">
          <h2>Assessment details</h2>
          <label>
            Title
            <input
              maxLength={140}
              value={p.title}
              onChange={(e) => patch({ title: e.target.value })}
              placeholder="Round 1 · Consulting knowledge"
            />
          </label>
          <div className="ax-grid">
            <label>
              Opportunity
              <select
                value={p.opportunity}
                onChange={(e) =>
                  patch({ opportunity: e.target.value, round_id: "" })
                }
              >
                <option value="">Choose a listing</option>
                {targets.map((t) => (
                  <option value={t.id} key={t.id}>
                    {t.category} · {t.title}
                  </option>
                ))}
              </select>
            </label>
            {target?.category === "competition" ? (
              <label>
                Competition round
                <select
                  value={p.round_id || ""}
                  onChange={(e) => patch({ round_id: e.target.value })}
                >
                  <option value="">Choose a round</option>
                  {target.rounds?.map((r) => (
                    <option value={r.id} key={r.id}>
                      {r.title}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label>
              Format
              <select
                disabled={!!qs.length}
                value={p.kind}
                onChange={(e) =>
                  patch({
                    kind: e.target.value as Paper["kind"],
                    settings: {
                      ...s,
                      photos: 0,
                      audio: 0,
                      extra: 0,
                      shuffle: false,
                    },
                  })
                }
              >
                <option value="quiz">Online quiz</option>
                <option
                  disabled={target?.category !== "internship"}
                  value="interview"
                >
                  Recorded interview
                </option>
              </select>
            </label>
            {(["opens", "closes"] as const).map((k) => (
              <label key={k}>
                {k === "opens" ? "First start" : "Last permitted start"}
                <input
                  type="datetime-local"
                  value={p[k] ? local(p[k]) : ""}
                  onChange={(e) =>
                    patch({
                      [k]: e.target.value
                        ? new Date(e.target.value).toISOString()
                        : "",
                    })
                  }
                />
              </label>
            ))}
            {!video &&
              num(
                "Minutes per attempt",
                p.duration / 60,
                (v) => patch({ duration: Math.round(v * 60) }),
                1,
                240,
              )}
          </div>
          <small>
            Times in {Intl.DateTimeFormat().resolvedOptions().timeZone}.
            Everyone gets the full duration, including late starters. Choose the
            format before adding questions.
          </small>
          <label>
            Student instructions
            <textarea
              value={s.instructions}
              onChange={(e) => policy({ instructions: e.target.value })}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={s.invite}
              onChange={(e) => policy({ invite: e.target.checked })}
            />
            {target?.category === "competition"
              ? "Require a shortlist for later rounds"
              : "Shortlisted applicants only"}
          </label>
          <small>
            {target?.category === "competition"
              ? "Registered solo students and captains play round one. Later rounds require a previous submission."
              : "Requires a JAVLIN internship application."}
          </small>
        </section>
      )}
      {tab === 1 && (
        <>
          {!video && (
            <section className="ax-card">
              <h2>Import questions</h2>
              <small>
                DOCX, XLSX, text PDF, CSV or TXT · 8 MB maximum. Review the
                extracted options and answer key.
              </small>
              <div className="ax-actions">
                <label className="ax-file">
                  Upload file
                  <input
                    disabled={busy}
                    type="file"
                    accept=".docx,.xlsx,.pdf,.txt,.csv"
                    onChange={(e) => {
                      if (e.target.files?.[0]) void load(e.target.files[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                <a href="/assessment-templates/quiz.docx" download>
                  Word template
                </a>
                <a href="/assessment-templates/quiz.xlsx" download>
                  Excel template
                </a>
                <a href="/assessment-templates/quiz.csv" download>
                  CSV
                </a>
              </div>
              <details>
                <summary>Paste numbered questions</summary>
                <textarea
                  placeholder="1. Question text…"
                  value={paste}
                  onChange={(e) => type(e.target.value)}
                />
                <button
                  disabled={busy || !paste.trim()}
                  onClick={() => void load()}
                >
                  Extract questions
                </button>
              </details>
            </section>
          )}
          <div className="ax-row">
            <h2>
              Questions · {qs.length}/{max}
            </h2>
            <small>
              {invalid.length} need review · {duplicates.length} repeated
            </small>
          </div>
          {qs.map((q, i) => (
            <details
              key={q.id}
              open={!!issue(q) || undefined}
              className="ax-card"
            >
              <summary>
                {i + 1}. {duplicates.includes(q) ? "Possible duplicate · " : ""}
                {q.text.slice(0, 68) || "New question"}{" "}
                {issue(q) && <b className="ax-warn"> · {issue(q)}</b>}
              </summary>
              {!video && (
                <label>
                  Type
                  <select
                    value={q.type}
                    onChange={(e) =>
                      update(i, {
                        ...emptyQuestion(e.target.value as Kind),
                        id: q.id,
                        text: q.text,
                      })
                    }
                  >
                    {types.map((k) => (
                      <option key={k} value={k}>
                        {labels[k]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Question {i + 1}
                <textarea
                  value={q.text}
                  onChange={(e) => update(i, { text: e.target.value })}
                />
              </label>
              {isChoice(q) && (
                <>
                  <small>
                    Select the correct option{q.type === "multi" ? "s" : ""}
                  </small>
                  {q.options.map((v, j) => (
                    <div className="ax-opt" key={j}>
                      <input
                        aria-label={"Correct option " + (j + 1)}
                        type={q.type === "multi" ? "checkbox" : "radio"}
                        name={q.id}
                        checked={q.key.split(",").includes(String(j))}
                        onChange={() =>
                          update(i, { key: choose(q, q.key, String(j)) })
                        }
                      />
                      <input
                        readOnly={q.type === "boolean"}
                        aria-label={"Option " + (j + 1)}
                        value={v}
                        onChange={(e) =>
                          update(i, {
                            options: q.options.map((o, m) =>
                              j === m ? e.target.value : o,
                            ),
                          })
                        }
                      />
                      {q.options.length > 2 && (
                        <button
                          aria-label="Remove option"
                          onClick={() =>
                            update(i, {
                              options: q.options.filter((_, m) => m !== j),
                              key: "",
                            })
                          }
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                  {q.type !== "boolean" && q.options.length < 10 && (
                    <button
                      onClick={() => update(i, { options: [...q.options, ""] })}
                    >
                      + Option
                    </button>
                  )}
                </>
              )}
              {q.type === "blank" && (
                <label>
                  Answer (case insensitive)
                  <input
                    value={q.key}
                    onChange={(e) => update(i, { key: e.target.value })}
                  />
                </label>
              )}
              {!video && (
                <label>
                  Explanation
                  <input
                    value={q.explanation}
                    onChange={(e) => update(i, { explanation: e.target.value })}
                  />
                </label>
              )}
              <div className="ax-grid">
                {num("Marks", q.points, (v) => update(i, { points: v }), 1)}
                {!video &&
                  num("Negative marks", q.penalty, (v) =>
                    update(i, { penalty: v }),
                  )}
                {!video &&
                  num(
                    "Seconds · 0 for no limit",
                    q.seconds,
                    (v) => update(i, { seconds: v }),
                    0,
                    14400,
                  )}
              </div>
              {!video && (
                <label>
                  Question image · PNG or JPEG up to 250 KB
                  <input
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      if (
                        f.size > 250000 ||
                        !["image/png", "image/jpeg"].includes(f.type)
                      )
                        return tell("Use a PNG or JPEG up to 250 KB.");
                      const reader = new FileReader();
                      reader.onload = () =>
                        update(i, { image: String(reader.result) });
                      reader.readAsDataURL(f);
                    }}
                  />
                </label>
              )}
              {q.image && (
                <button onClick={() => update(i, { image: undefined })}>
                  Remove image
                </button>
              )}
              <div className="ax-actions">
                <button
                  disabled={!i}
                  onClick={() => {
                    const next = qs.slice();
                    next.splice(i - 1, 0, ...next.splice(i, 1));
                    patch({ questions: next });
                  }}
                >
                  ↑ Move up
                </button>
                <button
                  disabled={qs.length >= max}
                  onClick={() =>
                    patch({
                      questions: [...qs, { ...q, id: crypto.randomUUID() }],
                    })
                  }
                >
                  Duplicate
                </button>
                <button
                  onClick={() =>
                    patch({ questions: qs.filter((x) => x !== q) })
                  }
                >
                  Remove
                </button>
              </div>
            </details>
          ))}
          <button
            disabled={qs.length >= max}
            onClick={() =>
              patch({
                questions: [...qs, emptyQuestion(video ? "video" : "single")],
              })
            }
          >
            + Add question
          </button>
        </>
      )}
      {tab === 2 && (
        <section className="ax-card">
          <h2>Monitoring</h2>
          <p>
            Camera and microphone required. One warning, then automatic
            submission on the second confirmed departure. Movement signals go to
            review.
          </p>
          {!video ? (
            <>
              <div className="ax-grid">
                {num(
                  "Random photos",
                  s.photos,
                  (v) => policy({ photos: v }),
                  0,
                  10,
                )}
                {num(
                  "Audio seconds",
                  s.audio,
                  (v) => policy({ audio: v }),
                  0,
                  20,
                )}
                {num(
                  "Extra event photos",
                  s.extra,
                  (v) => policy({ extra: v }),
                  0,
                  3,
                )}
              </div>
              <button onClick={() => policy({ photos: 0, audio: 0, extra: 0 })}>
                Local checks only · no saved media
              </button>
            </>
          ) : (
            <p>
              Three seconds to prepare and 30 seconds per recorded answer. No
              retakes.
            </p>
          )}
          <small>
            Private Drive files expire after 15 days.{" "}
            {needsStorage(p) && !ready ? "Verify Drive before publishing." : ""}
          </small>
          <h2>Scoring & release</h2>
          <div className="ax-grid">
            {(
              [
                ["shuffle", "Shuffle questions"],
                ["mix", "Shuffle options"],
                ["auto", "Auto-release after closing and review"],
                ["scores", "Show scores"],
                ["solutions", "Show answer key after release"],
                ["ranking", "Anonymous top 10 and personal rank"],
              ] as const
            ).map(([k, t]) =>
              video && ["mix", "shuffle", "solutions"].includes(k) ? null : (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={s[k]}
                    onChange={(e) => policy({ [k]: e.target.checked })}
                  />
                  {t}
                </label>
              ),
            )}
          </div>
          <div className="ax-grid">
            <label>
              Qualification
              <select
                value={s.rule}
                onChange={(e) => policy({ rule: e.target.value })}
              >
                <option value="manual">Admin decides</option>
                <option value="score">Minimum marks</option>
                <option value="percent">Minimum percentage</option>
                <option value="top">Top N</option>
              </select>
            </label>
            {s.rule !== "manual" &&
              num(
                "Threshold",
                s.cutoff,
                (v) => policy({ cutoff: v }),
                0,
                s.rule === "percent" ? 100 : 100000,
              )}
          </div>
          <small>
            Ties use the shortest attempt first. Release updates the linked
            competition round. Set internship decisions separately after review.
          </small>
        </section>
      )}
      {tab === 3 && (
        <>
          <section className="ax-banner">
            <small>
              {video ? "Interview" : "Quiz"} · {qs.length} questions
            </small>
            <h2>{p.title}</h2>
            <p>{s.instructions}</p>
            <p>
              {video ? "30 seconds per answer" : p.duration / 60 + " minutes"} ·{" "}
              {qs.reduce((a, q) => a + q.points, 0)} marks
            </p>
          </section>
          {qs.map((q, i) => (
            <section key={q.id} className="ax-card">
              <small>
                {labels[q.type]} · {q.points} marks{" "}
                {q.seconds > 0 ? " · " + q.seconds + "s" : ""}
              </small>
              <h2>
                {i + 1}. {q.text}
              </h2>
              {q.image && <img src={q.image} alt="Question" />}
              {isChoice(q) &&
                q.options.map((o, j) => (
                  <div className="ax-choice" key={j}>
                    {o}
                  </div>
                ))}
              <b>{issue(q) || "Admin key · " + answerText(q, q.key)}</b>
              <p>{q.explanation}</p>
            </section>
          ))}
          <label>
            <input
              type="checkbox"
              checked={reviewed}
              onChange={(e) => confirm(e.target.checked)}
            />
            I checked every question and key. Publishing locks the paper.
          </label>
        </>
      )}
      <div className="ax-row">
        <button disabled={!tab} onClick={() => step(tab - 1)}>
          Previous
        </button>
        {tab < 3 ? (
          <button
            className="ax-primary"
            onClick={() => {
              step(tab + 1);
              window.scrollTo(0, 0);
            }}
          >
            Continue →
          </button>
        ) : (
          <button
            className="ax-primary"
            disabled={busy || !reviewed || !!invalid.length || !qs.length}
            onClick={() => void save(true)}
          >
            Publish
          </button>
        )}
      </div>
      {msg && <p className="ax-note">{msg}</p>}
    </>
  );
}

function Clip({ slot, attempt }: { slot: string; attempt: string }) {
  const [url, set] = useState(""),
    [msg, tell] = useState("");
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  async function show() {
    tell("Loading…");
    try {
      const b = await media("view", attempt, slot);
      set(URL.createObjectURL(b));
    } catch {
      tell("File expired or unavailable");
    }
  }
  if (!url)
    return (
      <button disabled={msg==="Loading…"} onClick={() => void show()}>
        {slot} · {msg || "View"}
      </button>
    );
  return (
    <div>
      {slot.startsWith("audio") ? (
        <audio controls src={url} />
      ) : slot.startsWith("video") ? (
        <video controls playsInline src={url} />
      ) : (
        <img src={url} alt={slot} />
      )}
    </div>
  );
}
function Results({ p, back }: { p: Paper; back: () => void }) {
  const [rows, set] = useState<Review[]>([]),
    [r, view] = useState<Review>(),
    [name, who] = useState(""),
    [query, search] = useState(""),
    [offset, page] = useState(0),
    [msg, tell] = useState(""),
    [busy, wait] = useState(false),
    [checking, setChecking] = useState(false);
  const id = p.id;
  const reviewing = !!r;
  const [rosterState, setRosterState] = useState<"loading"|"ready"|"error">("loading");
  const [revision, reload] = useState(0);
  useEffect(() => {
    // An open review owns its own edits. It never needs roster polling.
    if (reviewing) return;
    let disposed=false;
    let timer: number;
    let controller: AbortController | undefined;
    set([]);
    setRosterState("loading");
    const load=async()=>{
      if (document.hidden || disposed || controller) return;
      const request=new AbortController();
      controller=request;
      const timeout=window.setTimeout(()=>request.abort(),12000);
      try {
        const result=await readRoster({id,offset,search:query}, request.signal);
        if(disposed || controller!==request)return;
        set(result);
        setRosterState("ready");
      } catch {
        if(!disposed && controller===request)setRosterState("error");
      } finally {
        clearTimeout(timeout);
        if(!disposed && controller===request){
          controller=undefined;
          timer=window.setTimeout(load,30000);
        }
      }
    };
    const stop=()=>{
      clearTimeout(timer);
      controller?.abort();
      controller=undefined;
    };
    const visibility=()=>{
      stop();
      if(!document.hidden)void load();
    };
    document.addEventListener("visibilitychange",visibility);
    timer=window.setTimeout(load,query?300:0);
    return ()=>{
      disposed=true;
      stop();
      document.removeEventListener("visibilitychange",visibility);
    };
  },[id,query,offset,reviewing,revision]);
  async function checkUploads(attempt: string) {
    setChecking(true);
    try {
      const result: {recovered: string[]; remaining: number} = await media("recover", attempt);
      // Re-read the confirmed list even if a previous response was lost.
      // Keep the reviewer's unsaved marks, notes and decision intact.
      const current = await admin<Review>("review", {id, attempt});
      view(previous => previous?.id===attempt ? {...previous, media:current.media} : previous);
      const count = result.recovered.length;
      tell([
        count ? `Recovered ${count} ${count===1?"file":"files"}.` : "",
        result.remaining ? `${result.remaining} still unconfirmed. Try again after the upload finishes.` : "",
        !count && !result.remaining ? "No pending uploads found for this attempt." : "",
      ].filter(Boolean).join(" "));
    } finally {
      setChecking(false);
    }
  }
  async function run(fn: () => Promise<void>) {
    wait(true);
    tell("");
    try {
      await fn();
    } catch (e) {
      tell(explain(e));
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <div className="ax-row">
        <button disabled={busy} onClick={r ? () => {tell(""); view(undefined)} : back}>
          ← {r ? "Attempts" : "Overview"}
        </button>
        {!r && !p.released && (
          <button
            className="ax-primary"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                if (
                  window.confirm("Release results and update round decisions?")
                ) {
                  await admin("release", { id });
                  back();
                }
              })
            }
          >
            Release results
          </button>
        )}
      </div>
      <h2>{p.title}</h2>
      {msg && <p role="status" className="ax-note">{msg}</p>}
      {r ? (
        <section className="ax-card">
          <h2>{name}</h2>
          <small>
            {r.submitted ? "Submitted" : "Active"} · {r.strikes} strikes · {stamp(r.started)}
          </small>
          {r.appeal && <p className="ax-note">Appeal · {r.appeal}</p>}
          <details>
            <summary>Activity · {r.events.length}</summary>
            {r.events.map((e, i) => (
              <p key={i}>
                {new Date(e.at).toLocaleTimeString()} · {e.type}
              </p>
            ))}
          </details>
          {needsStorage(p) && <div className="ax-actions">
            <button type="button" disabled={busy} aria-busy={checking}
              onClick={() => void run(() => checkUploads(r.id))}>
              {checking ? "Checking Drive…" : "Check pending uploads"}
            </button>
          </div>}
          {r.media.length === 0 && (
            <p className="ax-note">No saved media is available for this attempt.</p>
          )}
          <div className="ax-actions">
            {r.media
              .filter((x) => !x.startsWith("video"))
              .map((x) => (
                <Clip key={x} slot={x} attempt={r.id} />
              ))}
          </div>
          {p.questions.map((q, i) => (
            <div className="ax-review" key={q.id}>
              <b>
                {i + 1}. {q.text}
              </b>
              {q.type === "video" ? (
                r.media.includes("video-" + i) ? (
                  <Clip slot={"video-" + i} attempt={r.id} />
                ) : (
                  <p>Clip unavailable</p>
                )
              ) : (
                <p>{answerText(q, r.answers[q.id])}</p>
              )}
              {["essay", "short", "video"].includes(q.type) ? (
                <label>
                  Marks out of {q.points}
                  <input
                    type="number"
                    min="0"
                    max={q.points}
                    value={r.marks[q.id] ?? ""}
                    onChange={(e) =>
                      view({
                        ...r,
                        marks: { ...r.marks, [q.id]: +e.target.value },
                      })
                    }
                  />
                </label>
              ) : (
                <small>Correct · {answerText(q, q.key)}</small>
              )}
            </div>
          ))}
          {r.submitted && (
            <>
              <label>
                Private evaluation notes
                <textarea
                  placeholder="Relevance, communication and subject knowledge"
                  value={r.notes || ""}
                  onChange={(e) => view({ ...r, notes: e.target.value })}
                />
              </label>
              {r.appeal && (
                <label>
                  Reply to student
                  <textarea
                    value={r.resolution || ""}
                    onChange={(e) => view({ ...r, resolution: e.target.value })}
                  />
                </label>
              )}
              <label>
                Assessment decision
                <select
                  value={r.decision || "reviewed"}
                  onChange={(e) => view({ ...r, decision: e.target.value })}
                >
                  <option value="reviewed">Reviewed · use release rules</option>
                  <option value="qualified">Shortlisted</option>
                  <option value="not_selected">Not qualified</option>
                </select>
              </label>
              <button
                className="ax-primary"
                disabled={busy || !!(p.released && !r.appeal)}
                onClick={() =>
                  void run(async () => {
                    await admin("grade", {
                      ...r,
                      id,
                      attempt: r.id,
                      decision: r.decision || "reviewed",
                    });
                    view(undefined);
                    tell("Review saved");
                  })
                }
              >
                Save evaluation
              </button>
              {r.application && (
                <div className="ax-actions">
                  {(["shortlisted", "under_review", "rejected"] as const).map(
                    (k) => (
                      <button
                        key={k}
                        disabled={busy}
                        onClick={() =>
                          void run(async () => {
                            if (
                              !window.confirm(
                                "Update internship application to " + k + "?",
                              )
                            )
                              return;
                            const res = await adminSetStatus(
                              r.application!,
                              k,
                              "Assessment review",
                            );
                            if (res.error) throw Error(res.error);
                            tell("Application updated");
                          })
                        }
                      >
                        {k.replace("_", " ")}
                      </button>
                    ),
                  )}
                </div>
              )}
            </>
          )}
        </section>
      ) : (
        <>
          <input
            type="search"
            aria-label="Search attempts by student name or attempt ID"
            placeholder="Student name or attempt ID"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              page(0);
            }}
          />
          {rosterState==="loading" && <p role="status">Loading attempts…</p>}
          {rosterState==="error" && <div role="alert" className="ax-row">
            <span>Couldn’t refresh attempts. Check your connection.</span>
            <button onClick={()=>reload(n=>n+1)}>Retry</button>
          </div>}
          {rosterState==="ready" && !rows.length && <p className="ax-card">No matching attempts yet.</p>}
          {rows.map((x) => (
            <button
              key={x.id}
              disabled={busy}
              className="ax-row ax-card"
              onClick={() =>
                void run(async () => {
                  who(x.name);
                  view(await admin("review", { id, attempt: x.id }));
                })
              }
            >
              <span>
                {x.name}
                <small>
                  {stamp(x.started)} · {x.submitted ? "Submitted" : "Active"}{x.reason==="time" ? " · Time expired" : x.reason==="rule" ? " · Auto-submit" : ""}
                </small>
              </span>
              <span>
                {x.appealed ? "Appeal · " : ""}
                {x.incidents ? "⚑ " + x.incidents + " · " : ""}
                {x.score ?? "N/A"} {x.decision?.replace("_", " ")} →
              </span>
            </button>
          ))}
          <div className="ax-row">
            <button disabled={!offset} onClick={() => page(offset - 50)}>
              Previous
            </button>
            <button
              disabled={rows.length < 50}
              onClick={() => page(offset + 50)}
            >
              Next
            </button>
          </div>
        </>
      )}
    </>
  );
}
export default function Admin() {
  const [query, search] = useState("");
  const [filter, filterBy] = useState("all");
  const [data, set] = useState<{ papers: Listed[]; targets: Target[] }>(),
    [edit, open] = useState<Paper>(),
    [result, show] = useState<Paper>(),
    [msg, tell] = useState(""),
    [ready, drive] = useState(false);
  function refresh() {
    open(undefined);
    show(undefined);
    tell("");
    void admin<NonNullable<typeof data>>("list")
      .then(set)
      .catch((e) => tell(explain(e)));
  }
  useEffect(refresh, []);
  async function pick(p: Listed, clone = false) {
    try {
      const item = await admin<Paper>("get", { id: p.id });
      if (clone)
        open({
          ...item,
          id: undefined,
          published: false,
          released: false,
          title: item.title + " copy",
        });
      else if (p.published) show(item);
      else open(item);
    } catch (e) {
      tell(explain(e));
    }
  }
  const papers = data?.papers.filter(p=>p.title.toLowerCase().includes(query.trim().toLowerCase()) &&
    (filter==="all" || filter===(p.released?"released":p.published?"published":"draft")));
  if (result) return <Results p={result} back={refresh} />;
  if (data && edit)
    return (
      <Editor
        value={edit}
        targets={data.targets}
        back={refresh}
        ready={ready}
      />
    );
  return (
    <>
      <section className="ax-banner">
        <small>Admin workspace</small>
        <h1>Assessments</h1>
        <p>Build a quiz, review interviews and publish results.</p>
        <button onClick={() => open(create())} disabled={!data}>
          + Create assessment
        </button>
      </section>
      <div className="ax-row">
        <h2>All assessments</h2>
        <button
          onClick={() =>
            void media("status")
              .then(() => {
                drive(true);
                tell("Private Drive is ready.");
              })
              .catch((e) => {
                drive(false);
                tell(explain(e));
              })
          }
        >
          <Icon name="settings" /> Check Drive
        </button>
      </div>
      {msg && <p className="ax-note">{msg}</p>}
      {!ready && (
        <details className="ax-card">
          <summary>Recording storage & privacy</summary>
          <p>
            Use a dedicated Google OAuth client with Drive file access. The
            project owner must configure DRIVE_CLIENT_ID, DRIVE_CLIENT_SECRET
            and DRIVE_REFRESH_TOKEN in Supabase Edge Function Secrets. Never
            enter credentials here.
          </p>
          <p>
            For quizzes without stored evidence, choose Local checks only in
            Rules. Camera and microphone checks still run. Interviews require a
            successful Drive check.
          </p>
        </details>
      )}
      {data && !data.papers.length && (
        <div className="ax-card">
          <h2>Start with a question paper</h2>
          <p>
            Create a draft, then import a Word document, spreadsheet or text
            PDF. Your draft stays private until you publish.
          </p>
          <a href="/assessment-templates/quiz.docx" download>
            Download sample Word file ↓
          </a>
        </div>
      )}
      {!!data?.papers.length && <div className="ax-search">
        <input aria-label="Find assessment" type="search" placeholder="Find assessment" value={query} onChange={e=>search(e.target.value)}/>
        <select value={filter} aria-label="Filter assessments" onChange={e=>filterBy(e.target.value)}>
          <option value="all">All ({data.papers.length})</option><option value="draft">Draft</option>
          <option value="published">Published</option><option value="released">Results released</option>
        </select>
      </div>}
      {data?.papers.length && !papers?.length ? <p>No matching assessments</p> : null}
      {papers?.map((p) => (
        <section className="ax-card ax-paper-row" key={p.id}>
          <small>
            {p.kind} · {p.count} questions ·{" "}
            {p.released
              ? "Results released"
              : p.published
                ? "Published"
                : "Draft"}
          </small>
          <h2>{p.title}</h2>
          <p>
            {stamp(p.opens)} – {stamp(p.closes)} · {p.attempts} attempts ·{" "}
            {p.active} active
          </p>
          <div className="ax-actions">
            <button className="ax-primary" onClick={() => void pick(p)}>
              {p.published ? "Review attempts" : "Edit draft"}
            </button>
            <button onClick={() => void pick(p, true)}>Duplicate</button>
          </div>
        </section>
      ))}
    </>
  );
}
