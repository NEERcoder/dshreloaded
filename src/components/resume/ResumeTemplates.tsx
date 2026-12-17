import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  dateRange,
  pruneResume,
  type ResumeContent,
  type TemplateId,
} from "../../lib/resume/schema";
import "./resume.css";

/**
 * The two JAVLIN resume templates. Both are plain, semantic HTML (headings,
 * paragraphs, lists) styled by resume.css, so the PDF text is selectable and
 * parses cleanly in applicant-tracking systems.
 */

const shortUrl = (url: string) => url.replace(/^https:\/\//, "").replace(/\/$/, "");

/** "- point" / "• point" lines become bullets; other lines stay paragraphs. */
function Description({ text }: { text: string }) {
  if (!text) return null;
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const bullets = lines.filter((l) => /^[-•*]\s+/.test(l));
  if (bullets.length === lines.length) {
    return (
      <ul className="rs-body rs-bullets">
        {lines.map((l, i) => <li key={i}>{l.replace(/^[-•*]\s+/, "")}</li>)}
      </ul>
    );
  }
  return (
    <div className="rs-body">
      {lines.map((l, i) =>
        /^[-•*]\s+/.test(l) ? (
          <ul key={i} className="rs-bullets"><li>{l.replace(/^[-•*]\s+/, "")}</li></ul>
        ) : (
          <p key={i}>{l}</p>
        )
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rs-section">
      <h2 className="rs-section__title">{title}</h2>
      {children}
    </section>
  );
}

export default function ResumeDocument({ content, template }: { content: ResumeContent; template: TemplateId }) {
  const r = pruneResume(content);
  const b = r.basics;
  const contact = [
    b.email && <span key="e">{b.email}</span>,
    b.phone && <span key="p">{b.phone}</span>,
    b.location && <span key="l">{b.location}</span>,
    b.linkedinUrl && <a key="li" href={b.linkedinUrl}>{shortUrl(b.linkedinUrl)}</a>,
    b.portfolioUrl && <a key="po" href={b.portfolioUrl}>{shortUrl(b.portfolioUrl)}</a>,
  ].filter(Boolean);
  const modern = template === "modern";
  const { technical, soft, tools } = r.skills;
  const hasSkills = technical.length + soft.length + tools.length > 0;

  const skillGroups: [string, string[]][] = [
    ["Technical", technical],
    ["Tools & software", tools],
    ["Soft skills", soft],
  ];

  return (
    <div className={`rs-doc ${modern ? "rs-modern" : "rs-minimal"}`}>
      <header className="rs-head">
        <h1 className="rs-name">{b.fullName || "Your Name"}</h1>
        {b.headline && <p className="rs-headline">{b.headline}</p>}
        {contact.length > 0 && <div className="rs-contact">{contact}</div>}
      </header>

      {b.summary && (
        <Section title="Summary">
          <p className="rs-body">{b.summary}</p>
        </Section>
      )}

      {r.education.length > 0 && (
        <Section title="Education">
          {r.education.map((e) => (
            <div className="rs-entry" key={e.id}>
              <div className="rs-row">
                <span className="rs-row__main">{e.institution}</span>
                <span className="rs-row__when">{[e.startYear, e.endYear].filter(Boolean).join(" – ")}</span>
              </div>
              <div className="rs-row">
                <span className="rs-sub">{[e.degree, e.branch].filter(Boolean).join(", ")}</span>
                {e.grade && <span className="rs-row__when">{e.grade}</span>}
              </div>
            </div>
          ))}
        </Section>
      )}

      {r.experience.length > 0 && (
        <Section title="Experience">
          {r.experience.map((x) => (
            <div className="rs-entry" key={x.id}>
              <div className="rs-row">
                <span className="rs-row__main">{x.title}{x.title && x.organisation ? " · " : ""}{x.organisation}</span>
                <span className="rs-row__when">{dateRange(x.startDate, x.endDate, x.current)}</span>
              </div>
              {x.employmentType && <div className="rs-sub">{x.employmentType}</div>}
              <Description text={x.description} />
            </div>
          ))}
        </Section>
      )}

      {r.projects.length > 0 && (
        <Section title="Projects">
          {r.projects.map((p) => (
            <div className="rs-entry" key={p.id}>
              <div className="rs-row">
                <span className="rs-row__main">{p.name}</span>
                {p.link && <a className="rs-row__when rs-link" href={p.link}>{shortUrl(p.link)}</a>}
              </div>
              {p.technologies && <div className="rs-sub">{p.technologies}</div>}
              <Description text={p.description} />
            </div>
          ))}
        </Section>
      )}

      {hasSkills && (
        <Section title="Skills">
          {modern
            ? skillGroups.filter(([, v]) => v.length).map(([label, v]) => (
                <div className="rs-chipgroup" key={label}>
                  <b>{label}</b>
                  <div className="rs-chips">{v.map((s) => <span className="rs-chip" key={s}>{s}</span>)}</div>
                </div>
              ))
            : skillGroups.filter(([, v]) => v.length).map(([label, v]) => (
                <p className="rs-skillrow" key={label}><b>{label}:</b> {v.join(", ")}</p>
              ))}
        </Section>
      )}

      {r.certifications.length > 0 && (
        <Section title="Certifications">
          {r.certifications.map((c) => (
            <div className="rs-entry" key={c.id}>
              <div className="rs-row">
                <span className="rs-row__main">{c.name}</span>
                <span className="rs-row__when">{c.date}</span>
              </div>
              {(c.issuer || c.credentialUrl) && (
                <div className="rs-sub">
                  {c.issuer}{c.issuer && c.credentialUrl ? " · " : ""}
                  {c.credentialUrl && <a className="rs-link" href={c.credentialUrl}>{shortUrl(c.credentialUrl)}</a>}
                </div>
              )}
            </div>
          ))}
        </Section>
      )}

      {r.achievements.length > 0 && (
        <Section title="Achievements">
          <ul className="rs-body rs-bullets">
            {r.achievements.map((a) => <li key={a.id}>{a.text}</li>)}
          </ul>
        </Section>
      )}
    </div>
  );
}

const SHEET_PX = 793.7; // 210mm at 96dpi

/**
 * The on-screen A4 sheet, scaled down to whatever width its container has so a
 * phone never scrolls sideways. The wrapper reports the SCALED height, because a
 * CSS transform does not change layout size.
 */
export function ResumeSheet({ content, template }: { content: ResumeContent; template: TemplateId }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState<number | undefined>(undefined);

  useLayoutEffect(() => {
    const host = hostRef.current;
    const sheet = sheetRef.current;
    if (!host || !sheet) return;
    const measure = () => {
      const next = Math.min(1, host.clientWidth / SHEET_PX);
      setScale(next);
      setHeight(sheet.offsetHeight * next);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(host);
    ro.observe(sheet);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={hostRef} style={{ width: "100%", height, overflow: "hidden" }}>
      <div ref={sheetRef} className="rs-sheet" style={{ transform: `scale(${scale})` }}>
        <ResumeDocument content={content} template={template} />
      </div>
    </div>
  );
}
