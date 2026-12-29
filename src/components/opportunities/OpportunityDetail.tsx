import {expandTrendingDetail} from "../../lib/trendingTransition";
import { progressText, progressOf, rosterHint } from "../../lib/competitionProgress";
import {lazy,Suspense} from "react";
const AssessmentLinks=lazy(()=>import("../../assessments/Links"));
import OrganizationMark from "../OrganizationMark";
import ListingBenefit from "./ListingBenefit";
import { deadlineInstant } from "../../lib/deadline";
import { useDeadlineNow } from "../../hooks/useDeadlineNow";
import { useEffect, useState } from "react";
import Icon from "../Icon";
import { Link } from "../../lib/router";
import {
  getOpportunityById, getMyCompetitionRegistration, type MyCompetitionRegistration,
  isListingOpen,
  type OpportunityRecord,
} from "../../lib/dataAccess";
import { sanitizeExternalUrl, sanitizeMailto, sanitizeWhatsAppUrl } from "../../lib/urlSafety";
import { opportunityCategoryParam } from "../../lib/opportunityRoute";
import { useSavedListings } from "../../hooks/useSavedListings";
import { useAuth } from "../../context/AuthContext";
import { getApplicationForm, statusLabel } from "../../lib/applicationAccess";
import SaveButton from "./SaveButton";
import RoundTracker from "./RoundTracker";
import DeadlinePill from "./DeadlinePill";

import ShareOpportunity from "./ShareOpportunity";
import EntryButton from "./EntryButton";

import { teamSizeLabel } from "../../lib/prize";
import { listingFacts } from "../../lib/opportunityFacts";
import { modeOf } from "../../lib/applications/mode";

