import { cue } from "../lib/feedback";
import { useEffect, useState, useRef } from "react";
import {
  answerText,
  choose,
  clock,
  explain,
  isChoice,
  labels,
  media,
  needsStorage,
  rpc,
  stamp,
  type Live,
  type Listed,
} from "./api";
import {
  listen,
  recordStream,
  request,
  useCamera,
  videoFormat,
} from "./monitor";
import Icon from "../components/Icon";
import DialogLayer from "../components/DialogLayer";

function scrollTestToTop(){
  const layer=document.querySelector(".entry-test")?.closest("dialog");
  if(layer)layer.scrollTop=0;
  else window.scrollTo(0,0);
}
export function List({ opportunity }: { opportunity?: string }) {
  const [rows, set] = useState<Listed[]>(),
    [error, tell] = useState("");
  useEffect(() => {
    let ok = true;
    void rpc<Listed[]>("list", { opportunity: opportunity || undefined })
      .then((r) => {
        if (ok) set(r);
      })
      .catch((e) => tell(explain(e)));
    return () => {
      ok = false;
    };
  }, [opportunity]);
  if (opportunity === "") {
    const upcoming = rows
      ?.slice()
      .slice(0, 3);
    if (!upcoming?.length) return null;
    return (
      <div className="ax-card">
        {upcoming.map((x) => (
          <a key={x.id} href={"/assessment/" + x.id}>
            {x.released
              ? "Results ready"
              : x.submitted ? "Submitted" : x.started
                ? "Resume"
                : Date.parse(x.opens) > Date.now()
                  ? "Scheduled"
                  : "Available"}{" "}
            · {x.title} →
          </a>
        ))}
      </div>
    );
  }
  if (opportunity && !rows?.length) return null;
  return (
    <>
      {!opportunity && (
        <section className="ax-banner">
          <small>Student workspace</small>
          <h1>My assessments</h1>
          <p>Competition quizzes and internship interviews</p>
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      {!rows && !error && <p>Checking eligibility…</p>}
      {rows && !rows.length && (
        <div className="ax-card">
          <h2>No assessments available yet</h2>
          <p>
            Tests appear here for eligible internship applicants, solo
            participants and registered team captains.
          </p>
          <a href="/opportunities/competitions">Browse competitions →</a>
        </div>
      )}
      {rows?.map((a) => (
        <a className="ax-card ax-row" href={"/assessment/" + a.id} key={a.id}>
          <span>
            <small>
              {a.kind} · {a.count} questions ·{" "}
              {a.kind === "quiz" ? a.duration / 60 + " min" : "30s per answer"}
            </small>
            <h2>{a.title}</h2>
            <p>{a.owner}</p>
            {!a.submitted && (
              <small>
                {a.started
                  ? "Ends " + stamp(a.deadline!)
                  : "Start between " +
                    stamp(a.opens) +
                    " and " +
                    stamp(a.closes)}
              </small>
            )}
          </span>
          <strong className="ax-tag" data-progress={a.submitted ? "submitted" : undefined}>
            {a.released
              ? "Results"
              : a.submitted
                ? "Submitted"
                : a.started
                  ? "Resume"
                  : Date.parse(a.opens) > Date.now()
                    ? "Upcoming"
                    : "Start"}{" "}
            →
          </strong>
        </a>
      ))}
    </>
  );
}
function Video({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current!;
    v.srcObject = stream;
    return () => {
      v.srcObject = null;
    };
  }, [stream]);
  return (
    <video
      ref={ref}
      autoPlay
      muted
      playsInline
      className="ax-camera"
      aria-label="Camera preview"
    />
  );
}
function Result({ a, update, uploads }: { a: Live; update: (v: Live) => void; uploads: string }) {
  const receiptHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (document.activeElement === document.body || document.activeElement?.id === "main-content")
      receiptHeading.current?.focus();
  }, []);
  const [opportunity, target] = useState("");
  useEffect(() => {
    let active = true;
    void rpc<Listed[]>("list").then(items => {
      const item = items.find(row => row.id === a.id);
      if (active && item) target(item.opportunity);
    }).catch(() => {});
    return () => { active = false; };
  }, [a.id]);
  const [text, type] = useState(""),
    [msg, tell] = useState("");
  return (
    <>
      <section className="ax-banner ax-receipt">
        <span className="ax-received"><Icon name="check-circle"/> Submitted</span>
        <small>{a.title}</small>
        <h1 ref={receiptHeading} tabIndex={-1} aria-describedby="receipt-outcome">
          {a.released ? "Results" : "Submission receipt"}
        </h1>
        <p id="receipt-outcome">
          {a.reason === "rule"
            ? "Automatically submitted after two confirmed departures."
            : a.reason === "time"
              ? "Time expired. Saved responses are preserved."
              : "Your submission was received."}
        </p>
        {a.missingMedia && (
          <p>
            Incomplete interview · Required clips are missing. Request review
            below.
          </p>
        )}
        <p>
          {stamp(a.submitted!)} · {a.strikes} strikes
        </p>
        {a.released ? (
          <h2>
            {a.score != null && a.score + " / " + a.maximum + " · "}
            {a.decision?.replace("_", " ")}
          </h2>
        ) : (
          <p>Results are pending release.</p>
        )}
      </section>
      {uploads && <div role="status" className="ax-note">{uploads}</div>}
      {!uploads.startsWith("Finishing") && <nav className="ax-actions ax-return">
        {opportunity && <a href={"/opportunities/"+opportunity}>Back to listing →</a>}
        <a href="/assessments">My assessments</a>
      </nav>}
      {a.ranking && (
        <section className="ax-card">
          <h2>Participant leaderboard</h2>
          {a.ranking.map((r) => (
            <p key={r.rank}>
              #{r.rank} · {r.mine ? "You" : "Participant"}{" "}
              {r.score != null ? " · " + r.score + " marks" : ""}
            </p>
          ))}
        </section>
      )}
      {a.solutions?.map((q, i) => (
        <details key={q.id} className="ax-card">
          <summary>
            {i + 1}. {q.text}
          </summary>
          <p>Your answer · {answerText(q, a.answers[q.id])}</p>
          <b>Key · {answerText(q, q.key)}</b>
          <p>{q.explanation}</p>
        </details>
      ))}
      <details className="ax-card" open={!!a.appeal}>
        <summary>Request a review</summary>
        {a.appeal ? (
          <>
            <p>{a.appeal}</p>
            <b>{a.resolution || "Awaiting review"}</b>
          </>
        ) : (
          <>
            <label>
              Explain what happened within 48 hours of submission or release
              <textarea
                maxLength={2000}
                value={text}
                onChange={(e) => type(e.target.value)}
              />
            </label>
            <button
              disabled={text.trim().length < 5}
              onClick={() =>
                void rpc<Live>("appeal", { id: a.id, appeal: text })
                  .then(update)
                  .catch((e) => tell(explain(e)))
              }
            >
              Send appeal
            </button>
            <p>{msg}</p>
          </>
        )}
      </details>
    </>
  );
}
function Interview({
  a,
  stream,
  now,
  next,
}: {
  a: Live;
  stream: MediaStream;
  now: number;
  next: () => Promise<void>;
}) {
  const q = a.questions[0],
    slot = "video-" + a.sequence.indexOf(q.id),
    [state, set] = useState(a.files.includes(slot) ? "saved" : "prep"),
    [clip, hold] = useState<Blob>();
  const timer = useRef<MediaRecorder>(),
    action = useRef(false);
  const elapsed = (now - Date.parse(a.switched)) / 1000;
  async function upload(b: Blob) {
    set("upload");
    try {
      await media("upload", a.attempt, slot, b);
      hold(undefined);
      set("saved");
    } catch {
      hold(b);
      set("retry");
    }
  }
  useEffect(() => {
    if (state !== "prep" || elapsed < 3 || action.current) return;
    action.current = true;
    if (elapsed >= 33) {
      set("missed");
      return;
    }
    try {
      const r = recordStream(stream);
      timer.current = r;
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      r.onstop = () => {
        if (chunks.length) void upload(new Blob(chunks, { type: r.mimeType }));
        else set("missed");
      };
      r.start();
      set("record");
      setTimeout(
        () => {
          if (r.state === "recording") r.stop();
        },
        Math.max(0, (33 - elapsed) * 1000),
      );
    } catch {
      set("missed");
    }
  }, [state, elapsed]);
  useEffect(
    () => () => {
      const r = timer.current;
      if (r) {
        r.onstop = null;
        if (r.state === "recording") r.stop();
      }
    },
    [],
  );
  useEffect(() => {
    if (state === "saved") {
      const t = setTimeout(() => void next(), 800);
      return () => clearTimeout(t);
    }
  }, [state]);
  return (
    <section className="ax-card">
      <small>
        Question {a.sequence.indexOf(q.id) + 1} of {a.count} ·{" "}
        {state === "record"
          ? "● Recording"
          : state === "prep"
            ? "Get ready"
            : "Video answer"}
      </small>
      <h2>{q.text}</h2>
      <Video stream={stream} />
      {["prep", "record"].includes(state) && (
        <strong className="ax-clock">
          {Math.max(0, Math.ceil((state === "prep" ? 3 : 33) - elapsed))}s
        </strong>
      )}
      {state === "record" && (
        <button
          onClick={() => {
            if (timer.current?.state === "recording") timer.current.stop();
          }}
        >
          Finish answer early
        </button>
      )}
      {state === "upload" && <p>Saving clip… Keep this page open.</p>}
      {state === "saved" && (
        <button onClick={() => void next()}>Saved · Continue →</button>
      )}
      {state === "retry" && clip && (
        <button onClick={() => void upload(clip)}>
          Upload interrupted · Retry saved clip
        </button>
      )}
      {state === "missed" && (
        <p role="alert">
          Recording unavailable. No retakes are allowed. Contact
          hello@javlin.space for technical review.
        </p>
      )}
    </section>
  );
}
function shuffled(n: number, seed: string) {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = seed.charCodeAt(i % seed.length) % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function Attempt({
  initial,
  stream,
  face,
  done,
}: {
  initial: Live;
  stream: MediaStream;
  face: string;
  done: (v: Live, pending?: Promise<boolean>) => void;
}) {
  const [a, set] = useState(initial),
    current = useRef(initial),
    answer = useRef(initial.answers[initial.current] || ""),
    flags = useRef(initial.flags);
  const [value, type] = useState(answer.current),
    [marked, flag] = useState(flags.current);
  const [tick, time] = useState(0),
    sync = useRef({ value: Date.parse(initial.now), at: performance.now() });
  const [msg, tell] = useState(""),
    [status, save] = useState("Saved"),
    [warn, warning] = useState(false),
    [grid, expand] = useState(false);
  const [busy, wait] = useState(false),
    [confirm, ask] = useState(false),
    [hardware, check] = useState(true);
  const guard = useRef(false),
    dirty = useRef(false),
    ended = useRef(false),
    queue = useRef(Promise.resolve()),
    monitor = useRef<ReturnType<typeof listen>>();
  const pending = useRef<string[]>([]);
  const now = sync.current.value + performance.now() - sync.current.at;
  const remain = Math.max(0, Math.ceil((Date.parse(a.deadline!) - now) / 1000));
  const q = a.questions.find((x) => x.id === a.current)!,
    i = a.sequence.indexOf(a.current);
  const seconds = q.seconds
    ? Math.max(
        0,
        Math.ceil(
          q.seconds -
            (a.spent[q.id] || 0) -
            (now - Date.parse(a.switched)) / 1000,
        ),
      )
    : 0;
  const locked = !hardware || busy || !remain || (!!q.seconds && !seconds);
  const storage = "javlin.pending." + a.attempt;
  const isVideo = a.kind === "interview";
  useEffect(() => {
    if (!isVideo) document.getElementById("assessment-question")?.focus();
  }, [q.id, isVideo]);
  function requestChange(op: string, extra: Record<string, string> = {}) {
    if (ended.current) return Promise.resolve();
    const switchQ = op === "move" || op === "submit";
    if (switchQ) {
      if (guard.current) return Promise.resolve();
      guard.current = true;
      wait(true);
    }
    queue.current = queue.current
      .then(async () => {
        if (ended.current) return;
        const prev = current.current,
          v = answer.current,
          f = flags.current;
        if (op === "save" && !dirty.current) return;
        if (op === "event" && !pending.current.length) return;
        try {
          const update = await rpc<Live>(op, {
            ...request(a.id),
            rev: prev.rev,
            current: prev.current,
            answer: v,
            flags: f,
            ...extra,
            ...(op === "event" ? { event: pending.current[0] } : {}),
          });
          sync.current = {
            value: Date.parse(update.now),
            at: performance.now(),
          };
          if (update.submitted) {
            ended.current = true;
            if (document.fullscreenElement)
              void document.exitFullscreen().catch(() => {});
            sessionStorage.removeItem(storage);
            done(update, monitor.current?.settle());
            return;
          }
          if (op === "event" && extra.event === "away" && update.strikes === 1)
            warning(true);
          if (update.message) tell(update.message);
          if (op === "event") pending.current.shift();
          const answers = { ...prev.answers, [prev.current]: v };
          if (op === "save") answers[prev.current] = update.saved || "";
          const n = { ...prev, ...update, answers: update.answers ?? answers };
          if (
            op === "move" ||
            (op === "save" && answer.current === v && flags.current === f)
          ) {
            answer.current = n.answers[n.current] || "";
            type(answer.current);
            dirty.current = false;
            sessionStorage.removeItem(storage);
            save("Saved");
          }
          current.current = n;
          set(n);
          if (switchQ) {
            expand(false);
            ask(false);
            scrollTestToTop();
          }
        } catch (e) {
          if (op === "submit") {
            ask(false);
            expand(false);
            scrollTestToTop();
          }
          if (op === "save" || op === "move") save("Unsaved · retrying");
          tell(
            navigator.onLine
              ? explain(e)
              : "Offline · Timer continues. Keep this page open.",
          );
        }
      })
      .finally(() => {
        if (switchQ) {
          guard.current = false;
          wait(false);
        }
      });
    return queue.current;
  }
  function change(v: string, f = flags.current) {
    answer.current = v;
    type(v);
    flags.current = f;
    flag(f);
    dirty.current = true;
    save("Saving…");
    sessionStorage.setItem(
      storage,
      JSON.stringify({
        id: current.current.current,
        v,
        f,
        rev: current.current.rev,
      }),
    );
  }
  useEffect(() => {
    const str = sessionStorage.getItem(storage);
    if (str) {
      try {
        const j = JSON.parse(str);
        if (j.id === a.current && j.rev === a.rev) change(j.v, j.f);
      } catch {
        /* discard invalid local draft */
      }
    }
    const capture = listen(
      a,
      stream,
      (event) => {
        pending.current.push(event);
        void requestChange("event", { event });
      },
      tell,
    );
    monitor.current = capture;
    const interval = setInterval(() => {
      time((n) => n + 1);
      check(
        stream
          .getTracks()
          .every((t) => t.readyState === "live" && t.enabled && !t.muted),
      );
    }, 250);
    const retry = () => {
      if (navigator.onLine) {
        if (dirty.current) void requestChange("save");
        if (pending.current.length)
          void requestChange("event", { event: pending.current[0] });
      }
    };
    const timer = setInterval(retry, 6000);
    const offline = () =>
      tell(
        "Offline · Time continues. Changes must reach JAVLIN before expiry.",
      );
    const online = () => {
      tell("Reconnected · Checking your latest changes");
      retry();
    };
    const unload = (e: BeforeUnloadEvent) => {
      if (capture.uploading() || (!ended.current && (dirty.current || isVideo))) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", unload);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => {
      clearInterval(interval);
      clearInterval(timer);
      capture.dispose();
      window.removeEventListener("beforeunload", unload);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
    };
  }, []);
  useEffect(() => {
    if (!dirty.current) return;
    const id = setTimeout(
      () => void requestChange("save"),
      isChoice(q) ? 0 : 350,
    );
    return () => clearTimeout(id);
  }, [value, marked, q.id]);
  useEffect(() => {
    if (!["missing", "multiple", "movement", "gaze", "error"].includes(face))
      return;
    const t = setTimeout(
      () => {
        if (!document.hidden) {
          monitor.current?.report(face === "error" ? "monitor" : face);
          tell("Camera check · Keep one face visible in good light.");
        }
      },
      face === "multiple" ? 5000 : 10000,
    );
    return () => clearTimeout(t);
  }, [face]);
  useEffect(() => {
    if (!remain) {
      if (tick % 12 === 0) void requestChange("read");
      if (stream.active) stream.getTracks().forEach((t) => t.stop());
    }
  }, [remain, tick]);
  const go = (index: number) =>
    requestChange("move", { target: a.sequence[index] });
  const count = a.sequence.filter((k) =>
    (k === q.id ? value : a.answers[k])?.trim(),
  ).length;
  return (
    <>
      <div className="ax-timer">
        <span>{a.title}</span>
        <b role="timer" aria-label="Time left in this assessment" className={remain < 60 ? "ax-warn" : ""}>
          <Icon name="clock" />
          {clock(remain)}
        </b>
      </div>
      <span role="status" className="sr-only">{remain === 0 ? "Time expired. Confirming submission." :
        remain <= 10 ? "Ten seconds or less left in this assessment." :
        remain <= 60 ? "One minute or less left in this assessment." : ""}</span>
      <progress aria-label="Questions answered" max={a.count} value={isVideo ? i : count} />
      {!isVideo && <div className="ax-completion">
        <b>{count} of {a.count} answered</b>
        <span>{a.count-count} left · {marked.length} flagged</span>
        <button className="ax-link" disabled={busy || !remain} onClick={()=>ask(true)}>Finish →</button>
      </div>}
      <div className="ax-row">
        <small>
          {hardware ? monitor.current?.recording() ? "● Sampling audio" : monitor.current?.uploading() ? "● Saving media" : "● Camera & mic on" : "Device interrupted"} · {a.strikes}
          /2 strikes
        </small>
        <small role="status">{!isVideo && status}</small>
      </div>
      {!hardware && (
        <p role="alert" className="ax-note">
          Restore your camera and microphone. Time continues.{" "}
          {isVideo
            ? "Contact support if recording fails."
            : "Reload to reconnect equipment."}
        </p>
      )}
      {!!msg && (
        <p role="status" className="ax-note">
          {msg}
        </p>
      )}
      {warn && (
        <div className="ax-note" role="alert">
          <b>Warning 1 of 2</b>
          <p>Leaving again will submit your assessment. Time continues.</p>
          <button onClick={() => warning(false)}>I understand</button>
        </div>
      )}
      {!remain ? (
        <section className="ax-card">
          Time expired. Confirming your submission… Reconnect to see your
          receipt.
        </section>
      ) : isVideo ? (
        <Interview
          key={q.id}
          a={a}
          stream={stream}
          now={now}
          next={() => (i + 1 < a.count ? go(i + 1) : requestChange("submit"))}
        />
      ) : (
        <div className="ax-layout">
          <section className="ax-card ax-paper" aria-labelledby="assessment-question">
            <div className="ax-row ax-question-meta">
              <small>
                Question {i + 1} / {a.count} · +{q.points}{" "}
                {q.penalty ? "−" + q.penalty : ""}
              </small>
              {!!q.seconds && <b>{seconds ? clock(seconds) : "Read-only"}</b>}
            </div>
            <h2 id="assessment-question" tabIndex={-1}><span className="sr-only">Question {i + 1} of {a.count}. </span>{q.text}</h2>
            <span role="status" className="sr-only">{!!q.seconds && !seconds ? "Time for this question has ended. Your answer is read-only." : ""}</span>
            {q.image && <img src={q.image} alt="Question illustration" />}
            <small>{labels[q.type]}</small>
            {isChoice(q) ? (
              (a.settings.mix
                ? shuffled(q.options.length, a.attempt! + q.id)
                : q.options.map((_, j) => j)
              ).map((j, k) => (
                <button
                  className="ax-choice"
                  key={j}
                  disabled={locked}
                  aria-pressed={value.split(",").includes(String(j))}
                  onClick={() => change(choose(q, value, String(j)))}
                >
                  <b>{String.fromCharCode(65 + k)}</b>
                  {q.options[j]}
                </button>
              ))
            ) : (
              <textarea
                aria-labelledby="assessment-question"
                readOnly={locked}
                placeholder="Type your answer"
                value={value}
                maxLength={8000}
                autoComplete="off"
                spellCheck={false}
                onBeforeInput={(e) => {
                  if (
                    (e.nativeEvent as InputEvent).inputType?.startsWith(
                      "insertFromPaste",
                    )
                  )
                    e.preventDefault();
                }}
                onChange={(e) => change(e.target.value)}
              />
            )}
            <div className="ax-row">
              <button
                className="ax-link"
                disabled={locked || !value}
                onClick={() => change("")}
              >
                Clear
              </button>
              <button
                aria-pressed={marked.includes(q.id)}
                disabled={busy}
                onClick={() =>
                  change(
                    value,
                    marked.includes(q.id)
                      ? marked.filter((x) => x !== q.id)
                      : [...marked, q.id],
                  )
                }
              >
                <Icon name="flag" />
                {marked.includes(q.id) ? "Flagged" : "Flag"}
              </button>
            </div>
            <div className="ax-controls">
              <button disabled={!i || busy} onClick={() => void go(i - 1)}>
                ← Prev
              </button>
              <button aria-expanded={grid} onClick={() => expand(!grid)}>Jump to</button>
              <button
                className="ax-primary"
                disabled={busy}
                onClick={() => (i + 1 < a.count ? void go(i + 1) : ask(true))}
              >
                {i + 1 < a.count ? "Next →" : "Submit"}
              </button>
            </div>
          </section>
          <aside className={"ax-card ax-nav " + (grid ? "open" : "")} aria-label="Jump to question">
            <button className="ax-close-grid" onClick={()=>expand(false)}>Close questions ×</button>
            <div className="ax-row">
              <b>{count} answered</b>
              <small>{marked.length} flagged</small>
            </div>
            <div className="ax-nums">
              {a.sequence.map((id, j) => (
                <button
                  key={id}
                  aria-label={`Question ${j+1}, ${(q.id===id ? value : a.answers[id])?.trim() ? "answered" : "unanswered"}${marked.includes(id) ? ", flagged" : ""}`}
                  aria-pressed={q.id === id}
                  className={
                    ((q.id===id ? value : a.answers[id])?.trim() ? "filled " : "") +
                    (marked.includes(id) ? "marked" : "")
                  }
                  disabled={busy}
                  onClick={() => q.id === id ? expand(false) : void go(j)}
                >
                  {j + 1}
                </button>
              ))}
            </div>
            <button onClick={() => ask(true)}>Finish & submit</button>
          </aside>
        </div>
      )}
      {confirm && remain > 0 && (
        <DialogLayer label="Submit your answers?" dismiss={() => { if (!busy) ask(false); }}>
        <section className="ax-card ax-confirm">
          <small>Time remaining · {clock(remain)}</small>
          <h2>Submit your answers?</h2>
          <p>
            {count} of {a.count} answered · {marked.length} flagged. This ends
            your attempt.
          </p>
          <div className="ax-actions">
            <button disabled={busy} onClick={() => { ask(false); expand(true); }}>Review answers</button>
            <button
              className="ax-primary"
              disabled={busy}
              onClick={() => void requestChange("submit")}
            >
              {busy ? "Submitting…" : "Submit now"}
            </button>
          </div>
        </section>
        </DialogLayer>
      )}
    </>
  );
}

export default function Student({ id,onLock,onSubmitted }: { id:string; onLock?:(locked:boolean)=>void; onSubmitted?:()=>void }) {
  const [a, set] = useState<Live>(),
    [msg, tell] = useState(""),
    [checks, tick] = useState([false, false, false]),
    [busy, wait] = useState(false),
    [active, start] = useState(false);
  const { stream, enable, face, stop } = useCamera();
  const [sample, preview] = useState("");
  const [uploads, notify] = useState("");
  useEffect(() => {
    if (!uploads.startsWith("Finishing")) return;
    function warn(e: BeforeUnloadEvent) { e.preventDefault(); e.returnValue = true; }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [uploads]);
  useEffect(()=>{onLock?.(busy || (active && !!stream && !a?.submitted) || uploads.startsWith("Finishing"));},[busy,active,stream,a?.submitted,uploads,onLock]);
  useEffect(()=>{if(a?.submitted)onSubmitted?.();},[a?.submitted,onSubmitted]);
  const [delta, advance] = useState(0);
  useEffect(() => {
    if (!a || active || a.submitted) return;
    const t = setInterval(() => advance((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [a, active]);
  useEffect(
    () => () => {
      if (sample) URL.revokeObjectURL(sample);
    },
    [sample],
  );
  const [readAttempt, retry] = useState(0);
  useEffect(() => {
    let current = true;
    tell("");
    void rpc<Live>("read", request(id))
      .then(value => { if (current) set(value); })
      .catch((e) => { if (current) tell(explain(e)); });
    return () => { current = false; };
  }, [id, readAttempt]);
  if (!a)
    return (
      <section className="ax-card"><p role="status">{msg || "Checking your entry…"}</p>
        {msg && <button onClick={() => retry(n => n + 1)}>Check entry again</button>}
      </section>
    );
  if (a.submitted) return <Result a={a} update={set} uploads={uploads}/>;
  if (active && stream)
    return (
      <Attempt
        initial={a}
        stream={stream}
        face={face}
        done={(v, pending) => {
          stop();
          if (v.reason === "student") cue("complete");
          scrollTestToTop();
          if (pending && needsStorage(a)) {
            notify("Finishing private uploads. Keep this tab open.");
            void pending.then(ok=>notify(ok ? "" : "Your answers are saved. Some media could not be confirmed. Request a review if needed."));
          }
          set(v);
        }}
      />
    );
  const video = a.kind === "interview";
  const before =
    !a.started && Date.parse(a.opens) > Date.parse(a.now) + delta * 1000;
  async function run(job: () => Promise<void>) {
    wait(true);
    tell("");
    try {
      await job();
    } catch (e) {
      tell(explain(e));
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <section className="ax-banner">
        <small>
          {a.kind} · {a.count} questions
        </small>
        <h1>{a.title}</h1>
        <p>
          {video
            ? "3 seconds to prepare · 30 seconds per clip · No retakes"
            : a.duration / 60 + " minutes · Timed questions lock on expiry"}
        </p>
        <p>
          {a.started
            ? "In progress · Ends " + stamp(a.deadline!)
            : "Start between " + stamp(a.opens) + " and " + stamp(a.closes)}
        </p>
      </section>
      {before ? (
        <p className="ax-note">
          The equipment check opens at {stamp(a.opens)}.
        </p>
      ) : a.otherDevice ? (
        <p className="ax-note">
          Resume on the browser that started this assessment.
        </p>
      ) : (
        <>
          <ol className="ax-steps">
            {["Consent","Device check","Start"].map((label,i)=>{
              const phase=!checks.every(Boolean) ? 0 : stream && ["ok","movement","gaze"].includes(face) ? 2 : 1;
              return <li key={label} aria-current={phase===i ? "step" : undefined} data-done={phase>i}><b>{phase>i?"✓":i+1}</b>{label}</li>;
            })}
          </ol>
          <div className="ax-preflight">
          <section className="ax-card ax-consent">
            <h2>Before you begin</h2>
            <p>{a.settings.instructions}</p>
            <p>
              Time continues offline. Only responses received before expiry
              count. Stay on this page, use one full window and type your own
              answers. Copying and pasting are restricted. One confirmed
              departure gives a warning. The second submits your attempt.
            </p>
            <h2>Privacy & device checks</h2>
            <p>
              Your camera and microphone are required. JAVLIN checks face
              presence, movement and sound levels on your device. Facial
              landmarks are discarded. Page changes and possible interruptions
              may be logged for admin review. Movement alone does not decide
              your result.
            </p>
            <p>
              {needsStorage(a)
                ? `Only authorised JAVLIN admins can review media in private Google Drive. Capture begins when you start. This assessment saves up to ${a.settings.photos} webcam photos, up to ${a.settings.extra} additional incident photos, up to ${a.settings.audio} seconds of sample audio${video ? " and your recorded interview answers" : ""}. Evidence expires after 15 days.`
                : "Local checks only. No photographs, audio or video are saved."}{" "}
              Answers, scores and consent are retained separately. You can
              appeal within 48 hours.
            </p>
            <p>
              For accessibility arrangements, camera issues or deletion
              requests, contact{" "}
              <a href="mailto:hello@javlin.space">hello@javlin.space</a>.
            </p>
            {[
              "I am at least 18 years old.",
              "I understand the timing and examination rules.",
              "I consent to the camera, microphone and monitoring described above.",
            ].map((v, i) => (
              <label key={v}>
                <input
                  type="checkbox"
                  checked={checks[i]}
                  onChange={() => {
                    if (stream) stop();
                    tick(checks.map((x, j) => (i === j ? !x : x)));
                  }}
                />
                {v}
              </label>
            ))}
          </section>
          <section className="ax-card ax-equipment">
            <h2>Device check</h2>
            {!stream && <div className="ax-device">
              <Icon name="mic"/><b>{checks.every(Boolean) ? "Ready to check" : checks.filter(Boolean).length+" of 3 confirmations"}</b>
              <p>{a.started ? "Your timer is running." : "Your timer starts when you press Start assessment."}</p>
            </div>}
            {stream && (
              <>
                <Video stream={stream} />
                <p role="status">
                  {face === "ok"
                    ? "✓ One face visible"
                    : face === "error"
                      ? "Face check unavailable. Try a supported browser."
                      : face === "loading" || face === "ready"
                        ? "Loading local checks…"
                        : "Keep one face in view, looking towards the camera."}{" "}
                  · Microphone connected
                </p>
                {video && (
                  <>
                    <button
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          const r = recordStream(stream);
                          r.ondataavailable = (e) =>
                            preview(URL.createObjectURL(e.data));
                          r.start();
                          await new Promise((resolve) =>
                            setTimeout(resolve, 3000),
                          );
                          r.stop();
                        })
                      }
                    >
                      Practice 3 seconds · local only
                    </button>
                    {sample && <video src={sample} playsInline controls />}
                  </>
                )}
              </>
            )}
            {msg && (
              <p role="alert" className="ax-note">
                {msg}
              </p>
            )}
            {!stream ? (
              <button
                className="ax-primary"
                disabled={busy || !checks.every(Boolean)}
                onClick={() =>
                  void run(async () => {
                    if (needsStorage(a)) {
                      try {
                        await media("status");
                      } catch {
                        const timing = a.started ? "Your timer is still running." : "Your timer hasn’t started.";
                        throw Error("We couldn’t verify recording storage. " + timing +
                          " Check your connection and retry the device check. If it fails again, contact the organiser.");
                      }
                    }
                    if (
                      (video && !videoFormat()) ||
                      (a.settings.audio > 0 && !videoFormat(true))
                    )
                      throw Error(
                        "Try a browser with camera recording support.",
                      );
                    if (!navigator.mediaDevices?.getUserMedia)
                      throw Error("Open this assessment in a browser that supports camera and microphone access.");
                    try {
                      await enable();
                    } catch (error) {
                      if (error instanceof DOMException) {
                        if (error.name === "NotAllowedError")
                          throw Error("Allow camera and microphone access in your site settings, then run the check again.");
                        if (error.name === "NotFoundError")
                          throw Error("Connect a camera and microphone, then run the check again.");
                        if (error.name === "NotReadableError")
                          throw Error("Close other apps using your camera or microphone, then run the check again.");
                      }
                      throw Error("Couldn’t start the camera and microphone. Check your devices and browser permissions, then try again.");
                    }
                  })
                }
              >
                {busy ? "Checking…" : "Check camera & microphone"}
              </button>
            ) : (
              <div className="ax-actions">
                <button onClick={stop}>Stop check</button>
                <button
                  disabled={
                    busy ||
                    !checks.every(Boolean) ||
                    !["ok", "movement", "gaze"].includes(face)
                  }
                  className="ax-primary"
                  onClick={() =>
                    void run(async () => {
                      if (
                        stream
                          .getTracks()
                          .some((t) => t.readyState !== "live" || t.muted)
                      )
                        throw Error("Reconnect your devices.");
                      if (
                        document.fullscreenEnabled &&
                        !document.fullscreenElement
                      )
                        void document.documentElement
                          .requestFullscreen()
                          .catch(() => {});
                      const v = await rpc<Live>("start", {
                        ...request(id),
                        consent: "adult-monitoring-v1",
                      });
                      set(v);
                      start(!v.submitted);
                      if (v.submitted) stop();
                      scrollTestToTop();
                    })
                  }
                >
                  {a.started ? "Resume" : "Start assessment"} →
                </button>
              </div>
            )}
          </section>
          </div>
        </>
      )}
    </>
  );
}
