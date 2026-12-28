import { FormEvent, useEffect, useId, useState } from "react";
import Icon from "../Icon";
import PackIcon, { type IconName } from "../ui/Icon";
import {
  createStudentExperience,
  createStudentRecord,
  createStudentSkill,
  deleteStudentExperience,
  deleteStudentRecord,
  deleteStudentSkill,
  updateStudentRecord,
  type StudentExperience,
  type StudentRecord,
  type StudentSkill,
} from "../../lib/dataAccess";

export type SkillSection = "skills" | "experience" | "achievements";

type Props = {
  skills: StudentSkill[];
  experience: StudentExperience[];
  records: StudentRecord[];
  loading: boolean;
  error: string | null;
  openSection: SkillSection | null;
  onOpenSection: (section: SkillSection | null) => void;
  onChanged: () => void;
};

const inputClass =
  "field-input mt-1 w-full text-[13px]";

function AccordionHead({
  section,
  title,
  icon,
  count,
  open,
  panelId,
  onToggle,
  onAdd,
}: {
  section: SkillSection;
  title: string;
  icon: IconName;
  count: number;
  open: boolean;
  panelId: string;
  onToggle: () => void;
  onAdd: () => void;
}) {
  return (
    <div className={open ? "dash-add-row is-open" : "dash-add-row"}>
      <button type="button" className={`dash-acc__head${open ? " is-open" : ""}`}
        aria-expanded={open} aria-controls={open ? panelId : undefined}
        onClick={onToggle} data-section={section} title={title}>
        <span className="dash-acc__tile" aria-hidden="true"><PackIcon name={icon} size={18} /></span>
        <span className="dash-acc__label">{section === "achievements" ? "Achievements" : title}</span>
        <span className="dash-acc__count">{count}</span>
        <Icon name="chevron-down" className="dash-acc__chevron" aria-hidden="true" />
      </button>
      <button type="button" className="dash-quick-add" onClick={onAdd}
        aria-label={section === "skills" ? "Add skill" : section === "experience" ? "Add experience" : "Add achievement"}>
        <Icon name="plus" className="h-4 w-4" />
      </button>
    </div>
  );
}

function SmallButton({
  children,
  onClick,
  busy,
  danger,
  type = "button",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  busy?: boolean;
  danger?: boolean;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={busy}
      className={`dash-mini-btn${danger ? " is-danger" : ""}`}
    >
      {children}
    </button>
  );
}

