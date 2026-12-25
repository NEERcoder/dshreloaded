import { useEffect, useState } from "react";
import Icon from "../components/Icon";
import StarRating from "../components/StarRating";
import PageShell from "../components/PageShell";
import { ReviewDialog, ReviewPreview } from "../components/CollegeReview";
import ListingBenefit from "../components/opportunities/ListingBenefit";
import OrganizationMark from "../components/OrganizationMark";
import { listingFacts } from "../lib/opportunityFacts";
import DeadlineProgress from "../components/DeadlineProgress";
import { SkeletonCollegePage } from "../components/Skeleton";
import { Link } from "../lib/router";
import {
  getCollegeBySlug,
  getMentorsByCollege,
  getOpportunities,
  getReviewsByCollege,
  getVideosByCollege,
  type CollegeRecord,
  type MentorRecord,
  type OpportunityRecord,
  type ReviewRecord,
  type VideoRecord,
} from "../lib/dataAccess";
import { isSupabaseConfigured } from "../lib/supabase";
import { opportunityHref } from "../lib/opportunityRoute";
import { sanitizeExternalUrl, sanitizeYouTubeUrl, getYouTubeThumbnailUrl } from "../lib/urlSafety";
import { modeOf } from "../lib/applications/mode";

const videoLabels: Record<string, string> = {
  college_review: "College Review",
  campus_tour: "Campus Tour",
  student_interview: "Student Interview",
  podcast: "Podcast",
  cuet_guidance: "CUET Guidance",
  campus_story: "Campus Story",
};

const sectionTabs = [
  { id: "reviews", label: "Reviews", icon: "star" },
  { id: "overview", label: "Overview", icon: "building" },
  { id: "courses", label: "Courses", icon: "book" },
  { id: "related-opps", label: "Opportunities", icon: "briefcase" },
  { id: "videos", label: "Videos", icon: "play" },
  { id: "mentors-section", label: "Mentors", icon: "users" },
];

