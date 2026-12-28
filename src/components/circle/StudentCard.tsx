import { useMemo, useState, type ReactNode } from "react";
import Icon from "../Icon";
import PackIcon from "../ui/Icon";
import { Link } from "../../lib/router";
import ConnectControl from "./ConnectControl";
import { resolveTier } from "../../lib/markTier";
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
        src={src} loading="eager"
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

type StudentCardProps = {
  student: StudentProfileRecord;
  isSelf?: boolean;
  connection?: ConnectionRef;
  onChanged?: () => Promise<void>;
};

export function StudentCardSkeleton() {
  return <div className="person-loading" aria-hidden="true"><span /><span /></div>;
}

export default function StudentCard({ student, isSelf, connection, onChanged }: StudentCardProps) {
  const href = "/circle/"+student.userId;
  const headline = student.headline?.trim() || student.course || student.collegeName;
  return <article className="person-row">
    <Link className="person-link" href={href} aria-label={"View profile of "+student.fullName}>
      <StudentAvatar src={student.avatarUrl} name={student.fullName} className="person-face" />
      <div>
        <h3>{student.fullName}{isSelf && <span> · You</span>}</h3>
        {headline && <p>{headline}</p>}
      </div>
    </Link>
    {!isSelf && <div className="person-connect">
      {onChanged ? <ConnectControl peerUserId={student.userId} connection={connection ?? null}
        onChanged={onChanged} variant="compact" /> :
        <Link className="connect-action" aria-label={"Sign in to connect with "+student.fullName}
          href={"/login?next="+encodeURIComponent(href)}>
          <Icon name="plus"/> Connect
        </Link>}
    </div>}
  </article>;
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