export default function OpportunityDetail({ opportunityId, onLoaded }: { opportunityId: string; onLoaded?: (item:OpportunityRecord|null)=>void }) {
  const [opp, setOpp] = useState<OpportunityRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const saves = useSavedListings();
  const {user} = useAuth();
  const [application, setApplication] = useState("");
  const [entry,setEntry]=useState<MyCompetitionRegistration|null>(null);
  const registered=entry ? progressOf(entry) : null;
  const [statusError,failed]=useState(false);
  const code=window.location.hash.startsWith("#join=") ? new URLSearchParams(window.location.hash.slice(1)).get("join") || "" : "";
  useEffect(()=>{
    let current=true,version=0;
    setEntry(null);failed(false);
    if(!user || !opp?.teamFormationEnabled) return;
    const check=async()=>{
      if(document.hidden)return;
      const revision=++version;
      const r=await getMyCompetitionRegistration(opportunityId);
      if(!current || revision!==version)return;
      failed(!!r.error);
      if(!r.error)setEntry(r.data);
    };
    void check();
    const timer=setInterval(check,15000);
    window.addEventListener("entry-change",check);
    document.addEventListener("visibilitychange",check);
    return ()=>{current=false;clearInterval(timer);window.removeEventListener("entry-change",check);document.removeEventListener("visibilitychange",check);};
  },[user?.id,opp?.teamFormationEnabled,opportunityId]);
  const [roundJump, setRoundJump] = useState(0);
  const [imageFailed, setImageFailed] = useState(false);
  const nativeApplication = opp?.category === "internship" && modeOf(opp.applicationMode) === "javlin";
  useEffect(() => {
    let cancelled = false;
    setApplication("");
    if (nativeApplication && user) void getApplicationForm(opportunityId).then(res => {
      const existing = res.data?.existingApplication;
      if (!cancelled && existing) setApplication(statusLabel(existing.status));
    });
    return () => { cancelled = true; };
  }, [nativeApplication, opportunityId, user]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMessage(null);

    getOpportunityById(opportunityId).then((res) => {
      if (cancelled) return;
      setOpp(res.data);
      onLoaded?.(res.data);
      setErrorMessage(res.error);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [opportunityId,onLoaded]);

  // Re-read published stages while the competition is on screen.
  useEffect(() => {
    if (opp?.category !== "competition") return;
    let cancelled = false;
    function refresh() {
      if (document.hidden) return;
      void getOpportunityById(opportunityId).then(res => {
        if (!cancelled && !res.error) setOpp(res.data);
      });
    }
    const timer = window.setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange",refresh);
    };
  }, [opportunityId,opp?.category]);

  useEffect(() => {
    if (!opp || !["#registration","#rounds"].includes(window.location.hash)) return;
    const target = document.getElementById(window.location.hash.slice(1));
    target?.scrollIntoView({block:"start"});
  },[opp?.id]);

  const now = useDeadlineNow(deadlineInstant(opp?.deadlineAt, opp?.deadline));
  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 p-8 text-sm font-semibold text-ink-500">
        <Icon name="loader" className="h-4 w-4 animate-spin" />
        Loading…
      </div>
    );
  }

  if (!opp) {
    return (
      <div className="card border-dashed bg-white p-10 text-center">
        <Icon name="alert-triangle" className="mx-auto h-8 w-8 text-brand-red-ink" />
        <p className="mt-3 text-base font-bold text-ink-900">
          {errorMessage ? "This listing needs attention" : "We couldn't find that opportunity"}
        </p>
        <p className="mt-1 text-sm text-ink-500">
          {errorMessage ?? "It may have closed or been unpublished."}
        </p>
        <Link href="/opportunities/internships" className="btn-primary mt-5 inline-flex min-h-[44px] px-4 text-sm">
          <Icon name="arrow-left" className="h-4 w-4" /> Back to Opportunity Radar
        </Link>
      </div>
    );
  }

  const safeUrl = sanitizeExternalUrl(opp.applicationUrl);
  const fullPoster = sanitizeExternalUrl(opp.imageUrl);
  const organizerEmail = sanitizeMailto(opp.organizerEmail);
  const organizerWhatsapp = sanitizeWhatsAppUrl(opp.organizerWhatsapp);
  const organizerWebsite = sanitizeExternalUrl(opp.organizerWebsite);
  const facts = listingFacts(opp);
  const competition = opp.category === "competition";
  const certificate = opp.category === "certification";
  const courseWebsite = certificate && !safeUrl ? organizerWebsite : undefined;
  const internalEntry = competition && opp.teamFormationEnabled;
  const benefit = facts.find(f => f.key === "prize") ?? facts.find(f => f.key === "stipend");
  const info = facts.filter(f => f !== benefit && !["rewards","rounds","courses","team","field"].includes(f.key));
  const rounds = opp.rounds ?? [];
  const teamSize = competition && teamSizeLabel(opp);
  const hasEligibility = Boolean(opp.eligibility?.trim() || opp.eligibleCourses.length);
  const category = opportunityCategoryParam(opp.category);
  const open = isListingOpen(opp, now);
  const details = opp.description?.trim();
  const title = certificate ? "About the certificate" : competition ? "About the competition" :
    opp.category === "internship" ? "About the internship" : "Overview";
  const poster = !imageFailed && (fullPoster || (opp.imageUrl?.startsWith("/") && !opp.imageUrl.startsWith("//") ? opp.imageUrl : undefined));
  const registrationAction = internalEntry && (open || registered);
  const action = application ? (
    <Link className="opp-action" href="/applications">{application} · My applications <Icon name="arrow"/></Link>
  ) : registrationAction ? (
    <EntryButton item={opp} progress={registered} className="opp-action" label={statusError?"Check entry":"Register"}
      autoOpen={!!code || window.location.hash==="#registration"} start={{code}}/>
  ) : !open ? (
    <button className="opp-action" disabled>{competition ? "Registration closed" : "Applications closed"}</button>
  ) : nativeApplication ? (
    <Link href={"/apply/"+opp.id} className="opp-action">Apply now <Icon name="arrow"/></Link>
  ) : safeUrl || courseWebsite ? (
    <a href={safeUrl || courseWebsite} target="_blank" rel="noreferrer" className="opp-action">
      {competition ? "Open registration" : courseWebsite ? "Course website" : certificate ? "View course" : "Apply now"} <Icon name="external"/>
    </a>
  ) : <button className="opp-action" disabled>Link unavailable</button>;

  return (
    <article className="opp-page">
      <nav className="opp-nav">
        <Link href={category ? "/opportunities/" + category : "/"}>
          <Icon name="arrow-left"/> {category || "Home"}
        </Link>
        <div>
          <ShareOpportunity opportunityId={opp.id} title={opp.title} organization={opp.organization} />
          <SaveButton item={opp} saved={saves.isSaved(opp.id)} onToggleSave={saves.toggle} />
        </div>
      </nav>
      <div ref={expandTrendingDetail} className="opp-overview">
        <header className={"opp-hero" + (poster ? "" : " is-text")}>
          {poster && <a className="opp-art trend__poster" href={poster}
            target="_blank" rel="noreferrer" aria-label={"Open full poster for " + opp.title}>
            <img className="trend__bleed" src={poster} alt="" aria-hidden="true"/>
            <img src={poster} alt={opp.title+" poster"} onError={()=>setImageFailed(true)}/>
            <span><Icon name="external"/></span>
          </a>}
          <div className="opp-summary">
            {!competition && <div className="opp-kind">{opp.category}</div>}
            <h1>{opp.title}</h1>
            <div className="opp-org">
              <OrganizationMark name={opp.organization} logo={opp.organizationLogoUrl} className="h-8 w-8 rounded-lg"/>
              {opp.organization}
            </div>
            {benefit && <ListingBenefit fact={benefit}/>}
            <DeadlinePill opportunity={opp} className="opp-time"/>
          </div>
          <div className="opp-main-action">
            {action}
            {competition && rounds.length>0 && <Link href="#rounds" className="opp-stage-link" onClick={() => setRoundJump(n => n+1)}>
              <Icon name="flag"/>{rounds.some(r=>r.phase==="live") ? "Live round" : "Rounds ("+rounds.length+")"}
            </Link>}
          </div>
        </header>
        {!!(info.length || teamSize || opp.rewards || hasEligibility || competition) && <div className="opp-facts">
          {teamSize && competition && <div><span><Icon name="users"/> Team size</span><strong>{teamSize}</strong></div>}
          {info.map(f => <div key={f.key}><span><Icon name={f.icon}/> {f.label}</span><strong>{f.value}</strong></div>)}
          {(hasEligibility || competition) && <Link className="opp-eligibility" href="#eligibility"
            onClick={()=>document.getElementById("eligibility")?.focus({preventScroll:true})}>
            <Icon name="check-circle"/> Eligibility <Icon name="arrow"/>
          </Link>}
          {opp.rewards && <div><span><Icon name="award"/> Rewards</span><strong>{opp.rewards}</strong></div>}
        </div>}
      </div>
      {user && ((competition && !internalEntry) || nativeApplication) && <Suspense fallback={null}><AssessmentLinks key={opp.id + (registered || "")} id={opp.id}/></Suspense>}
      <div className={"opp-body" + (internalEntry || (competition && rounds.length) ? " has-track" : "")}>
        {competition && (internalEntry || !!rounds.length) && <div className="opp-entry">
          {internalEntry && <section id="registration" className="entry-detail">
            <div><h2>{entry?.teamName || "Registration"}</h2>
              {registered && <strong className="jv-status" data-progress={registered}>{progressText(registered)}</strong>}</div>
            {statusError && <p role="alert">Couldn’t refresh your entry. Open it to try again.</p>}
            {entry?.teamId && <p>{entry.memberCount} joined · {opp.minTeamSize||1} required</p>}
            {registered==="incomplete" && <p>{rosterHint(entry?.memberCount||0,opp.minTeamSize||1,opp.maxTeamSize)}</p>}
            {entry?.action?.round && !entry.action.paper && <p>Your captain plays for the team.</p>}
            {open || entry ? <EntryButton item={opp} label={entry?.teamId?"View team":entry?"View entry":"Review & register"}/> : <p>Registration closed</p>}
          </section>}
          <RoundTracker roundJump={roundJump} rounds={rounds}
            registrationId={entry?.status==="registered"?entry.registrationId:undefined}
            entryMessage={!internalEntry?"Check with the organiser":registered?progressText(registered):"Not registered"}/>
          {internalEntry && safeUrl && open && <a href={safeUrl} target="_blank" rel="noreferrer" className="opp-out">
            Organiser’s registration page <Icon name="external"/>
          </a>}
        </div>}
        <div className="opp-copy">
          {details && <section><h2><Icon name={certificate ? "award" : competition ? "trophy" : "briefcase"}/>{title}</h2>
            <p>{details}</p></section>}
          {(hasEligibility || competition) && <section tabIndex={-1} id="eligibility">
            <h2><Icon name="check-circle"/>Eligibility</h2>
            {!hasEligibility && <p>The organiser hasn’t listed eligibility requirements. Check with them before registering.</p>}
            {opp.eligibility?.trim() && <p>{opp.eligibility}</p>}
            {!!opp.eligibleCourses.length && <ul>{opp.eligibleCourses.map(c => <li key={c}>{c}</li>)}</ul>}
          </section>}
          {(organizerEmail || organizerWhatsapp || (organizerWebsite && !courseWebsite)) && <section>
            <h2><Icon name="handshake"/>Ask the organiser</h2>
            <div className="opp-contact">
              {organizerEmail && <a href={organizerEmail}><Icon name="mail"/> Email</a>}
              {organizerWhatsapp && <a href={organizerWhatsapp} target="_blank" rel="noreferrer"><Icon name="message"/> WhatsApp</a>}
              {organizerWebsite && !courseWebsite && <a href={organizerWebsite} target="_blank" rel="noreferrer"><Icon name="external"/> Website</a>}
            </div>
          </section>}
        </div>
      </div>
    </article>
  );
}