export default function CollegePage({ slug }: { slug: string }) {
  const [college, setCollege] = useState<CollegeRecord | null>(null);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [mentors, setMentors] = useState<MentorRecord[]>([]);
  const [opportunities, setOpportunities] = useState<OpportunityRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getCollegeBySlug(slug).then(async (collegeResult) => {
      if (cancelled) return;
      setCollege(collegeResult.data);
      if (collegeResult.error || !collegeResult.data) {
        setError(collegeResult.error);
        setLoading(false);
        return;
      }
      const [reviewResult, videoResult, mentorResult, opportunityResult] = await Promise.all([
        getReviewsByCollege(collegeResult.data.id),
        getVideosByCollege(collegeResult.data.id),
        getMentorsByCollege(collegeResult.data.name),
        getOpportunities(),
      ]);
      if (cancelled) return;
      setReviews(reviewResult.data);
      setVideos(videoResult.data);
      setMentors(mentorResult.data);
      setOpportunities(opportunityResult.data);
      setError(reviewResult.error || videoResult.error || mentorResult.error || opportunityResult.error);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [slug]);
  
  const [activeTab, setActiveTab] = useState("reviews");
  const [writing, setWriting] = useState(false);
  const [limit, setLimit] = useState(4);
  useEffect(() => {
    function syncSection() {
      const section = window.location.hash.slice(1);
      setActiveTab(sectionTabs.some((tab) => tab.id === section) ? section : "reviews");
      setWriting(section === "write-review");
    }
    syncSection();
    window.addEventListener("hashchange", syncSection);
    return () => window.removeEventListener("hashchange", syncSection);
  }, [slug]);

  if (loading) {
    return (
      <PageShell title="Loading college profile | JAVLIN">
        <SkeletonCollegePage />
      </PageShell>
    );
  }

  if (!college) {
    return (
      <PageShell title="College profile coming soon | JAVLIN" backgroundPreset="college">
        <section className="container-px py-12 sm:py-16">
          <Link href="/explore" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-blue hover:underline">
            <Icon name="arrow-left" className="h-4 w-4" /> Back to College Directory
          </Link>
          <div className="mt-8 max-w-2xl">
            <p className="eyebrow">COLLEGE PROFILE</p>
            <h1 className="page-title font-display mt-3">
              This college profile is coming soon.
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-ink-500">
              {error ||
                (isSupabaseConfigured
                  ? "There is no published record for this college yet."
                  : "The college directory is ready, but its verified data has not been connected yet.")}
            </p>
            <Link href="/explore" className="btn-secondary mt-8">
              Explore the directory <Icon name="arrow" className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </PageShell>
    );
  }

  const categories = college.academicAreas.length ? college.academicAreas.join(" · ") : "";
  const collegeTerms = [college.name, ...college.courses, ...college.academicAreas]
    .filter(Boolean)
    .map((term) => term.toLowerCase());
  const relatedOpportunities = opportunities.filter((item) => {
    const searchable = [
      item.title,
      item.organization,
      item.description,
      item.field || "",
      ...item.eligibleCourses,
    ]
      .join(" ")
      .toLowerCase();
    return collegeTerms.some((term) => term.length > 2 && searchable.includes(term));
  });

  const avgRating = reviews.length
    ? (reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length).toFixed(1)
    : null;

  return (
    <PageShell
      title={`${college.name} | JAVLIN`}
      description={`Explore ${college.name} — courses, reviews, student experiences and opportunities on JAVLIN.`}
      backgroundPreset="college"
    >
      <div className="campus">
        <Link href="/explore" className="campus__back">
          <Icon name="arrow-left" className="h-4 w-4" /> College directory
        </Link>
        <header className="campus__hero">
          <div className="campus__photo">
            {college.heroImageUrl ? <img src={college.heroImageUrl} alt={college.name} /> : (
              <svg viewBox="0 0 300 160" aria-hidden="true" fill="none">
                <circle cx="183" cy="69" r="62" fill="#ffa245" />
                <g stroke="#93c8ff" strokeWidth="2" fill="#153e88">
                  <path d="M5 158V86h290v72M5 94h290M5 146h290M18 158V71h48v87M234 158V71h48v87" />
                  <path d="M13 71l29-28 29 28zM229 71l29-28 29 28zM91 158V75h118v83M80 75l70-42 70 42z" />
                  <path d="M103 158V87h94v71M150 34V9l25 7-25 7" />
                  <circle cx="150" cy="58" r="7" fill="#e5f1ff" />
                  {[26,48,108,132,156,180,242,264].map((x) =>
                    <path key={x} d={`M${x} 145v-34a6 6 0 0 1 12 0v34Z`} fill="#76baff" />)}
                </g>
              </svg>
            )}
          </div>
          <div className="campus__identity">
            <div className="campus__meta">{[college.location?.includes(college.campus) ? null : college.campus, college.location, college.type].filter(Boolean).join(" · ") || "University of Delhi"}</div>
            <h1>{college.name}</h1>
            <div className="campus__actions">
              <button onClick={() => setWriting(true)}><Icon name="pen" /> Write a review</button>
              <Link href={`/circle?college=${encodeURIComponent(college.name)}`}><Icon name="users" /> Meet students</Link>
            </div>
          </div>
        </header>
        <nav className="campus__nav" aria-label="College sections">
          {sectionTabs.map((tab) => (
            <button key={tab.id} type="button" aria-pressed={activeTab === tab.id} aria-controls="college-content"
              onClick={() => {
                setActiveTab(tab.id);
                window.history.replaceState(null, "", "#" + tab.id);
              }}>
              <Icon name={tab.icon} /> {tab.label}
            </button>
          ))}
        </nav>
        {error && <p role="alert" className="mb-3 text-sm text-red-800">Some college information could not be loaded.</p>}
        <section id="college-content" aria-label={sectionTabs.find((t) => t.id === activeTab)?.label}>
          {activeTab === "reviews" && (
            <div className="campus__reviews">
              <aside className="campus__rating">
                <h2>Student reviews</h2>
                {avgRating ? (
                  <div className="campus__score">
                    <div>
                      <strong>{avgRating}</strong> / 5
                      <StarRating value={Number(avgRating)} className="review-stars" />
                      <p>{reviews.length} {reviews.length === 1 ? "review" : "reviews"}</p>
                    </div>
                    <div>
                      {[5,4,3,2,1].map((value) => {
                        const count = reviews.filter((r) => r.rating === value).length;
                        return <div key={value} className="campus__bar">{value}
                          <progress value={count} max={reviews.length} aria-label={`${value} stars`} /> {count}
                        </div>;
                      })}
                    </div>
                  </div>
                ) : <p>No ratings yet</p>}
              </aside>
              <div className="grid min-w-0 gap-2">
                {reviews.length ? reviews.slice(0, limit).map((review) =>
                  <ReviewPreview key={review.id} review={review} />
                ) : <div className="campus__empty">
                  <h2>Be the first to review {college.name}</h2>
                  <p>What should incoming students know about classes or campus life?</p>
                  <button className="campus__link" onClick={() => setWriting(true)}>Share your experience →</button>
                </div>}
                {reviews.length > limit && <button className="campus__link" onClick={() => setLimit(limit + 6)}>
                  Show more reviews ({reviews.length - limit})
                </button>}
              </div>
            </div>
          )}
          {activeTab === "overview" && <article className="campus__block">
            <h2>About the college</h2>
            <p>{college.about || "A verified overview is not available yet."}</p>
            <dl>
              {[["Campus", college.campus], ["Location", college.location], ["College type", college.type], ["Academic areas", categories]]
                .filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
          </article>}
          {activeTab === "courses" && <div className="campus__block">
            <h2>Courses</h2>
            {college.courses.length ? <ul className="campus__courses">
              {college.courses.map((course) => <li key={course}>{course}</li>)}
            </ul> : <p>Course information hasn’t been published yet.</p>}
          </div>}
          {activeTab === "related-opps" && (relatedOpportunities.length ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {relatedOpportunities.map((item) => <CollegeOpportunityCard item={item} key={item.id} />)}
            </div>
          ) : <div className="campus__empty">
            <p>No open listings match this college or its courses yet.</p>
            <Link className="campus__link" href="/field">Browse opportunities →</Link>
          </div>)}
          {activeTab === "videos" && <div className="campus__block">
            <h2>Campus videos</h2>
            {videos.length ? <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {videos.map((video) => {
                const url = sanitizeYouTubeUrl(video.youtubeUrl) || sanitizeExternalUrl(video.youtubeUrl);
                const thumb = getYouTubeThumbnailUrl(video.youtubeUrl, video.thumbnail);
                return <a key={video.id} href={url} target="_blank" rel="noopener noreferrer" className="grid content-start gap-1">
                  {thumb && <img className="aspect-video w-full rounded-xl object-cover" src={thumb} alt="" loading="lazy" />}
                  <small>{videoLabels[video.category] || video.category} {video.duration}</small>
                  <strong>{video.title}</strong>
                  {video.description && <p className="line-clamp-2">{video.description}</p>}
                </a>;
              })}
            </div> : <p>No videos for this college yet.</p>}
            <Link href="/college-videos" className="campus__link">All College Videos →</Link>
          </div>}
          {activeTab === "mentors-section" && (mentors.length ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {mentors.map((mentor) => (
                <article key={mentor.id} className="campus__block">
                  <div className="flex items-center gap-3">
                    {mentor.photoUrl && <img src={mentor.photoUrl} alt="" className="h-11 w-11 rounded-full object-cover" />}
                    <div><h2>{mentor.name}</h2><p>{[mentor.role, mentor.course].filter(Boolean).join(" · ")}</p></div>
                  </div>
                  <p>{mentor.bio}</p>
                  <Link className="campus__link" href={"/mentors?q=" + encodeURIComponent(mentor.name)}>View mentor →</Link>
                  {mentor.expertise && <p>{mentor.expertise}</p>}
                </article>
              ))}
            </div>
          ) : <div className="campus__empty">
            <p>There are no mentors listed for this college yet.</p>
            <Link className="campus__link" href="/mentors">Meet Mentors →</Link>
            <Link className="campus__link" href={`/circle?college=${encodeURIComponent(college.name)}`}>Find students on Circle →</Link>
          </div>)}
        </section>
        {writing && <ReviewDialog college={college} onClose={() => {
          setWriting(false);
          if (window.location.hash === "#write-review") window.history.replaceState(null, "", "#reviews");
        }} />}
      </div>
    </PageShell>
  );
}

