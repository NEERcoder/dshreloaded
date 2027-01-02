import {saveDraft,forgetDraft} from "../../lib/tabDraft";
import {useLocation} from "../../lib/router";
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import CollegeSearch from "../CollegeSearch";
import CollegeLogo from "../CollegeLogo";
import Icon from "../Icon";
import {
  countHeadlineWords, MAX_HEADLINE_CHARS, normalizeInstagramHandle, normalizePhoneNumber,
  validateHeadline, type CollegeRecord, type ProfileRecord,
} from "../../lib/dataAccess";
import { GENDER_OPTIONS, yearLabel, type DashboardFormState } from "../../lib/dashboardForm";
import { suggestCourses } from "../../lib/courseSearch";
import "./onboarding.css";

type Props = {
  owner:string;
  profile: ProfileRecord | null;
  form: DashboardFormState;
  setForm: (next: DashboardFormState) => void;
  colleges: CollegeRecord[];
  photo: string | null;
  photoError: string | null;
  choosePhoto: () => void;
  discardPhoto?: () => void;
  saving: boolean;
  saveError: string | null;
  onSubmit: (initialPublic:boolean) => void;
  onCancel: () => void;
};

const steps = [
  ["Name", "What’s your name?", "Use the full name you want teammates to see."],
  ["College", "Where do you study?", "Search by name or initials, then choose your college."],
  ["Course", "What are you studying?", "Choose a match or add your own course."],
  ["Year", "Which year are you in?", "Select your current year of study."],
  ["Gender", "What’s your gender?", "Your gender stays off your student profile."],
  ["Phone", "What’s your mobile number?", "Enter 10 digits for India. For other countries, include the country code with +."],
  ["Photo", "Add a profile photo", "A photo helps your teammates recognise you. You can skip this step."],
  ["Review", "One last look", "Check your details and add your headline."],
] as const;
const review = steps.length - 1;

function Tick() {
  return <span className="jv-valid"><svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M5 10l3.6 3.6L15.5 6.5" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
  </svg><span className="sr-only">Complete</span></span>;
}

function Entry({valid, children}: {valid: boolean; children: ReactNode}) {
  return <div className="setup-entry" data-valid={valid}>{children}{valid && <Tick />}</div>;
}

function CourseField({value, change, courses, invalid}: {
  value: string; change: (value:string) => void; courses:string[]; invalid:boolean;
}) {
  const [term, setTerm] = useState(value);
  const [manual, setManual] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const matches = useMemo(() => suggestCourses(term, courses), [term,courses]);
  const shown = !manual && open && !value;
  function choose(label:string) {
    change(label);
    setTerm(label);
    setActive(-1);
    setOpen(false);
  }
  useEffect(() => {
    if (shown && active >= 0) document.getElementById("course-" + active)?.scrollIntoView({block:"nearest"});
  }, [shown,active]);

  return <div onBlur={event => {if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);}}>
    <label htmlFor="setup-course">{manual ? "Other course" : "Course or specialisation"}</label>
    <Entry valid={Boolean(value.trim())}>
      {!manual && <Icon name="search" className="h-5 w-5" />}
      <input id="setup-course" ref={input} value={term} autoComplete="off" maxLength={180}
        aria-invalid={invalid} aria-describedby={invalid ? "setup-error" : undefined}
        placeholder={manual ? "Type your course name" : "Try B.Com, MBBS or BTech CSE"}
        {...(!manual ? {role:"combobox","aria-autocomplete":"list" as const, "aria-expanded":shown,
          "aria-controls":shown ? "course-options" : undefined, "aria-activedescendant":shown && active >= 0 ? "course-"+active : undefined} : {})}
        onFocus={e => {setOpen(true); if(value && !manual) e.target.select();}}
        onChange={e => {setTerm(e.target.value); change(manual ? e.target.value : ""); setOpen(true); setActive(-1);}}
        onKeyDown={e => {
          if (manual || e.nativeEvent.isComposing) return;
          if (e.key === "Escape") {setOpen(false); setActive(-1);}
          if (e.key === "Enter" && shown && matches.length) {
            e.preventDefault(); choose(matches[Math.max(active,0)]);
          }
          if ((e.key === "ArrowDown" || e.key === "ArrowUp") && matches.length && !value) {
            e.preventDefault(); setOpen(true);
            setActive(i => e.key === "ArrowDown" ? (i+1)%matches.length : (i<=0 ? matches.length-1 : i-1));
          }
        }}/>
      {term && <button type="button" className="setup-clear" aria-label="Clear course" onClick={() => {
        choose(""); input.current?.focus(); setOpen(true);
      }}><Icon name="close" className="h-4 w-4" /></button>}
    </Entry>
    {shown && <>
      <ul id="course-options" role="listbox" aria-label="Matching courses">
        {matches.map((label,i) => <li key={label} role="option" id={"course-"+i} aria-selected={i===active}
          onMouseDown={e => e.preventDefault()} onClick={() => choose(label)}>{label}</li>)}
      </ul>
      <p className={matches.length ? "sr-only" : "setup-note"} role="status">
        {matches.length ? matches.length+" matches" : "No matches. Choose Other course to use this name."}
      </p>
    </>}
    <button type="button" className="setup-link" onClick={() => {
      setManual(!manual); change(manual ? "" : term); setOpen(manual); setActive(-1);
      input.current?.focus();
    }}>{manual ? "Search the course list" : "+ Other course"}</button>
  </div>;
}

