import { CampusCover } from "../components/CampusGallery";
import { useEffect, useMemo, useState } from "react";
import PageShell from "../components/PageShell";
import Icon from "../components/Icon";
import { ReviewDialog, ReviewPreview } from "../components/CollegeReview";
import CardRowSkeleton from "../components/home/CardRowSkeleton";
import { Link } from "../lib/router";
import {
  getApprovedReviews,
  getColleges,
  type CollegeRecord,
  type ReviewRecord,
} from "../lib/dataAccess";
import CollegeLogo from "../components/CollegeLogo";
import { buildCollegeSearchIndex, searchColleges as rankColleges } from "../lib/collegeSearch";

const PAGE_SIZE = 12;

type CollegeSummary = {
  college: CollegeRecord;
  reviewCount: number;
  averageRating: number | null;
  latest: ReviewRecord | null;
};

export default function CollegeReviewsPage() {
  const [writing, setWriting] = useState(false);
  const [colleges, setColleges] = useState<CollegeRecord[]>([]);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getColleges(), getApprovedReviews(500)]).then(([collegesResult, reviewsResult]) => {
      if (cancelled) return;
      setColleges(collegesResult.data);
      setReviews(reviewsResult.data);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const summaries = useMemo<CollegeSummary[]>(() => {
    const byCollege = new Map<string, ReviewRecord[]>();
    for (const review of reviews) {
      const bucket = byCollege.get(review.collegeId) ?? [];
      bucket.push(review);
      byCollege.set(review.collegeId, bucket);
    }

    const rows = colleges.map((college) => {
      const collegeReviews = byCollege.get(college.id) ?? [];
      const total = collegeReviews.reduce((sum, review) => sum + review.rating, 0);
      return {
        college,
        reviewCount: collegeReviews.length,
        averageRating: collegeReviews.length ? Math.round((total / collegeReviews.length) * 10) / 10 : null,
        latest: collegeReviews[0] ?? null,
      };
    });

    return rows.sort((a, b) =>
      b.reviewCount - a.reviewCount || a.college.name.localeCompare(b.college.name)
    );
  }, [colleges, reviews]);

  const collegeIndex = useMemo(
    () => buildCollegeSearchIndex(summaries.map((row) => row.college)),
    [summaries]
  );

  const visibleColleges = useMemo(() => {
    const query = search.trim();
    if (!query) return summaries;
    // Relevance order: a student typing "SRCC" wants that row first, not the
    // row with the most reviews that happens to contain the letters.
    const bySlug = new Map(summaries.map((row) => [row.college.slug, row]));
    return rankColleges(collegeIndex, query, summaries.length)
      .map((match) => bySlug.get(match.college.slug))
      .filter((row): row is CollegeSummary => Boolean(row));
  }, [collegeIndex, search, summaries]);

  const pagedColleges = visibleColleges.slice(0, visibleCount);
  const remainingColleges = Math.max(0, visibleColleges.length - pagedColleges.length);

  return (
    <PageShell
      title="College Reviews · Hear From Students | JAVLIN"
      description="Read student reviews of courses, facilities and campus life."
      backgroundPreset="college"
    >
      <section className="reviews-heading">
        <div className="container-px">
          <h1 className="font-extrabold">
            College reviews
          </h1>
          <p className="text-sm">
            What students say about classes and campus life.
          </p>
          {!loading && (
            <p className="mt-3 text-xs font-bold uppercase tracking-widest text-ink-500">
              {colleges.length} colleges · {reviews.length} published review{reviews.length === 1 ? "" : "s"}
            </p>
          )}
        </div>
      </section>

      <section className="container-px reviews-directory">
        <div className="card p-3 sm:p-4">
          <label className="sr-only" htmlFor="review-college-search">
            Search college
          </label>
          <div className="review-controls">
            <input
              id="review-college-search"
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              className="field-input min-h-[44px] flex-1"
              placeholder="Search colleges"
            />
            <button type="button" className="btn-primary min-h-[44px] justify-center" onClick={() => setWriting(true)}>
              <Icon name="pen" /> Write a review
            </button>
          </div>
          <p className="mt-2 text-xs font-semibold text-ink-500" role="status">
            {loading
              ? "Loading colleges…"
              : `${pagedColleges.length} of ${visibleColleges.length} matches`}
          </p>
        </div>

        <div className="mt-4">
          <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-ink-900">
            Colleges
          </h2>
          {loading ? (
            <div className="mt-4">
              <CardRowSkeleton count={8} />
            </div>
          ) : visibleColleges.length === 0 ? (
            <div className="mt-4 card border-dashed p-10 text-center bg-white">
              <p className="text-base font-bold text-ink-900">No colleges match your search.</p>
              <p className="mt-1 text-sm text-ink-500">Try a shorter name, or browse every college.</p>
              <button className="btn-secondary mt-4 min-h-[44px]" onClick={() => { setSearch(""); setVisibleCount(PAGE_SIZE); }}>
                Clear search
              </button>
            </div>
          ) : (
            <>
            <div className="review-list">
              {pagedColleges.map(({college, latest, averageRating, reviewCount}) => (
                <Link key={college.id} className="review-listing"
                  href={college.slug ? `/explore/${college.slug}#reviews` : "/explore"}>
                  <div className="review-cover"><CampusCover college={college} /></div>
                  <div>
                    <div className="college-identity"><CollegeLogo college={college} size={32}/><h3>{college.name}</h3></div>
                    <p>{college.location || college.campus}</p>
                    {reviewCount ? (
                      <span className="review-metric"><Icon name="star"/> {averageRating} · {reviewCount} review{reviewCount === 1 ? "" : "s"}</span>
                    ) : <span className="review-be-first">Be the first to review</span>}
                  </div>
                  <Icon name="chevron-right"/>
                  {latest && <blockquote>“{latest.review}” <span>By {latest.name}</span></blockquote>}
                </Link>
              ))}
            </div>
            {remainingColleges > 0 && (
              <button
                type="button"
                onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                className="btn-secondary mt-6 min-h-[44px] w-full justify-center sm:w-auto"
              >
                Show more colleges ({remainingColleges})
              </button>
            )}
          </>
        )}
      </div>

        <div className="mt-5">
          <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-ink-900">
            Latest reviews
          </h2>
          <p className="mt-1 text-sm text-ink-500">
            Every review is written by a student and approved by a JAVLIN admin before it appears.
          </p>

          {loading ? (
            <div className="mt-4">
              <CardRowSkeleton count={4} />
            </div>
          ) : reviews.length === 0 ? (
            <div className="mt-4 card border-dashed p-10 text-center bg-white">
              <p className="text-base font-bold text-ink-900">No reviews yet.</p>
              <p className="mt-1 text-sm text-ink-500">Be the first to share your experience.</p>
              <button onClick={() => setWriting(true)} className="btn-primary mt-4 min-h-[44px] inline-flex">
                Submit a review
              </button>
            </div>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {reviews.slice(0, 8).map((review) => (
                <ReviewPreview key={review.id} review={review} />
              ))}
            </div>
          )}
        </div>
      </section>
      {writing && <ReviewDialog colleges={colleges} onClose={() => setWriting(false)} />}
    </PageShell>
  );
}
