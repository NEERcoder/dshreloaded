import { useEffect, useState } from "react";
import { Link } from "../../lib/router";
import Icon from "../Icon";
import { getPulsePosts, type PulsePostRecord } from "../../lib/dataAccess";

function postedDate(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export default function HomePulsePreview() {
  const [posts, setPosts] = useState<PulsePostRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getPulsePosts(4)
      .then((result) => {
        if (cancelled) return;
        if (result.error) setError("Pulse posts couldn't be loaded. Please try again.");
        else setPosts(result.data ?? []);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setError("Pulse posts couldn't be loaded. Please try again.");
        setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  return (
    <section className="home-overview__section home-overview__pulse" aria-labelledby="home-pulse">
      <div className="home-overview__section-heading">
        <h2 id="home-pulse" className="pulse-name">Pulse</h2>
        <Link href="/pulse">Campus news <Icon name="arrow" className="h-3.5 w-3.5" /></Link>
      </div>

      {loading ? (
        <div className="home-overview__pulse-skeleton" aria-busy="true">
          <span className="skeleton-shimmer" />
          <span className="skeleton-shimmer" />
          <span className="skeleton-shimmer" />
        </div>
      ) : error ? (
        <p role="alert" className="home-overview__error">{error}</p>
      ) : posts.length === 0 ? (
        <div className="home-overview__empty">
          <p>No campus updates have been published yet.</p>
          <Link href="/pulse" className="pulse-name">Visit Pulse</Link>
        </div>
      ) : (
        <div className="pulse-strip">
          {posts.map(post => <Link key={post.id} href={"/pulse?post="+encodeURIComponent(post.id)}>
            {post.imageUrl ? <img src={post.imageUrl} alt="" loading="lazy"/> : <Icon name="newspaper"/>}
            <span>{post.title}</span><small>{postedDate(post.publishedAt??post.createdAt)}</small>
          </Link>)}
        </div>
      )}
    </section>
  );
}