export default function ProfileEditor({owner,profile,form,setForm,colleges,photo,
  choosePhoto,discardPhoto,photoError,saving,saveError,onSubmit,onCancel}:Props) {
  const [initialPublic,setInitialPublic] = useState(profile?.isPublic ?? true);
  const {navigate}=useLocation();
  const [draftError,setDraftError]=useState(false);
  const [step,setStep] = useState(()=>{
    if (profile) return review;
    if (form.fullName.trim().length<2) return 0;
    if (!colleges.some(c=>c.id===form.collegeId)) return 1;
    if (!form.course.trim()) return 2;
    return ["1","2","3","4"].includes(form.yearOfStudy) ? 4 : 3;
  });
  function exitSetup(remember:boolean) {
    if (saving) return;
    if (remember && !saveDraft(owner,"profile",form)) {
      setDraftError(true);
      return;
    }
    if (!remember) forgetDraft(owner,"profile");
    navigate("/");
  }
  const [revising,setRevising] = useState(false);
  const original = useRef(form);
  const [error,setError] = useState("");
  const [showServerError,setShowServerError] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const college = colleges.find(c => c.id === form.collegeId);
  const year = Number(form.yearOfStudy);
  const headlineIssue = validateHeadline(form.headline);
  const instagramIssue = form.instagramHandle.trim() && !normalizeInstagramHandle(form.instagramHandle);
  const issues = [
    form.fullName.trim().length >= 2 ? "" : "Enter at least two characters for your name.",
    college ? "" : "Choose your college from the results.",
    form.course.trim() ? "" : "Choose a course or use Other course to add yours.",
    year >= 1 && year <= 6 ? "" : "Choose your year of study.",
    [...GENDER_OPTIONS,"Non-binary","Prefer not to say"].includes(form.gender) ? "" : "Select a gender.",
    normalizePhoneNumber(form.phone) ? "" : "Enter a valid mobile number. Indian numbers start with 6, 7, 8 or 9.",
    "",
    !form.headline.trim() ? "Write a short headline or use the suggestion." : headlineIssue ||
      (instagramIssue ? "Enter your Instagram username without a link." : ""),
  ];
  const details = [form.fullName, college?.name, form.course, year ? yearLabel(year) : "", form.gender, form.phone, photo ? "Photo added" : "Add photo (optional)"];
  const last = step===review;
  function update(field:keyof DashboardFormState,value:string) {
    setForm({...form,[field]:value}); setError(""); setShowServerError(false);
  }
  function go(next:number, fromReview=false) {
    if (fromReview) original.current = form;
    setRevising(fromReview); setError(""); setShowServerError(false); setStep(next);
  }
  useEffect(() => {
    title.current?.focus({preventScroll:true});
    title.current?.closest("form")?.scrollIntoView({block:"start"});
  },[step]);
  useEffect(() => {
    if(saving || (!error && !(showServerError && saveError))) return;
    const field = title.current?.closest("form")?.querySelector<HTMLElement>(
      'input[aria-invalid="true"],textarea[aria-invalid="true"],.setup-options button'
    );
    const target = field ?? document.getElementById("setup-error");
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:"center",behavior:"instant"});
  },[error,saveError,showServerError,saving]);

  function proceed(event:FormEvent) {
    event.preventDefault();
    if(saving) return;
    const index = last ? issues.findIndex(Boolean) : step;
    if(issues[index]) {
      if(index!==step) go(index,true);
      setError(issues[index]);
      if(index===review) {
        const id = (!form.headline.trim() || headlineIssue) ? "headline" : "instagram";
        document.getElementById("setup-"+id)?.focus();
      }
      return;
    }
    if(last) {setShowServerError(true); onSubmit(initialPublic); return;}
    go(revising ? review : step+1);
  }
  const fault = error || (showServerError && saveError);
  const provided = (i:number) => !issues[i] && (i!==6 || !!photo);
  return <form className="jv-setup" noValidate onSubmit={proceed} aria-labelledby="setup-title" aria-busy={saving}>
    <div className="setup-progress"><div className="setup-kicker"><strong>{profile ? "Edit profile" : "Complete your profile"}</strong>
      <span>{step+1} of {steps.length}</span></div>
    <progress aria-label="Profile steps" max={steps.length} value={step+1} /></div>
    <fieldset disabled={saving} key={step} className="setup-stage">
      <h1 id="setup-title" tabIndex={-1} ref={title}>{last && profile ? "Your details" : steps[step][1]}</h1>
      <p className="setup-intro">{last && profile ? "Select a detail to change it." : steps[step][2]}</p>
      {step===0 && <>
        <label htmlFor="setup-name">Full name</label>
        <Entry valid={provided(0)}><input id="setup-name" autoComplete="name" autoCapitalize="words"
          maxLength={120} required placeholder="Your full name" value={form.fullName}
          aria-invalid={!!error} aria-describedby={error ? "setup-error" : undefined}
          onChange={e=>update("fullName",e.target.value)} /></Entry>
      </>}
      {step===1 && <CollegeSearch id="setup-college" label="College" placeholder="Search colleges"
        colleges={colleges} value={form.collegeId} onChange={id=>update("collegeId",id)} invalid={!!error}/>}
      {step===2 && <CourseField value={form.course} courses={college?.courses ?? []} invalid={!!error} change={value=>update("course",value)} />}
      {(step===3 || step===4) && <div className="setup-options" role="group" aria-labelledby="setup-title" aria-describedby={error?"setup-error":undefined} data-year={step===3}>
        {(step===3 ? ["1","2","3","4"] : GENDER_OPTIONS).map(option=>{
          const field = step===3 ? "yearOfStudy" : "gender";
          const chosen = form[field]===option;
          return <button type="button" key={option} aria-pressed={chosen} onClick={()=>update(field,option)}>
            {step===3 ? yearLabel(Number(option)) : option}{chosen && <Tick />}</button>;
        })}
      </div>}
      {step===5 && <>
        <label htmlFor="setup-phone">Mobile number (required)</label>
        <Entry valid={provided(5)}><input type="tel" required autoComplete="tel" inputMode="tel" id="setup-phone"
          value={form.phone} onChange={e=>update("phone",e.target.value)} maxLength={24} placeholder="98765 43210"
          aria-invalid={!!error} aria-describedby={error ? "phone-hint setup-error" : "phone-hint"}/></Entry>
        <p className="setup-note" id="phone-hint">Private to you and authorised competition admins. You can also share it in an application.</p>
      </>}
      {step===6 && <>
        <div className="setup-photo">
          <div>{photo ? <img alt="Your new profile" src={photo}/> : <Icon name="user" className="h-9 w-9" />}{photo && <Tick/>}</div>
          <div><button type="button" onClick={choosePhoto} className="setup-secondary">{photo ? "Change photo" : "Choose photo"}</button>
          {discardPhoto && <button type="button" className="setup-link" onClick={discardPhoto}>Undo photo</button>}</div>
        </div>
        {photoError && <p className="setup-error" role="alert">{photoError}</p>}
        <p className="setup-note">JPG, PNG or WebP up to 10 MB. Anyone with a direct photo link can view it, even on a private profile.</p>
      </>}
      {last && <>
        <div className="setup-recap">
          {details.map((text,i)=><button key={i} type="button" onClick={()=>go(i,true)}>
            <span>{steps[i][0]}</span><strong>
              {i===1 && college && <CollegeLogo college={college} size={27}/>}
              {i===6 && photo && <img alt="" src={photo} width={27} height={27} />}
              {text || "Add "+steps[i][0].toLowerCase()}</strong>
            {provided(i) ? <Tick/> : null}<Icon name="pen" className="h-4 w-4" />
          </button>)}
        </div>
        <label htmlFor="setup-headline">Profile headline <small>{countHeadlineWords(form.headline)} / 60 words</small></label>
        <Entry valid={!!form.headline.trim() && !headlineIssue}>
          <textarea id="setup-headline" aria-invalid={!!error && (!form.headline.trim() || !!headlineIssue)} aria-describedby={error ? "setup-error" : undefined} rows={2} placeholder="What are you interested in?" required
            maxLength={MAX_HEADLINE_CHARS} value={form.headline} onChange={e=>update("headline",e.target.value)} />
        </Entry>
        {college && !form.headline.trim() && <button type="button" className="setup-link" onClick={()=>
          update("headline",form.course.trim()+" student at "+college.name)}>Use my course and college as my headline</button>}
        <label htmlFor="setup-instagram">Instagram (optional)</label>
        <Entry valid={!!form.instagramHandle.trim() && !instagramIssue}>
          <input id="setup-instagram" aria-invalid={!!error && !!instagramIssue} aria-describedby={error ? "setup-error" : undefined} placeholder="Username" autoCapitalize="none" value={form.instagramHandle}
            onChange={e=>update("instagramHandle",e.target.value)}/>
        </Entry>
        {!profile && <VisibilityChoice isPublic={initialPublic} toggle={()=>setInitialPublic(!initialPublic)} />}
      </>}
      {fault && <p className="setup-error" role="alert" id="setup-error" tabIndex={-1}>{fault}</p>}
      <div className="setup-actions">
        {(step>0 || revising) && <button type="button" className="setup-secondary" onClick={()=>{
          if(profile && last) onCancel();
          else {if(revising && step!==6) setForm(original.current); go(revising ? review : step-1);}
        }}>{profile && last ? "Cancel" : "Back"}</button>}
        <button type="submit" className="setup-primary">{saving ? "Saving…" : last ?
          (profile ? "Save changes" : "Create profile") : revising ? "Review changes" :
          step===6 && !photo ? "Skip for now" : "Continue"}{!saving && !last && <span aria-hidden="true">→</span>}</button>
      </div>
      {!profile && <details className="setup-later">
        <summary>Finish later</summary>
        <p>Keep only your name, college, course and year in this tab for one hour. Return to Dashboard to continue.</p>
        <div>
          <button type="button" onClick={()=>exitSetup(true)}>Save basics and browse</button>
          <button type="button" onClick={()=>exitSetup(false)}>Leave without saving</button>
        </div>
        {draftError && <p role="alert">This browser can’t save a draft. Keep editing or leave without saving.</p>}
      </details>}
    </fieldset>
  </form>;
}

