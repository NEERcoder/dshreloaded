import { useEffect, useMemo, useState } from "react";
import PageShell from "../components/PageShell";
import Icon from "../components/Icon";
import { ReviewDialog, ReviewPreview } from "../components/CollegeReview";
import SectionHeading from "../components/SectionHeading";
import TiltCard from "../components/TiltCard";
import { SkeletonCollegeGrid } from "../components/Skeleton";
import { Link, useLocation } from "../lib/router";
import { useSectionSearch } from "../context/SectionSearchContext";
import {
  getColleges,
  getMentors,
  getVideos,
  getApprovedReviews,
  type CollegeRecord,
  type MentorRecord,
  type VideoRecord,
  type ReviewRecord,
} from "../lib/dataAccess";
import { isSupabaseConfigured } from "../lib/supabase";
import { getYouTubeEmbedUrl, sanitizeExternalUrl, getYouTubeThumbnailUrl } from "../lib/urlSafety";
import { buildCollegeSearchIndex, searchColleges as rankColleges } from "../lib/collegeSearch";

const campusOptions = ["North Campus", "South Campus", "Off Campus", "Other / Specialized"];
const academicOptions = [
  "Science",
  "Commerce",
  "Arts & Humanities",
  "Social Sciences",
  "Management",
  "Vocational",
  "Education",
  "Medicine / Health",
  "Specialized",
  "Open Learning",
];
const typeOptions = ["Co-educational", "Women's", "Specialized"];

const videoCategoryMap: Record<string, string> = {
  all: "All",
  college_review: "College Reviews",
  campus_tour: "Campus Tours",
  student_interview: "Student Interviews",
  podcast: "Podcasts",
  cuet_guidance: "CUET Guidance",
  campus_story: "Campus Stories",
};

/** Generate a deterministic color from a college name */
function collegeColor(name: string, alpha: number): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  const hue = ((hash % 360) + 360) % 360;
  return `hsla(${hue}, 55%, 40%, ${alpha})`;
}

function EmptyState({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card border-dashed p-10 text-center bg-white/90">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-blue-soft text-brand-blue">
        <Icon name="search" className="h-6 w-6" />
      </div>
      <h3 className="mt-4 text-base font-bold text-ink-900">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-ink-500 max-w-md mx-auto">{children}</p>
    </div>
  );
}

function CollegeCard({ college }: { college: CollegeRecord }) {
  const categories = college.academicAreas.length ? college.academicAreas.slice(0, 3).join(" · ") : null;
  const courses = college.courses.length ? college.courses.slice(0, 2).join(" · ") : null;

  return (
    <TiltCard className="h-full">
      <Link
        href={`/explore/${college.slug}`}
        data-cursor="explore"
        className="card card-hover group p-5 flex flex-col justify-between h-full"
      >
        <div>
          <div className="flex items-start gap-3">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-extrabold text-base transition-transform duration-300 group-hover:scale-105"
              style={{
                backgroundColor: collegeColor(college.name, 0.12),
                color: collegeColor(college.name, 1),
              }}
            >
              {college.name.charAt(0)}
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-bold text-base text-ink-900 group-hover:text-brand-blue transition-colors truncate">
                {college.name}
              </h3>
              <p className="text-xs text-ink-500 truncate mt-0.5">
                {[college.campus, college.location].filter(Boolean).join(" · ") || "Campus not listed"}
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-1.5">
            {categories && (
              <p className="text-xs font-semibold text-brand-blue truncate">
                {categories}
              </p>
            )}
            {courses && (
              <p className="text-xs text-ink-600 truncate">
                {courses}
              </p>
            )}
          </div>
        </div>

        <div className="mt-5 pt-3 border-t border-surface-border/80 flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1 font-bold text-ink-500 group-hover:text-brand-red-ink transition-colors">
            View College Take <Icon name="arrow" className="h-3.5 w-3.5" />
          </span>
          {college.type && (
            <span className="rounded-full bg-surface-soft px-2.5 py-0.5 font-medium text-ink-500">
              {college.type}
            </span>
          )}
        </div>
      </Link>
    </TiltCard>
  );
}