function CollegeOpportunityCard({ item }: { item: OpportunityRecord }) {
  // Internal-mode internships must not expose an old external application URL.
  const javlinApply = item.category === "internship" && modeOf(item.applicationMode) === "javlin";
  const safeAppUrl = javlinApply ? undefined : sanitizeExternalUrl(item.applicationUrl);
  return (
    <article
      data-cursor="view"
      className="card card-hover p-4 flex flex-col justify-between"
    >
      <Link href={opportunityHref(item.id)} className="group block" aria-label={`View ${item.title} on JAVLIN`}>
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-md bg-brand-blue-soft px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-brand-blue">
            {item.category}
          </span>
          {item.featured && (
            <span className="rounded-full bg-brand-red-soft px-2.5 py-0.5 text-[11px] font-bold text-brand-red-ink">
              Featured
            </span>
          )}
        </div>
        <h3 className="mt-3 font-bold text-lg text-ink-900 leading-snug transition-colors group-hover:text-brand-blue">
          {item.title}
        </h3>
        <p className="my-2 flex items-center gap-2 text-sm font-semibold text-ink-600">
          <OrganizationMark name={item.organization} logo={item.organizationLogoUrl} /> {item.organization}
        </p>
        <ListingBenefit fact={listingFacts(item).find((f) => f.key === "prize" ||
          (f.key === "stipend" && item.category === "internship"))} />
        <p className="mt-3 text-sm leading-relaxed text-ink-500 line-clamp-2">{item.description}</p>
        <div className="mt-4 flex flex-wrap gap-3 text-xs text-ink-500">
          {item.field && <span>{item.field}</span>}
          {item.mode && <span className="font-semibold text-ink-600">{item.mode}</span>}
        </div>
      </Link>

      <div className="mt-3 pt-3 border-t border-surface-border">
        <DeadlineProgress deadline={item.deadline} deadlineAt={item.deadlineAt} createdAt={item.createdAt} />
        {safeAppUrl ? (
          <a
            href={safeAppUrl}
            target="_blank"
            rel="noreferrer"
            className="btn-outline-blue mt-4 w-full justify-center"
          >
            Apply on Official Site <Icon name="external" className="h-4 w-4" />
          </a>
        ) : javlinApply ? (
          <Link
            href={`/apply/${item.id}`}
            className="btn-primary mt-4 w-full justify-center"
          >
            Apply with JAVLIN <Icon name="arrow" className="h-4 w-4" />
          </Link>
        ) : (
          <Link
            href={opportunityHref(item.id)}
            className="btn-ghost mt-4 w-full justify-center"
          >
            View Full Details <Icon name="arrow" className="h-4 w-4" />
          </Link>
        )}
      </div>
    </article>
  );
}
