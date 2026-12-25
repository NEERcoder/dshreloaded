import { useMemo, useState, type ReactNode } from "react";
import Icon from "../Icon";
import PackIcon from "../ui/Icon";
import { Link } from "../../lib/router";
import ConnectControl from "./ConnectControl";
import { resolveTier } from "../../lib/markTier";
import type { BadgeRecord } from "../../lib/badges";
import { EarnedBadgeChips } from "./EarnedBadges";
import { sanitizeExternalUrl } from "../../lib/urlSafety";
import {
  STUDENT_RECORD_CATEGORIES,
  type ConnectionRef,
  type StudentProfileRecord,
  type StudentRecord,
  type StudentRecordCategory,
} from "../../lib/dataAccess";

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  if (parts.length === 0 || !parts[0]) return "J";
  return parts.map((part) => part.charAt(0).toUpperCase()).join("");
}

const YEAR_LABELS: Record<number, string> = {
  1: "1st year",
  2: "2nd year",
  3: "3rd year",
  4: "4th year",
  5: "5th year",
};

export function yearLabel(year: number): string {
  return YEAR_LABELS[year] ?? (year ? `Year ${year}` : "");
}

/** Human labels for MARK record categories, in the order the data layer lists them. */
export const RECORD_CATEGORY_LABELS: Record<StudentRecordCategory, string> = {
  internship: "Internship",
  achievement: "Achievement",
  competition: "Competition",
  project: "Project",
  certification: "Certification",
  leadership: "Leadership",
  research: "Research",
  fellowship: "Fellowship",
  scholarship: "Scholarship",
  other: "Other",
};

export const RECORD_CATEGORY_ICONS: Record<StudentRecordCategory, string> = {
  internship: "briefcase",
  achievement: "trophy",
  competition: "target",
  project: "palette",
  certification: "award",
  leadership: "users",
  research: "flask",
  fellowship: "gift",
  scholarship: "wallet",
  other: "bookmark",
};

type StudentAvatarProps = {
  /** profiles.avatar_url — null when the student hasn't chosen a photo. */
  src: string | null;
  name: string;
  /** Size + type classes for the circle, e.g. "h-11 w-11 text-sm". */
  className?: string;
};

/** Photo when there is one, coloured initials otherwise. Never a placeholder service. */
export function StudentAvatar({ src, name, className = "h-11 w-11 text-sm" }: StudentAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (src && src !== failedSrc) {
    return (
      <img
        src={src}
        alt={name ? `${name}'s profile photo` : "Profile photo"}
        onError={() => setFailedSrc(src)}
        className={`shrink-0 rounded-full object-cover ${className}`}
      />
    );
  }

  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full bg-brand-blue-soft font-extrabold text-brand-blue ${className}`}
    >
      {initialsOf(name)}
    </span>
  );
}

/**
 * The student's real MARK level. `competitions` comes from get_javlin_levels —
 * thresholds are resolved in lib/markTier, never re-derived here.
 */
export function LevelBadge({ competitions, className = "" }: { competitions: number; className?: string }) {
  const tier = resolveTier(competitions);
  if (!tier.tierLabel) return null;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-blue-pale px-2 py-0.5 text-[11px] font-black uppercase tracking-wider text-brand-blue-dark ${className}`}
    >
      <PackIcon name="ranking" size={16} className="shrink-0" />
      {tier.tierLabel}
    </span>
  );
}

/**
 * The owner opted into public view. This says exactly that — it is not a claim
 * that JAVLIN knows who they are or has checked anything about them, so it never
 * says "verified" and never borrows the brand mark.
 */