function MentorCarousel({ mentors }: { mentors: MentorRecord[] }) {
  if (!mentors.length) return null;

  // Duplicate mentors array for seamless continuous marquee loop
  const displayMentors = mentors.length >= 4 ? [...mentors, ...mentors] : mentors;

  return (
    <div className="mentor-carousel" tabIndex={0} aria-label="Mentors carousel, pause on hover">
      <div className="mentor-track">
        {displayMentors.map((mentor, index) => (
          <article
            key={`${mentor.id}-${index}`}
            className="mentor-slide card p-6 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center gap-3.5">
                {mentor.photoUrl ? (
                  <img
                    src={mentor.photoUrl}
                    alt={mentor.name}
                    className="h-12 w-12 rounded-2xl object-cover border border-surface-border"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-blue-soft text-brand-blue font-extrabold text-lg">
                    {mentor.name.charAt(0)}
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="truncate font-bold text-ink-900">{mentor.name}</h3>
                  <p className="mt-0.5 text-xs font-semibold text-brand-red-ink">{mentor.role || "Senior Mentor"}</p>
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-ink-600 line-clamp-3">
                {mentor.bio || "Senior mentor sharing authentic academic and campus insights."}
              </p>
            </div>
            <div className="mt-4 border-t border-surface-border pt-3">
              <p className="text-xs font-semibold text-brand-blue truncate">
                {[mentor.college, mentor.course, mentor.year].filter(Boolean).join(" · ") || "JAVLIN Community"}
              </p>
              {mentor.expertise && (
                <p className="mt-1 text-[11px] text-ink-500 font-medium truncate">
                  Focus: {mentor.expertise}
                </p>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function VideoDiscovery({
  videos,
  selectedCategory,
  onSelectCategory,
}: {
  videos: VideoRecord[];
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
}) {
  const filteredVideos = useMemo(() => {
    if (selectedCategory === "all") return videos;
    return videos.filter((v) => v.category === selectedCategory);
  }, [videos, selectedCategory]);

  const featuredVideo = filteredVideos[0];
  const supportingVideos = filteredVideos.slice(1);

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {Object.entries(videoCategoryMap).map(([key, label]) => {
          const isActive = selectedCategory === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectCategory(key)}
              className={`min-h-[44px] rounded-full px-4 py-2 text-xs font-extrabold transition-all duration-200 ${
                isActive
                  ? "bg-brand-blue text-white shadow-soft"
                  : "border border-surface-border bg-white text-ink-700 hover:border-brand-blue/40 hover:bg-surface-soft"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* min-w-0 on the grid children: a grid track refuses to shrink below its
          content's min-content width, and a college name like "Bhaskaracharya
          College of Applied Sciences" is wider than a 320px phone, which pushed
          the whole panel past the viewport edge. */}
      {featuredVideo ? (
        <div className="mt-8 grid gap-8 lg:grid-cols-[1.4fr_1fr] items-start [&>*]:min-w-0">
          <div className="card overflow-hidden bg-white border border-surface-border shadow-lift p-2">
            <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-ink-900">
              <iframe
                src={getYouTubeEmbedUrl(featuredVideo.youtubeUrl)}
                title={featuredVideo.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="h-full w-full border-0"
              />
            </div>
            <div className="p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-brand-red-soft px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-brand-red-ink">
                  {videoCategoryMap[featuredVideo.category] || "Campus Unfiltered"}
                </span>
                {featuredVideo.college && (
                  <span className="text-xs font-semibold text-ink-500">
                    {featuredVideo.college}
                  </span>
                )}
              </div>
              <h3 className="mt-3 text-xl sm:text-2xl font-black text-ink-900 leading-snug">
                {featuredVideo.title}
              </h3>
              {featuredVideo.description && (
                <p className="mt-2 text-sm leading-relaxed text-ink-600">
                  {featuredVideo.description}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <p className="text-xs font-bold uppercase tracking-wider text-ink-500">
              More Student Stories ({supportingVideos.length})
            </p>
            <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
              {supportingVideos.map((video) => {
                const thumb = getYouTubeThumbnailUrl(video.youtubeUrl || "");
                const safeHref = sanitizeExternalUrl(video.youtubeUrl);
                return (
                  <a
                    key={video.id}
                    href={safeHref}
                    target={safeHref ? "_blank" : undefined}
                    rel="noopener noreferrer"
                    className="card card-hover flex gap-3.5 p-3.5 bg-white border border-surface-border group"
                  >
                    <div className="relative h-20 w-32 shrink-0 rounded-xl overflow-hidden bg-ink-900">
                      {thumb ? (
                        <img src={thumb} alt={video.title} className="h-full w-full object-cover group-hover:scale-105 transition-transform" />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center text-white text-xs font-bold">Campus Story</div>
                      )}
                      <div className="absolute inset-0 flex items-center justify-center bg-black/20 group-hover:bg-black/10">
                        <span className="h-7 w-7 rounded-full bg-white/90 text-brand-red-ink flex items-center justify-center shadow-sm">
                          <Icon name="play" className="h-4 w-4" />
                        </span>
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-xs sm:text-sm font-bold text-ink-900 group-hover:text-brand-blue transition-colors line-clamp-2">
                        {video.title}
                      </h4>
                      <p className="mt-1 text-[11px] text-ink-500 truncate">
                        {video.college || "Campus story"}
                      </p>
                    </div>
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-8">
          <EmptyState title="No videos in this category yet">
            Watch campus tours and student stories as our Campus Correspondents post new content.
          </EmptyState>
        </div>
      )}
    </div>
  );
}

export default function ExplorePage() {
  const { search: locationSearch } = useLocation();
  const [colleges, setColleges] = useState<CollegeRecord[]>([]);
  const [mentors, setMentors] = useState<MentorRecord[]>([]);
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [recentReviews, setRecentReviews] = useState<ReviewRecord[]>([]);
  const [videoCategory, setVideoCategory] = useState("all");
  const [search, setSearch] = useSectionSearch("Search colleges, mentors, campuses...");
  const [campus, setCampus] = useState("");
  const [academicArea, setAcademicArea] = useState("");
  const [collegeType, setCollegeType] = useState("");
  const [sort, setSort] = useState("name");
  const [loading, setLoading] = useState(true);
  const [collegeError, setCollegeError] = useState<string | null>(null);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);

  // A pasted or bookmarked /explore?q= still pre-fills the directory filter.
  // The navbar no longer uses it: its combobox routes straight to /explore/:slug.
  useEffect(() => {
    setSearch(new URLSearchParams(locationSearch).get("q") ?? "");
  }, [locationSearch]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([getColleges(), getMentors(), getVideos(), getApprovedReviews(6)]).then(
      ([collegeResult, mentorResult, videoResult, reviewResult]) => {
        if (cancelled) return;
        setColleges(collegeResult.data);
        setMentors(mentorResult.data);
        setVideos(videoResult.data);
        setRecentReviews(reviewResult.data);
        setCollegeError(collegeResult.error);
        setLoading(false);
      }
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (loading) return;
    const anchor = window.location.hash.slice(1);
    if (anchor) document.getElementById(anchor)?.scrollIntoView({ block: "start" });
  }, [loading, locationSearch]);

  // Built once per directory load, not once per keystroke.
  const collegeIndex = useMemo(() => buildCollegeSearchIndex(colleges), [colleges]);

  const filteredColleges = useMemo(() => {
    const query = search.trim();
    const searched = query
      ? rankColleges(collegeIndex, query, colleges.length).map((match) => match.college)
      : [...colleges];
    const filtered = searched.filter(
      (college) =>
        (!campus || college.campus === campus) &&
        (!academicArea || college.academicAreas.includes(academicArea)) &&
        (!collegeType || college.type === collegeType)
    );
    // A relevance ranking is the answer to the query. Any other sort is an
    // order the student explicitly asked for, and that wins.
    if (query && sort === "name") return filtered;
    return filtered.sort((a, b) => {
      if (sort === "location") return a.location.localeCompare(b.location) || a.name.localeCompare(b.name);
      if (sort === "recent") return (b.createdAt || "").localeCompare(a.createdAt || "") || a.name.localeCompare(b.name);
      return a.name.localeCompare(b.name);
    });
  }, [academicArea, campus, collegeIndex, collegeType, colleges, search, sort]);

  const hasFilters = Boolean(search || campus || academicArea || collegeType);
  function clearFilters() {
    setSearch("");
    setCampus("");
    setAcademicArea("");
    setCollegeType("");
    setSort("name");
  }
  const resultLabel = filteredColleges.length === 1 ? "College" : "Colleges";

  return (
    <PageShell
      title="Explore Colleges | JAVLIN"
      description="Explore colleges, courses, campus experiences and student perspectives with JAVLIN."
      backgroundPreset="explore"
    >
      {/* 1. EDITORIAL HEADER & 4 PRIMARY PATHWAYS */}
      <section className="bg-brand-blue-pale/60 backdrop-blur-[2px] border-b border-surface-border pt-8 pb-10 sm:pt-16 sm:pb-20">
        <div className="container-px max-w-7xl mx-auto">
          <div className="max-w-3xl">
            <p className="eyebrow">COLLEGE DIRECTORY</p>
            <h1 className="page-title font-display mt-3">
              Explore Colleges & Student Reviews.
            </h1>
            <p className="mt-4 text-[15px] sm:text-lg leading-relaxed text-ink-600 font-medium">
              Explore colleges across India, read verified perspectives, watch real campus stories, and connect with mentors.
            </p>
          </div>

          {/* 4 Obvious Doors: What do you want to do? */}
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {/* Door 1: Explore Colleges */}
            <TiltCard className="h-full">
              <a
                href="#college-directory"
                className="card card-hover p-6 sm:p-7 h-full flex flex-col justify-between group"
              >
                <div>
                  <span className="chip chip-brand">
                    COLLEGES
                  </span>
                  <h2 className="mt-3 font-display text-lg sm:text-xl font-extrabold text-ink-900 group-hover:text-brand-blue transition-colors">
                    Explore Colleges
                  </h2>
                  <p className="mt-2 text-sm text-ink-500 leading-relaxed">
                    Locations, courses and cutoffs.
                  </p>
                </div>
                <span className="mt-6 inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-brand-blue">
                  EXPLORE COLLEGES <Icon name="arrow" className="h-3.5 w-3.5" />
                </span>
              </a>
            </TiltCard>

            {/* Door 2: Student Reviews (High Priority) */}
            <TiltCard className="h-full">
              <div className="card card-hover p-6 sm:p-7 h-full flex flex-col justify-between bg-white border-2 border-brand-red/40 shadow-lift group">
                <div>
                  <span className="chip chip-accent">
                    STUDENT REVIEWS
                  </span>
                  <h2 className="mt-3 font-display text-lg sm:text-xl font-extrabold text-ink-900 group-hover:text-brand-red-ink transition-colors">
                    Student Reviews
                  </h2>
                  <p className="mt-2 text-sm text-ink-500 leading-relaxed">
                    Skip the brochure. Hear what students actually experienced.
                  </p>
                </div>
                <div className="mt-6 flex flex-col gap-2">
                  <a
                    href="#reviews"
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 text-xs font-black uppercase tracking-wider text-brand-red-ink hover:underline sm:min-h-0 sm:justify-start"
                  >
                    READ REVIEWS <Icon name="arrow" className="h-3.5 w-3.5" />
                  </a>
                  <button
                    onClick={() => setIsReviewModalOpen(true)}
                    className="btn-primary py-1.5 px-3 text-xs font-black text-center shadow-soft"
                  >
                    WRITE A REVIEW <Icon name="arrow" className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </TiltCard>

            {/* Door 3: Campus Unfiltered */}
            <TiltCard className="h-full">
              <a
                href="#du-unfiltered"
                className="card card-hover p-6 sm:p-7 h-full flex flex-col justify-between group"
              >
                <div>
                  <span className="chip chip-brand">
                    CAMPUS UNFILTERED
                  </span>
                  <h2 className="mt-3 font-display text-lg sm:text-xl font-extrabold text-ink-900 group-hover:text-brand-blue transition-colors">
                    Watch Stories
                  </h2>
                  <p className="mt-2 text-sm text-ink-500 leading-relaxed">
                    Real student takes, honest interviews, podcasts and campus tours.
                  </p>
                </div>
                <span className="mt-6 inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-brand-blue">
                  WATCH UNFILTERED <Icon name="arrow" className="h-3.5 w-3.5" />
                </span>
              </a>
            </TiltCard>

            {/* Door 4: Seniors & Mentors */}
            <TiltCard className="h-full">
              <a
                href="#mentors"
                className="card card-hover p-6 sm:p-7 h-full flex flex-col justify-between group"
              >
                <div>
                  <span className="chip chip-brand">
                    SENIORS & MENTORS
                  </span>
                  <h2 className="mt-3 font-display text-lg sm:text-xl font-extrabold text-ink-900 group-hover:text-brand-blue transition-colors">
                    Meet Mentors
                  </h2>
                  <p className="mt-2 text-sm text-ink-500 leading-relaxed">
                    Learn from seniors who have already navigated admissions and courses.
                  </p>
                </div>
                <span className="mt-6 inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-brand-blue">
                  MEET THE MENTORS <Icon name="arrow" className="h-3.5 w-3.5" />
                </span>
              </a>
            </TiltCard>
          </div>
        </div>
      </section>

      {/* 2. STUDENT REVIEWS SPOTLIGHT (HIGH-PRIORITY FEATURE) */}
      <section id="reviews" className="scroll-mt-24 py-5 sm:py-7 border-b border-surface-border">
        <div className="container-px max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
            <div>
              <p className="eyebrow">STUDENT REVIEWS</p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-ink-900">
                Skip the brochure. Hear from students.
              </h2>
              <p className="mt-3 text-base sm:text-lg text-ink-600 max-w-2xl leading-relaxed">
                See what students actually experienced. Real perspectives from people attending these campuses daily.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                onClick={() => setIsReviewModalOpen(true)}
                className="btn-primary py-3.5 px-6 text-sm font-black shadow-lift active:scale-95"
              >
                WRITE A REVIEW <Icon name="arrow" className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Reviews Stream / Cards */}
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 [&>*]:min-w-0">
            {recentReviews.length > 0 ? (
              recentReviews.map((review) => <ReviewPreview key={review.id} review={review} />)
            ) : (
              <div className="col-span-full card border-dashed p-10 text-center bg-white">
                <Icon name="message" className="mx-auto h-8 w-8 text-ink-400" />
                <p className="mt-3 text-base font-bold text-ink-900">Be the first to share your college take.</p>
                <p className="mt-1 text-sm text-ink-500">Reviews help incoming first-years discover what each campus is really like.</p>
                <button
                  onClick={() => setIsReviewModalOpen(true)}
                  className="btn-secondary mt-6"
                >
                  Write the First Review <Icon name="arrow" className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 3. COLLEGE DIRECTORY WITH STICKY FILTER BAR */}
      <section id="college-directory" className="scroll-mt-24 py-5 sm:py-7 border-b border-surface-border">
        <div className="container-px">
          <SectionHeading
            eyebrow="VERIFIED DIRECTORY"
            title="Browse the college directory"
            subtitle="Search colleges by name, campus or course."
            description="College records with campus details and courses."
          />

          {/* Sticky Filter Bar */}
          <div className="mt-8 sticky top-16 sm:top-20 z-30 rounded-3xl border border-surface-border bg-white/95 backdrop-blur-md p-4 sm:p-6 shadow-soft">
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1 jv-hide-mobile">
                <Icon name="search" className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-400" />
                <input
                  type="search"
                  aria-label="Search colleges"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search 91 colleges (e.g. Hindu, Miranda, Hansraj)..."
                  className="field-input pl-12"
                />
              </div>
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-[140px]">
                  <SortSelect sort={sort} onChange={setSort} />
                </div>
                {hasFilters && (
                  <button onClick={clearFilters} className="btn-ghost text-xs whitespace-nowrap shrink-0 px-3.5 py-2.5 min-h-[44px]">
                    Reset
                  </button>
                )}
              </div>
            </div>

            {/* Filter Pills */}
            <div className="mt-4 flex flex-wrap gap-2 pt-3 border-t border-surface-border">
              <span className="text-xs font-bold text-ink-500 self-center mr-1 hidden sm:inline">Filter:</span>
              <div className="flex-1 min-w-[130px]">
                <select
                  aria-label="Filter by campus"
                  value={campus}
                  onChange={(event) => setCampus(event.target.value)}
                  className="filter-select text-xs"
                >
                  <option value="">All Campuses</option>
                  {campusOptions.map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
              </div>

              <div className="flex-1 min-w-[130px]">
                <select
                  aria-label="Filter by academic area"
                  value={academicArea}
                  onChange={(event) => setAcademicArea(event.target.value)}
                  className="filter-select text-xs"
                >
                  <option value="">All Disciplines</option>
                  {academicOptions.map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
              </div>

              <div className="flex-1 min-w-[130px]">
                <select
                  aria-label="Filter by college type"
                  value={collegeType}
                  onChange={(event) => setCollegeType(event.target.value)}
                  className="filter-select text-xs"
                >
                  <option value="">All Institution Types</option>
                  {typeOptions.map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
              </div>

              <div className="w-full sm:w-auto sm:ml-auto flex items-center justify-between sm:justify-end text-xs font-bold text-ink-500 pt-1 sm:pt-0">
                <span>{filteredColleges.length} {resultLabel}</span>
              </div>
            </div>
          </div>

          <div className="mt-8">
            {loading ? (
              <SkeletonCollegeGrid count={6} />
            ) : collegeError ? (
              <EmptyState title="College directory needs attention">{collegeError}</EmptyState>
            ) : filteredColleges.length ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredColleges.map((college) => (
                  <CollegeCard college={college} key={college.id} />
                ))}
              </div>
            ) : (
              <EmptyState title={hasFilters ? "No colleges match those filters" : "Official college records are coming soon"}>
                {isSupabaseConfigured
                  ? "No published colleges match this search yet."
                  : "College records are publishing soon."}
              </EmptyState>
            )}
          </div>
        </div>
      </section>

      {/* 4. CAMPUS UNFILTERED MEDIA EXPERIENCE */}
      <section id="du-unfiltered" className="scroll-mt-24 py-5 sm:py-7 border-b border-surface-border">
        <div className="container-px">
          <SectionHeading
            eyebrow="CAMPUS UNFILTERED"
            title="Real student takes. Zero brochure energy."
            subtitle="Campus tours, student interviews, podcasts and honest conversations."
            description="Watch real student experiences and campus stories from the JAVLIN community."
          />
          <div className="mt-5">
            <VideoDiscovery
              videos={videos}
              selectedCategory={videoCategory}
              onSelectCategory={setVideoCategory}
            />
          </div>
        </div>
      </section>

      {/* 5. SENIORS & MENTORS SHOWCASE */}
      <section id="mentors" className="scroll-mt-24 bg-surface-soft/60 backdrop-blur-[2px] py-5 sm:py-7">
        <div className="container-px">
          <SectionHeading
            eyebrow="SENIORS & MENTORS"
            title="Meet the people who've already been there."
            subtitle="Guidance on courses, societies, admissions and campus life."
            description="Verified seniors and alumni sharing real insights across science, commerce, humanities, and campus life."
          />
          <div className="mt-5">
            <MentorCarousel mentors={mentors} />
          </div>
        </div>
      </section>

      {/* Write Review Modal */}
      {isReviewModalOpen && <ReviewDialog colleges={colleges} onClose={() => setIsReviewModalOpen(false)} />}
    </PageShell>
  );
}

function SortSelect({ sort, onChange }: { sort: string; onChange: (value: string) => void }) {
  return (
    <label className="block">
      <span className="sr-only">Sort by</span>
      <select
        aria-label="Sort by"
        value={sort}
        onChange={(event) => onChange(event.target.value)}
        className="filter-select text-xs"
      >
        <option value="name">Sort: Alphabetical</option>
        <option value="recent">Sort: Recently Added</option>
      </select>
    </label>
  );
}