export default function SkillsCard({
  skills,
  experience,
  records,
  loading,
  error,
  openSection,
  onOpenSection,
  onChanged,
}: Props) {
  const baseId = useId();
  const achievements = records.filter(
    (record) => record.category === "achievement" || record.category === "certification"
  );

  const [busyId, setBusyId] = useState<string | null>(null);
  const [formError, setFormError] = useState<Record<SkillSection, string | null>>({
    skills: null,
    experience: null,
    achievements: null,
  });
  const [skillName, setSkillName] = useState("");
  const [exp, setExp] = useState({ role: "", organization: "", period: "", location: "" });
  const [editRecordId, setEditRecordId] = useState<string | null>(null);
  const [record, setRecord] = useState({
    category: "achievement",
    title: "",
    organization: "",
    year: String(new Date().getFullYear()),
    proofUrl: "",
  });

  useEffect(() => {
    if (!openSection) return;
    const target = document.querySelector<HTMLElement>(`[data-section="${openSection}"]`);
    target?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "nearest" });
  }, [openSection]);

  function setSectionError(section: SkillSection, message: string | null) {
    setFormError((prev) => ({ ...prev, [section]: message }));
  }

  async function addSkill(event: FormEvent) {
    event.preventDefault();
    setBusyId("skill:new");
    setSectionError("skills", null);
    const result = await createStudentSkill({ name: skillName, isPublic: true });
    setBusyId(null);
    if (result.error) {
      setSectionError("skills", result.error);
      return;
    }
    setSkillName("");
    onChanged();
  }

  async function removeSkill(id: string) {
    setBusyId(`skill:${id}`);
    setSectionError("skills", null);
    const result = await deleteStudentSkill(id);
    setBusyId(null);
    if (result.error) {
      setSectionError("skills", result.error);
      return;
    }
    onChanged();
  }

  async function addExperience(event: FormEvent) {
    event.preventDefault();
    setBusyId("exp:new");
    setSectionError("experience", null);
    const result = await createStudentExperience({
      role: exp.role,
      organization: exp.organization,
      period: exp.period,
      location: exp.location,
      isPublic: true,
    });
    setBusyId(null);
    if (result.error) {
      setSectionError("experience", result.error);
      return;
    }
    setExp({ role: "", organization: "", period: "", location: "" });
    onChanged();
  }

  async function removeExperience(id: string) {
    setBusyId(`exp:${id}`);
    setSectionError("experience", null);
    const result = await deleteStudentExperience(id);
    setBusyId(null);
    if (result.error) {
      setSectionError("experience", result.error);
      return;
    }
    onChanged();
  }

  function startEditRecord(item: StudentRecord) {
    setEditRecordId(item.id);
    setRecord({
      category: item.category === "certification" ? "certification" : "achievement",
      title: item.title,
      organization: item.organization,
      year: String(item.year || new Date().getFullYear()),
      proofUrl: item.proofUrl ?? "",
    });
    setSectionError("achievements", null);
  }

  async function saveRecord(event: FormEvent) {
    event.preventDefault();
    setBusyId("record:new");
    setSectionError("achievements", null);
    const input = {
      category: record.category === "certification" ? ("certification" as const) : ("achievement" as const),
      title: record.title,
      organization: record.organization,
      description: "",
      year: Number(record.year),
      proofUrl: record.proofUrl,
      isPublic: true,
    };
    const result = editRecordId
      ? await updateStudentRecord(editRecordId, input)
      : await createStudentRecord(input);
    setBusyId(null);
    if (result.error) {
      setSectionError("achievements", result.error);
      return;
    }
    setEditRecordId(null);
    setRecord({
      category: "achievement",
      title: "",
      organization: "",
      year: String(new Date().getFullYear()),
      proofUrl: "",
    });
    onChanged();
  }

  async function removeRecord(id: string) {
    setBusyId(`record:${id}`);
    setSectionError("achievements", null);
    const result = await deleteStudentRecord(id);
    setBusyId(null);
    if (result.error) {
      setSectionError("achievements", result.error);
      return;
    }
    if (editRecordId === id) setEditRecordId(null);
    onChanged();
  }

  function quickAdd(section: SkillSection) {
    if (section === "achievements" && editRecordId) {
      setEditRecordId(null);
      setRecord({ category: "achievement", title: "", organization: "", year: String(new Date().getFullYear()), proofUrl: "" });
    }
    setSectionError(section, null);
    onOpenSection(section);
    requestAnimationFrame(() => {
      const field = document.getElementById(baseId + "-" + section)?.querySelector<HTMLInputElement>("form input");
      field?.focus({ preventScroll: true });
      field?.scrollIntoView({ block: "center", behavior: "instant" });
    });
  }

  const toggle = (section: SkillSection) => onOpenSection(openSection === section ? null : section);

  if (error) {
    return (
      <section className="dash-card" aria-labelledby="dash-skills-title">
        <div className="dash-card__head">
          <h2 id="dash-skills-title">Profile details</h2>
        </div>
        <div className="dash-empty dash-empty--error" role="alert">
          <b>We couldn't load these details</b>
          <p>{error}</p>
        </div>
      </section>
    );
  }

  return (
    <section className="dash-card dash-acc" aria-labelledby="dash-skills-title">
      <div className="dash-card__head">
        <h2 id="dash-skills-title">Profile details</h2>
        <span className="dash-card__hint">Select a section to view or edit</span>
      </div>

      {loading ? (
        <div className="dash-acc__skeleton" role="status"><span className="sr-only">Loading skills and experience…</span>
          {[0, 1, 2].map((n) => (
            <div key={n} className="dash-skel" style={{ height: 48, borderRadius: 14 }} />
          ))}
        </div>
      ) : (
        <div className="dash-acc__list">
          <div className="dash-acc__item">
            <AccordionHead
              section="skills"
              title="Skills"
              icon="skills"
              count={skills.length}
              open={openSection === "skills"}
              panelId={`${baseId}-skills`}
              onToggle={() => toggle("skills")}
              onAdd={() => quickAdd("skills")}
            />
            {openSection === "skills" ? (
              <div id={`${baseId}-skills`} className="dash-acc__panel">
                {skills.length === 0 ? (
                  <p className="dash-acc__empty">No skills yet. Add the ones you'd show a teammate.</p>
                ) : (
                  <ul className="dash-acc__rows">
                    {skills.map((skill) => (
                      <li key={skill.id}>
                        <span className="dash-acc__row-main">
                          <b>{skill.name}</b>
                          <em>{skill.source === "verified" ? "Verified" : "Self-added"}</em>
                        </span>
                        <SmallButton danger busy={busyId === `skill:${skill.id}`} onClick={() => void removeSkill(skill.id)}>
                          Remove
                        </SmallButton>
                      </li>
                    ))}
                  </ul>
                )}
                <form className="dash-acc__form" onSubmit={(event) => void addSkill(event)}>
                  <label className="dash-acc__field">
                    <span>Skill</span>
                    <input
                      className={inputClass}
                      value={skillName}
                      maxLength={60}
                      placeholder="e.g. Python"
                      onChange={(event) => setSkillName(event.target.value)}
                      required
                    />
                  </label>
                  <SmallButton type="submit" busy={busyId === "skill:new"}>
                    {busyId === "skill:new" ? "Saving…" : "Add skill"}
                  </SmallButton>
                  {formError.skills ? <p className="dash-acc__error" role="alert">{formError.skills}</p> : null}
                </form>
              </div>
            ) : null}
          </div>

          <div className="dash-acc__item">
            <AccordionHead
              section="experience"
              title="Experience"
              icon="experience"
              count={experience.length}
              open={openSection === "experience"}
              panelId={`${baseId}-experience`}
              onToggle={() => toggle("experience")}
              onAdd={() => quickAdd("experience")}
            />
            {openSection === "experience" ? (
              <div id={`${baseId}-experience`} className="dash-acc__panel">
                {experience.length === 0 ? (
                  <p className="dash-acc__empty">No experience yet. Add a role or an internship.</p>
                ) : (
                  <ul className="dash-acc__rows">
                    {experience.map((item) => (
                      <li key={item.id}>
                        <span className="dash-acc__row-main">
                          <b>{item.role}</b>
                          <em>
                            {[item.organization, item.period, item.location].filter(Boolean).join(" · ") || "No dates added"}
                          </em>
                        </span>
                        <SmallButton danger busy={busyId === `exp:${item.id}`} onClick={() => void removeExperience(item.id)}>
                          Remove
                        </SmallButton>
                      </li>
                    ))}
                  </ul>
                )}
                <form className="dash-acc__form dash-acc__form--grid" onSubmit={(event) => void addExperience(event)}>
                  <label className="dash-acc__field">
                    <span>Role</span>
                    <input
                      className={inputClass}
                      value={exp.role}
                      maxLength={120}
                      placeholder="e.g. Web Developer"
                      onChange={(event) => setExp({ ...exp, role: event.target.value })}
                      required
                    />
                  </label>
                  <label className="dash-acc__field">
                    <span>Organisation</span>
                    <input
                      className={inputClass}
                      value={exp.organization}
                      maxLength={160}
                      placeholder="e.g. JAVLIN"
                      onChange={(event) => setExp({ ...exp, organization: event.target.value })}
                    />
                  </label>
                  <label className="dash-acc__field">
                    <span>Period</span>
                    <input
                      className={inputClass}
                      value={exp.period}
                      maxLength={60}
                      placeholder="e.g. Jun 2025 – Aug 2025"
                      onChange={(event) => setExp({ ...exp, period: event.target.value })}
                    />
                  </label>
                  <label className="dash-acc__field">
                    <span>Location</span>
                    <input
                      className={inputClass}
                      value={exp.location}
                      maxLength={80}
                      placeholder="e.g. Delhi"
                      onChange={(event) => setExp({ ...exp, location: event.target.value })}
                    />
                  </label>
                  <SmallButton type="submit" busy={busyId === "exp:new"}>
                    {busyId === "exp:new" ? "Saving…" : "Add experience"}
                  </SmallButton>
                  {formError.experience ? <p className="dash-acc__error" role="alert">{formError.experience}</p> : null}
                </form>
              </div>
            ) : null}
          </div>

          <div className="dash-acc__item">
            <AccordionHead
              section="achievements"
              title="Achievements & certifications"
              icon="achievements"
              count={achievements.length}
              open={openSection === "achievements"}
              panelId={`${baseId}-achievements`}
              onToggle={() => toggle("achievements")}
              onAdd={() => quickAdd("achievements")}
            />
            {openSection === "achievements" ? (
              <div id={`${baseId}-achievements`} className="dash-acc__panel">
                {achievements.length === 0 ? (
                  <p className="dash-acc__empty">No achievements or certifications yet.</p>
                ) : (
                  <ul className="dash-acc__rows">
                    {achievements.map((item) => (
                      <li key={item.id}>
                        <span className="dash-acc__row-main">
                          <b>{item.title}</b>
                          <em>
                            {[item.category === "certification" ? "Certification" : "Achievement", item.organization, item.year || ""]
                              .filter(Boolean)
                              .join(" · ")}
                          </em>
                        </span>
                        <SmallButton onClick={() => startEditRecord(item)}>Edit</SmallButton>
                        <SmallButton danger busy={busyId === `record:${item.id}`} onClick={() => void removeRecord(item.id)}>
                          Remove
                        </SmallButton>
                      </li>
                    ))}
                  </ul>
                )}
                <form className="dash-acc__form dash-acc__form--grid" onSubmit={(event) => void saveRecord(event)}>
                  <label className="dash-acc__field">
                    <span>Type</span>
                    <select
                      className={inputClass}
                      value={record.category}
                      onChange={(event) => setRecord({ ...record, category: event.target.value })}
                    >
                      <option value="achievement">Achievement</option>
                      <option value="certification">Certification</option>
                    </select>
                  </label>
                  <label className="dash-acc__field">
                    <span>Title</span>
                    <input
                      className={inputClass}
                      value={record.title}
                      maxLength={120}
                      placeholder="e.g. Best Poster Award"
                      onChange={(event) => setRecord({ ...record, title: event.target.value })}
                      required
                    />
                  </label>
                  <label className="dash-acc__field">
                    <span>Issuer</span>
                    <input
                      className={inputClass}
                      value={record.organization}
                      maxLength={120}
                      placeholder="e.g. University of Delhi"
                      onChange={(event) => setRecord({ ...record, organization: event.target.value })}
                    />
                  </label>
                  <label className="dash-acc__field">
                    <span>Year</span>
                    <input
                      className={inputClass}
                      type="number"
                      min={1990}
                      max={2200}
                      value={record.year}
                      onChange={(event) => setRecord({ ...record, year: event.target.value })}
                      required
                    />
                  </label>
                  <label className="dash-acc__field dash-acc__field--wide">
                    <span>Credential link (optional)</span>
                    <input
                      className={inputClass}
                      type="url"
                      value={record.proofUrl}
                      placeholder="https://…"
                      onChange={(event) => setRecord({ ...record, proofUrl: event.target.value })}
                    />
                  </label>
                  <div className="dash-acc__actions">
                    <SmallButton type="submit" busy={busyId === "record:new"}>
                      {busyId === "record:new" ? "Saving…" : editRecordId ? "Save changes" : "Add achievement"}
                    </SmallButton>
                    {editRecordId ? (
                      <SmallButton
                        onClick={() => {
                          setEditRecordId(null);
                          setRecord({
                            category: "achievement",
                            title: "",
                            organization: "",
                            year: String(new Date().getFullYear()),
                            proofUrl: "",
                          });
                        }}
                      >
                        Cancel
                      </SmallButton>
                    ) : null}
                  </div>
                  {formError.achievements ? <p className="dash-acc__error" role="alert">{formError.achievements}</p> : null}
                </form>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}