export function ProfileCreated({isPublic,busy,error,toggle,finish}:{
  isPublic:boolean; busy:boolean; error:string|null; toggle:()=>void; finish:()=>void;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(()=>{title.current?.focus(); title.current?.closest("section")?.scrollIntoView({block:"nearest"});},[]);
  return <section className="jv-setup setup-success" aria-labelledby="created-title">
    <Tick/>
    <h1 id="created-title" tabIndex={-1} ref={title}>Congratulations, you have successfully created your profile.</h1>
    <VisibilityChoice isPublic={isPublic} busy={busy} error={error} toggle={toggle} />
    <button type="button" className="setup-primary" onClick={finish} disabled={busy}>Go to dashboard <span aria-hidden="true">→</span></button>
  </section>;
}

export function VisibilityChoice({isPublic,busy=false,error,toggle}:{
  isPublic:boolean; busy?:boolean; error?:string|null; toggle:()=>void;
}) {
  return <div className="student-visibility" aria-busy={busy}>
    <div role="status">
      <strong>{isPublic ? "Public profile" : "Private profile"}</strong>
      <p>{isPublic ? "Anyone can find you in Circle, college pages and search." :
        "Hidden from search. Active competition teammates can still see your profile."}</p>
    </div>
    <button type="button" disabled={busy} onClick={toggle}>{busy ? "Saving…" : isPublic ? "Make private" : "Make public"}</button>
    {error && <p role="alert">{error}</p>}
  </div>;
}
