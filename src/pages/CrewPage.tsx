import { useCompetitionProgress } from "../hooks/useCompetitionProgress";
import { progressText } from "../lib/competitionProgress";
import EntryButton, {EntrySheet,type EntryStart} from "../components/opportunities/EntryButton";
import {competitionFromCode} from "../lib/entryRoom";
import {teamCodeForLookup} from "../lib/teamCode";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import PageShell from "../components/PageShell";
import Icon from "../components/Icon";
import CompactOpportunityCard from "../components/home/CompactOpportunityCard";
import TeamSeekCard, { openSpotsFor, type TeamSeekItem } from "../components/home/TeamSeekCard";
import EmptyState from "../components/home/EmptyState";
import CardRowSkeleton from "../components/home/CardRowSkeleton";
import { Link, useLocation } from "../lib/router";
import { useAuth } from "../context/AuthContext";
import {
  getOpportunities,
  getDiscoverableCompetitionTeams,
  competitionRegistrationOptions,
  isListingOpen,
  type CompetitionTeamRecord,
  getMyCompetitionTeams,
  type OpportunityRecord,
} from "../lib/dataAccess";

type CrewTeam = TeamSeekItem & { competitionId: string };

type SortKey = "smallest" | "openings" | "deadline";



export default function CrewPage() {
  const { user } = useAuth();
  const { navigate } = useLocation();

  const [competitions, setCompetitions] = useState<OpportunityRecord[]>([]);
  const [teams, setTeams] = useState<CrewTeam[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Which competitions the signed-in student already has a team in.
  const [myTeams, setMyTeams] = useState<CompetitionTeamRecord[]>([]);
  const progress = useCompetitionProgress("competition");
  const myTeamByCompetition = Object.fromEntries(myTeams.map(team => [team.competitionId, team.id]));
  const available = competitions.filter(comp => !myTeamByCompetition[comp.id] && !progress[comp.id]);

  const [search, setSearch] = useState("");
  const [competitionFilter, setCompetitionFilter] = useState("");
  const [openOnly, setOpenOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>("openings");

  const [registration,showEntry]=useState<{item:OpportunityRecord;start:EntryStart}>();
  const [createComp, setCreateComp] = useState("");
  const [createName, setCreateName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);

  const [code, setCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getOpportunities("competition").then(async (result) => {
      if (cancelled) return;
      if (result.error) setLoadError(result.error);
      const teamComps = result.data.filter(item => isListingOpen(item) && competitionRegistrationOptions(item).createTeam);
      setCompetitions(teamComps);

      const collected: CrewTeam[] = [];
      await Promise.all(
        teamComps.map(async (comp) => {
          const teamResult = await getDiscoverableCompetitionTeams(comp.id);
          if (!cancelled && teamResult.error) setLoadError(teamResult.error);
          for (const team of teamResult.data) {
            if (!team.recruiting) continue;
            collected.push({
              teamId: team.id,
              teamName: team.name,
              competitionId: comp.id,
              competitionTitle: comp.title,
              memberCount: team.memberCount,
              maxTeamSize: comp.maxTeamSize,
              deadline: comp.deadlineAt || comp.deadline,
            });
          }
        })
      );
      if (cancelled) return;
      setTeams(collected);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function refreshMyTeams() {
    if (!user) {
      setMyTeams([]);
      return;
    }
    const result = await getMyCompetitionTeams();
    setMyTeams(result.data.filter(team => team.status === "active"));
  }

  useEffect(() => {
    refreshMyTeams();
  }, [user]);

  // Competition filters come from live listings only.
  const competitionOptions = useMemo(
    () => competitions.map((c) => ({ id: c.id, label: c.title })),
    [competitions]
  );

  const filtered = useMemo(() => {
    const query = search.toLowerCase().trim();
    return teams
      .filter((team) => {
        if (competitionFilter && team.competitionId !== competitionFilter) return false;
        if (query) {
          // Public team facts only: name and competition title.
          if (!`${team.teamName} ${team.competitionTitle}`.toLowerCase().includes(query)) return false;
        }
        if (openOnly && (openSpotsFor(team) ?? Infinity) < 2) return false;
        return true;
      })
      .sort((a, b) => {
        if (sort === "smallest") return a.memberCount - b.memberCount;
        if (sort === "deadline") {
          const aTime = a.deadline ? new Date(a.deadline).getTime() : Number.MAX_SAFE_INTEGER;
          const bTime = b.deadline ? new Date(b.deadline).getTime() : Number.MAX_SAFE_INTEGER;
          return aTime - bTime;
        }
        return (openSpotsFor(b) ?? 99) - (openSpotsFor(a) ?? 99);
      });
  }, [teams, search, competitionFilter, openOnly, sort]);

  const filtersActive = Boolean(search || competitionFilter || openOnly);
  const useSelectForCompetitions = competitionOptions.length > 4;

  function clearFilters() {
    setSearch("");
    setCompetitionFilter("");
    setOpenOnly(false);
  }

  async function handleCreateTeam(event: FormEvent) {
    event.preventDefault();
    setCreateError(null);
    if (!user) {
      navigate("/login");
      return;
    }
    if (!createComp || !createName.trim()) {
      setCreateError("Pick a competition and name your team.");
      return;
    }
    const item=competitions.find(c=>c.id===createComp);
    if(item) showEntry({item,start:{teamName:createName}});
  }

  async function handleJoinByCode(event: FormEvent) {
    event.preventDefault();
    setJoinError(null);
    if (!user) {
      navigate("/login");
      return;
    }
    if (!code.trim()) {
      setJoinError("Enter your team code.");
      return;
    }
    setJoining(true);
    try{
      const id=await competitionFromCode(teamCodeForLookup(code));
      const item=competitions.find(c=>c.id===id);
      if(item)showEntry({item,start:{code}});
      else setJoinError("Check your code and make sure registration is still open.");
    }catch{setJoinError("Couldn’t check the code. Try again.");}
    finally{setJoining(false);}
  }

  return (
    <PageShell
      title="CREW · Find Your Team | JAVLIN"
      description="Find a team, build your crew, and take on challenges together."
      backgroundPreset="team"
    >
      <section className="page-hero pillar-crew">
        <div className="container-px">
          <h1 className="page-title font-display mt-2">
            Find a team
          </h1>
          <p className="page-lede mt-3 max-w-2xl">
            Find a team for your next competition.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href="#create-team" className="btn-primary">
              <Icon name="users" className="h-4 w-4" />
              Create a Team
            </a>
            <a href="#join-team" className="btn-outline-blue">
              Have a team code?
            </a>
          </div>
        </div>
      </section>

      <section className="container-px py-4 sm:py-6 space-y-6">
        {myTeams.length > 0 && (
          <nav aria-label="Manage my teams" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {myTeams.map(team => {
              const state = progress[team.competitionId];
              return (
                <Link key={team.id} href={"/teams/"+team.id} className="flex min-w-0 items-center gap-3 rounded-2xl border border-surface-border bg-white p-3 hover:border-brand-blue">
                  <span className="min-w-0 flex-1">
                    <small className="block text-xs text-ink-500">My team · {team.memberCount} joined</small>
                    <strong className="block truncate text-sm">{team.name}</strong>
                  </span>
                  {state && <span className="jv-status max-w-[46%]" data-progress={state}>{progressText(state)}</span>}
                  <Icon name="arrow" className="h-4 w-4 shrink-0"/>
                </Link>
              );
            })}
          </nav>
        )}
        {loadError && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-brand-red/20 bg-brand-red-soft px-4 py-3 text-sm font-bold text-brand-red-ink">
            <span className="inline-flex items-center gap-2">
              <Icon name="alert-circle" className="h-4 w-4 shrink-0" />
              We couldn't reach the team board. {loadError}
            </span>
            <button onClick={() => setLoadError(null)} className="shrink-0 text-xs font-black" aria-label="Dismiss">
              <Icon name="close" className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Search + filters */}
        <div className="card p-4 sm:p-5 bg-white shadow-card border border-surface-border">
          <div className="relative">
            <Icon name="search" className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search teams by name or competition…"
              className="field-input pl-11"
              aria-label="Search teams"
            />
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {useSelectForCompetitions ? (
              <label className="block">
                <span className="sr-only">Filter by competition</span>
                <select
                  value={competitionFilter}
                  onChange={(event) => setCompetitionFilter(event.target.value)}
                  className="filter-select w-full text-xs"
                >
                  <option value="">All Competitions</option>
                  {competitionOptions.map((option) => (
                    <option key={option.id} value={option.id}>{option.label}</option>
                  ))}
                </select>
              </label>
            ) : (
              <div className="lg:col-span-2 flex flex-wrap gap-2">
                <button
                  onClick={() => setCompetitionFilter("")}
                  aria-pressed={competitionFilter === ""}
                  className={`rounded-xl px-4 py-2 text-xs font-extrabold uppercase tracking-wider transition-colors duration-200 min-h-[44px] ${
                    competitionFilter === ""
                      ? "bg-brand-blue text-white shadow-soft"
                      : "bg-white text-ink-500 border border-surface-border hover:text-brand-blue hover:border-brand-blue/40"
                  }`}
                >
                  All Competitions
                </button>
                {competitionOptions.map((option) => (
                  <button
                    key={option.id}
                    onClick={() => setCompetitionFilter(competitionFilter === option.id ? "" : option.id)}
                    aria-pressed={competitionFilter === option.id}
                    className={`max-w-[220px] truncate rounded-xl px-4 py-2 text-xs font-extrabold uppercase tracking-wider transition-colors duration-200 min-h-[44px] ${
                      competitionFilter === option.id
                        ? "bg-brand-blue text-white shadow-soft"
                        : "bg-white text-ink-500 border border-surface-border hover:text-brand-blue hover:border-brand-blue/40"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}
            <label className="block">
              <span className="sr-only">Sort teams</span>
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value as SortKey)}
                className="filter-select w-full text-xs"
              >
                <option value="openings">Sort: Most open spots</option>
                <option value="smallest">Sort: Smallest teams</option>
                <option value="deadline">Sort: Deadline soonest</option>
              </select>
            </label>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 min-h-[44px] cursor-pointer">
              <input
                type="checkbox"
                checked={openOnly}
                onChange={(event) => setOpenOnly(event.target.checked)}
                className="h-5 w-5 rounded border-surface-border text-brand-blue focus-visible:ring-brand-blue"
              />
              <span className="text-xs font-bold text-ink-500">At least 2 open spots</span>
            </label>
            <div className="flex items-center gap-3">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-500" aria-live="polite">
                {loading ? "Loading…" : `${filtered.length} team${filtered.length === 1 ? "" : "s"}`}
              </p>
              {filtersActive && (
                <button
                  onClick={clearFilters}
                  className="text-xs font-extrabold uppercase tracking-wider text-brand-blue hover:underline min-h-[44px]"
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Competitions that allow team formation */}
        <div>
          <h2 className="text-lg font-extrabold text-ink-900">Team competitions on the field</h2>
          {loading ? (
            <div className="mt-5">
              <CardRowSkeleton count={4} />
            </div>
          ) : competitions.length === 0 ? (
            <div className="mt-5">
              <EmptyState
                icon="trophy"
                title="Team formation isn't open for any current competition"
                description="As soon as a competition enables teams, crews can form here. Browse what's live on FIELD."
                ctaLabel="Explore FIELD"
                ctaHref="/field"
              />
            </div>
          ) : (
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {competitions.slice(0, 8).map((item) => (
                <CompactOpportunityCard key={item.id} item={item} />
              ))}
            </div>
          )}
        </div>

        {/* Teams looking for members */}
        <div>
          <h2 className="text-lg font-extrabold text-ink-900">Teams looking for members</h2>
          {loading ? (
            <div className="mt-5">
              <CardRowSkeleton count={4} />
            </div>
          ) : teams.length === 0 ? (
            <div className="mt-5">
              <div className="w-full rounded-xl bg-white px-6 py-7 text-center">
                <div className="mx-auto flex w-fit items-center justify-center text-brand-blue">
                  <Icon name="users" className="h-6 w-6" />
                </div>
                <h3 className="mt-2 text-lg font-extrabold text-ink-900">No teams looking for members yet</h3>
                <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-ink-500">
                  Be the first to assemble a crew for one of the competitions above.
                </p>
                <a href="#create-team" className="btn-outline-blue mt-5">
                  Create a Team
                </a>
              </div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="mt-5">
              <div className="w-full rounded-xl bg-white px-6 py-7 text-center">
                <h3 className="text-base font-extrabold text-ink-900">No teams match your filters</h3>
                <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-ink-500">
                  Try a wider search or clear the filters to see every crew recruiting right now.
                </p>
                <button onClick={clearFilters} className="btn-outline-blue mt-5">
                  Clear Filters
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {filtered.map((team) => {
                const myTeamId = myTeamByCompetition[team.competitionId];
                const isMine = Boolean(myTeamId) && myTeamId === team.teamId;
                const isFull = (openSpotsFor(team) ?? 1) <= 0;
                const alreadyIn = Boolean(myTeamId) && !isMine;
                const item=competitions.find(c=>c.id===team.competitionId);

                let action: ReactNode = null;
                if (isMine) {
                  action = (
                    <Link href={"/teams/"+myTeamId} className="btn-outline-blue min-h-[42px] text-xs">Manage team</Link>
                  );
                } else if (alreadyIn) {
                  action = (
                    <Link
                      href={`/teams/${myTeamId}`}
                      className="inline-flex min-h-[44px] items-center rounded-xl border border-surface-border bg-white px-3 py-2 text-xs font-extrabold text-brand-blue hover:border-brand-blue/40"
                    >
                      View My Team
                    </Link>
                  );
                } else if (progress[team.competitionId]) {
                  action = <Link href={"/opportunities/"+team.competitionId+"#registration"} className="jv-status" data-progress={progress[team.competitionId]}>{progressText(progress[team.competitionId])}</Link>;
                } else if (isFull) {
                  action = null;
                } else if(item){
                  action=<EntryButton item={item} start={{teamId:team.teamId}} label="Review & join" onClose={()=>void refreshMyTeams()}/>;
                }

                const note=alreadyIn ? "You're already part of a team for this competition." : undefined;
                return <TeamSeekCard key={team.teamId} team={team} action={action} note={note} />;
              })}
            </div>
          )}
        </div>

        {/* Create + join panels */}
        <div className="grid gap-5 lg:grid-cols-2">
          <div id="create-team" className="card scroll-mt-24 p-6 bg-white shadow-card border border-surface-border">
            <h2 className="mt-2 text-lg font-extrabold text-ink-900">Create a Team</h2>
            <p className="mt-1 text-base text-ink-600">
              Invite friends with a private code. Registration is automatic when your team meets the minimum size.
            </p>
            <form onSubmit={handleCreateTeam} className="mt-5 space-y-3">
              <select
                value={createComp}
                onChange={(event) => setCreateComp(event.target.value)}
                className="filter-select w-full text-sm"
                aria-label="Competition"
              >
                <option value="">Select a competition…</option>
                {available.map((comp) => (
                  <option key={comp.id} value={comp.id}>
                    {comp.title}
                    {" · " + (comp.minTeamSize ?? 1) + " required"}{comp.maxTeamSize ? " · " + comp.maxTeamSize + " max" : ""}
                  </option>
                ))}
              </select>
              <input
                value={createName}
                onChange={(event) => setCreateName(event.target.value)}
                placeholder="Team name"
                className="field-input"
                aria-label="Team name"
                maxLength={60}
              />
              {createError && (
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-red-ink">
                  <Icon name="alert-circle" className="h-3.5 w-3.5 shrink-0" />
                  {createError}
                </p>
              )}
              <button
                type="submit"
                disabled={!available.some(comp => comp.id === createComp)}
                className="btn-primary w-full justify-center disabled:opacity-60"
              >
                {user ? "Review & create" :
                  "Sign in to create a team"
                )}
              </button>
              {available.length === 0 && !loading && (
                <p className="text-base text-ink-600">
                  {competitions.length ? "You already have an entry in each open competition." : "Team formation is currently closed."}
                </p>
              )}
            </form>
          </div>

          <div id="join-team" className="card scroll-mt-24 p-6 bg-white shadow-card border border-surface-border">
            <h2 className="mt-2 text-lg font-extrabold text-ink-900">Have a team code?</h2>
            <p className="mt-1 text-base text-ink-600">
              A captain's code joins their team instantly. Codes are shared privately. We never publish them.
            </p>
            <form onSubmit={handleJoinByCode} className="mt-5 space-y-3">
              <input
                value={code}
                onChange={(event) => setCode(event.target.value.toUpperCase())}
                placeholder="TEAM-CODE"
                className="field-input font-mono tracking-widest"
                aria-label="Team code"
                maxLength={20}
                autoComplete="off"
              />
              {joinError && (
                <p className="text-xs font-bold text-brand-red-ink">{joinError}</p>
              )}
              <button type="submit" disabled={joining} className="btn-primary w-full justify-center disabled:opacity-60">
                {joining ? "Joining…" : user ? "Join Team" : "Sign in to join"}
              </button>
              <p className="text-base text-ink-600">
                Don't have a code? Browse the crews above and send a request. The captain approves it.
              </p>
            </form>
          </div>
        </div>
      </section>
      {registration && <EntrySheet {...registration} close={()=>{showEntry(undefined);void refreshMyTeams();}}/>}
    </PageShell>
  );
}