export function PublicProfileMark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-ink-500 ${className}`}>
      <PackIcon name="profile" size={16} className="shrink-0" />
      Public profile
    </span>
  );
}

type StudentCardProps = {
  student: StudentProfileRecord;
  preview?: import("../../lib/dataAccess").StudentPreview;
  isSelf?: boolean;
  /** The viewer's relationship with this student, when they are signed in. */
  connection?: ConnectionRef;
  onChanged?: () => Promise<void>;
  /** Distinct competitions joined, from one batched getStudentLevels call. */
  competitions?: number;
  /** Earned active badges for this student; empty or omitted renders nothing. */
  badges?: readonly BadgeRecord[];
};

export function StudentCardSkeleton() {
  return (
    <div className="card p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <div className="h-11 w-11 shrink-0 animate-pulse rounded-full bg-surface-soft" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="h-3.5 w-2/3 animate-pulse rounded bg-surface-soft" />
          <div className="h-3 w-1/2 animate-pulse rounded bg-surface-soft" />
        </div>
      </div>
      <div className="mt-4 h-3 w-3/4 animate-pulse rounded bg-surface-soft" />
      <div className="mt-2 h-3 w-1/3 animate-pulse rounded bg-surface-soft" />
    </div>
  );
}

export default function StudentCard({ student, preview, isSelf, connection, onChanged, competitions = 0, badges = [] }: StudentCardProps) {
  const href = `/circle/${student.userId}`;
  const education = [student.course, yearLabel(student.yearOfStudy)].filter(Boolean).join(" · ");

  return (
    <article className="circle-person folio-card">
      <Link className="folio-mini" href={href}>
        <StudentAvatar src={student.avatarUrl} name={student.fullName} className="circle-person__avatar" />
        <div className="min-w-0">
          <h3>{student.fullName}{isSelf && <span> · You</span>}</h3>
          <p>{student.headline?.trim() || education || student.collegeName}</p>
        </div>
        <Icon name="arrow-up-right" />
      </Link>
      <div className="folio-preview">
        <div className="folio-school">
          <Icon name="building"/>
          <div>
            <strong>{student.collegeName || "College not listed"}</strong>
            <p>{[student.headline?.trim() && education, student.graduationYear && "Class of " + student.graduationYear].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
        {!!preview?.skills.length && <ul>{preview.skills.map((skill,i)=><li key={i}>{skill}</li>)}</ul>}
        {preview?.role && <div><Icon name="briefcase"/><span>{preview.role}</span></div>}
        {preview?.achievement && <div><Icon name="trophy"/><span>{preview.achievement}</span></div>}
        <EarnedBadgeChips badges={badges} />
      </div>
      <div className="circle-person__footer">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Link href={href}>View profile <Icon name="arrow" className="h-3.5 w-3.5" /></Link>
          <LevelBadge competitions={competitions} />
        </div>
        {!isSelf && (onChanged ? (
          <ConnectControl peerUserId={student.userId} connection={connection ?? null}
            onChanged={onChanged} variant="compact" />
        ) : (
          <Link className="connect-action" aria-label={`Sign in to connect with ${student.fullName}`}
            href={`/login?next=${encodeURIComponent(href)}`}>
            <Icon name="users" className="h-4 w-4" /> Connect
          </Link>
        ))}
      </div>
    </article>
  );
}

type StudentRecordListProps = {
  records: StudentRecord[];
  /** Owner view: RLS also returns private rows there, so label them. */
  showPrivacyFlag?: boolean;
  /** Owner-only affordances (edit / delete) rendered under each row. */
  renderActions?: (record: StudentRecord) => ReactNode;
};

/** Public records of a public profile for visitors; everything for the owner. */
export function StudentRecordList({ records, showPrivacyFlag = false, renderActions }: StudentRecordListProps) {
  const groups = useMemo(() => {
    const byCategory = new Map<StudentRecordCategory, StudentRecord[]>();
    records.forEach((record) => {
      const bucket = byCategory.get(record.category);
      if (bucket) bucket.push(record);
      else byCategory.set(record.category, [record]);
    });
    return STUDENT_RECORD_CATEGORIES.filter((category) => byCategory.has(category)).map((category) => ({
      category,
      items: byCategory.get(category) ?? [],
    }));
  }, [records]);

  return (
    <div className="space-y-6">
      {groups.map((group) => (
        <div key={group.category}>
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-brand-blue-pale text-brand-blue-dark">
              <Icon name={RECORD_CATEGORY_ICONS[group.category]} className="h-3.5 w-3.5" />
            </span>
            <p className="text-[11px] font-black uppercase tracking-widest text-ink-500">
              {RECORD_CATEGORY_LABELS[group.category]}
            </p>
          </div>
          <ul className="mt-2.5 space-y-3">
            {group.items.map((record) => {
              const safeProof = sanitizeExternalUrl(record.proofUrl);
              return (
              <li key={record.id} className="card bg-surface-soft/60 p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h4 className="card-title min-w-0 break-words text-ink-900">{record.title}</h4>
                  {record.year ? <span className="shrink-0 text-[11px] font-bold text-ink-500">{record.year}</span> : null}
                </div>
                {record.organization && (
                  <p className="mt-0.5 text-xs font-semibold text-ink-600">{record.organization}</p>
                )}
                {record.description && (
                  <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-ink-500">{record.description}</p>
                )}
                {(showPrivacyFlag || safeProof) && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-3">
                    {showPrivacyFlag && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          record.isPublic
                            ? "bg-brand-blue-pale text-brand-blue-dark"
                            : "bg-surface-border text-ink-500"
                        }`}
                      >
                        {record.isPublic ? "Public" : "Private"}
                      </span>
                    )}
                    {safeProof && (
                      <a
                        href={safeProof}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-brand-blue hover:text-brand-blue-dark"
                      >
                        Proof
                        <Icon name="external" className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                )}
                {renderActions && <div className="mt-3 flex flex-wrap items-center gap-2">{renderActions(record)}</div>}
              </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
