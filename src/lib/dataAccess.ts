import { cue } from "./feedback";
import { displayTeamCode, teamCodeForLookup } from "./teamCode";
import { validateCompanyUrl } from "./applications/mode";
import { supabase, isSupabaseConfigured } from "./supabase";
import { sanitizeExternalUrl } from "./urlSafety";
import { deadlineInstant } from "./deadline";
import {
  buildCollegeSearchIndex,
  searchColleges as scoreCollegeIndex,
  type CollegeSearchIndex,
} from "./collegeSearch";
import {
  LocalProvider,
  type CollegeRecord,
  type ReviewRecord,
  type MentorRecord,
  type VideoRecord,
  type TeamMemberRecord,
  type TeamRoleRecord,
  type OpportunityRecord,
  type OpportunityInput,
  type CompetitionRound,
  type PosterCrop,
} from "./localProvider";

import {
  assembleConnections,
  buildConnectionMap,
  mapConnectionRow,
  peerUserIdOf,
  stateOf,
  summarise,
  type ConnectionItem,
  type ConnectionRef,
  type ConnectionRow,
  type ConnectionSummary,
} from "./connections";

import {
  assembleNotifications,
  mapNotificationRow,
  type NotificationRecord,
  type NotificationRow,
  type NotificationType,
} from "./notifications";

import { requestPushDelivery } from "./pushNotifications";

export type {
  CollegeRecord,
  ReviewRecord,
  MentorRecord,
  VideoRecord,
  TeamMemberRecord,
  TeamRoleRecord,
  OpportunityRecord,
  OpportunityInput,
  ConnectionRef,
  ConnectionItem,
  ConnectionSummary,
  NotificationRecord,
  NotificationType,
};

export type DataResult<T> = { data: T; error: string | null; configured: boolean };

// ==========================================
// STUDENT PROFILES
// ==========================================
// public.profiles already exists in production with RLS enforcing
// user_id = auth.uid() ownership. This client never reads/writes user_id
// from caller input — it is always taken from the authenticated session.
export type ProfileRecord = {
  id: string;
  userId: string;
  fullName: string;
  collegeId: string;
  course: string;
  yearOfStudy: number;
  graduationYear: number;
  gender: string;
  /** Optional owner-authored public headline (max 60 words, enforced in the app). */
  headline: string | null;
  /** Mirrors public.profiles.is_public — owner-controlled visitor visibility. */
  isPublic: boolean;
  avatarUrl: string | null;
  /** Bare Instagram handle, no @ and no URL. Public on the profile. */
  instagramHandle: string | null;
  /**
   * Private. Lives in public.profile_contacts, never in a public projection,
   * and is only surfaced to students who share a team (migration 011).
   */
  phone: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ProfileInput = {
  fullName: string;
  collegeId: string;
  course: string;
  yearOfStudy: number;
  graduationYear: number;
  gender: string;
  /** Optional. Collected at signup, never verified — no OTP anywhere. */
  phone?: string | null;
  /** Optional bare handle. Anything that looks like a URL is rejected. */
  instagramHandle?: string | null;
  /** Optional public headline, max 60 words (enforced in the app). */
  headline?: string | null;
};

const INSTAGRAM_HANDLE_RE = /^[A-Za-z0-9._]{1,30}$/;

/**
 * Accepts "neer_singh", "@neer_singh" or an accidental paste of the full
 * profile URL, and returns the bare handle — or null when the value is not a
 * handle at all, so the caller can show one clear message instead of storing
 * something that renders as a broken link.
 */
export function normalizeInstagramHandle(raw: string | null | undefined): string | null {
  const value = String(raw ?? "").trim().replace(/^@+/, "").replace(/\s+/g, "");
  if (!value) return null;
  if (/instagram\.com/i.test(value) || value.includes("/")) return null;
  return INSTAGRAM_HANDLE_RE.test(value) ? value : null;
}

/** The link a handle turns into. Never stored — built on the way out. */
export function instagramProfileUrl(handle: string | null | undefined): string | null {
  const clean = normalizeInstagramHandle(handle);
  return clean ? `https://instagram.com/${clean}` : null;
}

/**
 * Keeps digits and the few separators an Indian mobile number is written with,
 * so "+91 98765 43210" and "9876543210" both store cleanly. Deliberately lax:
 * the number is collected, not verified.
 */
export function normalizePhoneNumber(raw: string | null | undefined): string | null {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  const cleaned = value.replace(/[^\d+()\-\s]/g, "").replace(/\s+/g, " ").trim();
  if (cleaned.replace(/\D/g, "").length < 6 || cleaned.length > 20) return null;
  return cleaned;
}

/** Collapses repeated whitespace and trims a headline; blank becomes null. */
export function normalizeHeadline(raw: string | null | undefined): string | null {
  const collapsed = String(raw ?? "").replace(/\s+/g, " ").trim();
  return collapsed || null;
}

/** Word count for the 60-word headline limit and the live editor counter. */
export function countHeadlineWords(text: string | null | undefined): number {
  const trimmed = String(text ?? "").trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export const MAX_HEADLINE_WORDS = 60;
// Backstop that comfortably fits an ordinary 60-word headline (60 words at
// ~12 characters each plus spaces is well under this) while bounding storage
// and abuse. The semantic limit is the 60-word rule enforced here and in the UI.
export const MAX_HEADLINE_CHARS = 1000;

/**
 * Normalizes and validates a headline against the same limits the UI uses, so
 * no caller can bypass them. Returns an error message, or null when the value
 * is acceptable (an empty/whitespace-only headline is valid and stores as null).
 */
export function validateHeadline(raw: string | null | undefined): string | null {
  const collapsed = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!collapsed) return null;
  if (collapsed.split(/\s+/).length > MAX_HEADLINE_WORDS) {
    return `Headline must be ${MAX_HEADLINE_WORDS} words or fewer.`;
  }
  if (collapsed.length > MAX_HEADLINE_CHARS) {
    return `Headline must be ${MAX_HEADLINE_CHARS} characters or fewer.`;
  }
  return null;
}

/** A CIRCLE directory entry — the discovery-safe projection of public.profiles. */
export type StudentProfileRecord = {
  userId: string;
  fullName: string;
  collegeId: string;
  collegeName: string;
  course: string;
  yearOfStudy: number;
  graduationYear: number;
  /** Owner-uploaded image, or null when the student has not chosen one. */
  avatarUrl: string | null;
  /** Whether the owner has let anonymous visitors read this profile. */
  isPublic: boolean;
  /** Optional owner-authored public headline. */
  headline: string | null;
  /** Bare handle, public by design. Phone number is never part of this view. */
  instagramHandle: string | null;
};

const localSuccess = <T>(data: T): DataResult<T> => ({
  data,
  error: null,
  configured: false,
});

const remoteSuccess = <T>(data: T): DataResult<T> => ({
  data,
  error: null,
  configured: true,
});

const failure = <T>(data: T, error: unknown): DataResult<T> => ({
  data,
  error:
    error instanceof Error
      ? error.message
      : typeof error === "object" && error !== null && "message" in error && typeof (error as { message: unknown }).message === "string"
      ? (error as { message: string }).message
      : "Unable to complete this request.",
  configured: isSupabaseConfigured,
});

// Row mapping helpers for Supabase
const mapCollege = (row: Record<string, unknown>): CollegeRecord => ({
  id: String(row.id),
  slug: String(row.slug),
  name: String(row.name),
  campus: String(row.campus ?? ""),
  location: String(row.location ?? ""),
  academicAreas: Array.isArray(row.categories) ? row.categories.map(String) : [],
  type: String(row.college_type ?? ""),
  courses: Array.isArray(row.popular_courses) ? row.popular_courses.map(String) : [],
  about: row.short_description ? String(row.short_description) : null,
  heroImageUrl: row.hero_image_url ? String(row.hero_image_url) : null,
  createdAt: String(row.created_at ?? ""),
});

const mapReview = (row: Record<string, unknown>): ReviewRecord => ({
  id: String(row.id),
  collegeId: String(row.college_id),
  collegeName: row.college_name ? String(row.college_name) : undefined,
  name: String(row.name),
  rating: Number(row.rating),
  review: String(row.review),
  status: (row.status as ReviewRecord["status"]) ?? "pending",
  createdAt: String(row.created_at),
  updatedAt: row.updated_at ? String(row.updated_at) : undefined,
});

const mapTeamMember = (row: Record<string, unknown>): TeamMemberRecord => ({
  id: String(row.id),
  name: String(row.name),
  photoUrl: row.photo_url ? String(row.photo_url) : null,
  role: row.role ? String(row.role) : null,
  college: row.college ? String(row.college) : null,
  course: row.course ? String(row.course) : null,
  shortBio: row.short_bio ? String(row.short_bio) : null,
  linkedinUrl: row.linkedin_url ? String(row.linkedin_url) : null,
});

const mapTeamRole = (row: Record<string, unknown>): TeamRoleRecord => ({
  id: String(row.id),
  title: String(row.title),
  slug: String(row.slug),
  shortDescription: String(row.short_description ?? ""),
  fullDescription: String(row.full_description ?? ""),
  responsibilities: Array.isArray(row.responsibilities) ? row.responsibilities.map(String) : [],
  requirements: Array.isArray(row.requirements) ? row.requirements.map(String) : [],
  benefits: Array.isArray(row.benefits) ? row.benefits.map(String) : [],
  workMode: row.work_mode ? String(row.work_mode) : null,
  duration: row.duration ? String(row.duration) : null,
  googleFormUrl: row.google_form_url ? String(row.google_form_url) : null,
  isOpen: Boolean(row.is_open),
});

const mapMentor = (row: Record<string, unknown>): MentorRecord => ({
  id: String(row.id),
  name: String(row.name),
  photoUrl: row.photo_url ? String(row.photo_url) : null,
  college: row.college ? String(row.college) : null,
  course: row.course ? String(row.course) : null,
  year: row.year ? String(row.year) : null,
  bio: row.bio ? String(row.bio) : null,
  role: row.designation ? String(row.designation) : null,
  expertise: row.expertise ? String(row.expertise) : null,
  profileUrl: row.profile_url ? String(row.profile_url) : null,
  contactUrl: row.contact_url ? String(row.contact_url) : null,
  active: row.active !== undefined ? Boolean(row.active) : true,
  sortOrder: Number(row.sort_order ?? 0),
  createdAt: row.created_at ? String(row.created_at) : undefined,
  updatedAt: row.updated_at ? String(row.updated_at) : undefined,
});

const mapVideo = (row: Record<string, unknown>): VideoRecord => ({
  collegePhoto: (row.colleges as { hero_image_url?: string } | null)?.hero_image_url || null,
  id: String(row.id),
  title: String(row.title),
  youtubeUrl: row.youtube_url ? String(row.youtube_url) : null,
  thumbnail: row.thumbnail_url ? String(row.thumbnail_url) : null,
  category: String(row.category),
  collegeId: row.college_id ? String(row.college_id) : null,
  college: (row.colleges as { name?: string } | null)?.name || null,
  description: row.description ? String(row.description) : null,
  duration: row.duration ? String(row.duration) : null,
  featured: Boolean(row.featured),
  active: row.active !== undefined ? Boolean(row.active) : true,
  sortOrder: Number(row.sort_order ?? 0),
  publishedAt: row.published_at ? String(row.published_at) : null,
  createdAt: row.created_at ? String(row.created_at) : undefined,
  updatedAt: row.updated_at ? String(row.updated_at) : undefined,
});

/** IST is a fixed +05:30; kept here so the deadline derivation reads clearly. */
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** A crop arriving from Postgres is jsonb, so its shape is not guaranteed. */
function isPosterCrop(value: unknown): value is PosterCrop {
  if (typeof value !== "object" || value === null) return false;
  const crop = value as Record<string, unknown>;
  if (typeof crop.x !== "number" || typeof crop.y !== "number" || typeof crop.zoom !== "number") {
    return false;
  }
  // `ar` was introduced after the first crops were saved, so its absence is
  // valid and simply means the card falls back to a plain cover crop.
  return crop.ar === undefined || crop.ar === null || typeof crop.ar === "number";
}

const mapOpportunity = (row: Record<string, unknown>): OpportunityRecord => ({
  id: String(row.id),
  title: String(row.title),
  organization: String(row.organization),
  organizationLogoUrl: row.organization_logo_url ? String(row.organization_logo_url) : null,
  category: row.category as OpportunityRecord["category"],
  description: String(row.description ?? ""),
  eligibility: row.eligibility ? String(row.eligibility) : null,
  field: row.field ? String(row.field) : null,
  eligibleCourses: Array.isArray(row.eligible_courses) ? row.eligible_courses.map(String) : [],
  location: row.location ? String(row.location) : null,
  mode: row.mode ? String(row.mode) : null,
  stipend: row.stipend ? String(row.stipend) : null,
  duration: row.duration ? String(row.duration) : null,
  deadline: row.deadline ? String(row.deadline) : null,
  applicationUrl: row.application_url ? String(row.application_url) : null,
  // Migration 034. A project without it simply has no column: everything is external.
  applicationMode: row.application_mode === "javlin" ? "javlin" : "external",
  imageUrl: row.image_url ? String(row.image_url) : null,
  status: (row.status as OpportunityRecord["status"]) ?? "draft",
  featured: Boolean(row.featured),
  teamFormationEnabled: Boolean(row.team_formation_enabled),
  minTeamSize: row.min_team_size != null ? Number(row.min_team_size) : null,
  maxTeamSize: row.max_team_size != null ? Number(row.max_team_size) : null,
  createdAt: String(row.created_at),
  updatedAt: String(row.updated_at),
  // Migration 013. Read defensively: a project that has not applied it yet
  // returns none of these, and that must look identical to "not set".
  deadlineAt: row.deadline_at ? String(row.deadline_at) : null,
  startAt: row.start_at ? String(row.start_at) : null,
  prizeAmount: row.prize_amount != null && row.prize_amount !== "" ? Number(row.prize_amount) : null,
  rewards: row.rewards ? String(row.rewards) : null,
  rounds: Array.isArray(row.rounds)
    ? row.rounds.map((entry: Record<string, unknown>, index: number): CompetitionRound => ({
        id: String(entry?.id ?? `round-${index}`),
        title: String(entry?.title ?? ""),
        details: String(entry?.details ?? ""),
        phase: entry?.phase === "upcoming" || entry?.phase === "live" || entry?.phase === "completed" ? entry.phase : undefined,
      }))
    : [],
  posterCrop: isPosterCrop(row.poster_crop) ? row.poster_crop : null,
  organizerEmail: row.organizer_email ? String(row.organizer_email) : null,
  organizerWhatsapp: row.organizer_whatsapp ? String(row.organizer_whatsapp) : null,
  organizerWebsite: row.organizer_website ? String(row.organizer_website) : null,
  // Migration 016. Read defensively, exactly like the 013 columns above.
  stream: row.stream ? String(row.stream) : null,
});

const mapProfile = (row: Record<string, unknown>): ProfileRecord => ({
  // A column the reader has no privilege on is *omitted from the JSON object*,
  // not returned as null, so String(row.id) would produce the literal
  // "undefined". Every field here tolerates an absent key for that reason.
  id: row.id ? String(row.id) : "",
  userId: row.user_id ? String(row.user_id) : "",
  fullName: String(row.full_name ?? ""),
  collegeId: row.college_id ? String(row.college_id) : "",
  course: String(row.course ?? ""),
  yearOfStudy: Number(row.year_of_study ?? 0),
  graduationYear: Number(row.graduation_year ?? 0),
  gender: String(row.gender ?? ""),
  headline: row.headline ? String(row.headline) : null,
  isPublic: Boolean(row.is_public),
  avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
  instagramHandle: row.instagram_handle ? String(row.instagram_handle) : null,
  // Only ever present for the owner, or for a team captain reading a member
  // through the roster RPC. profile_contacts is not reachable from a public
  // profile query, and ordinary teammates no longer receive it (migration 030).
  phone: row.phone_number ? String(row.phone_number) : null,
  createdAt: String(row.created_at ?? ""),
  updatedAt: String(row.updated_at ?? row.created_at ?? ""),
});

// ==========================================
// COLLEGES
// ==========================================
export async function getColleges(): Promise<DataResult<CollegeRecord[]>> {
  if (supabase) {
    try {
      const result = await supabase.from("colleges").select("*").order("name");
      if (result.error) return failure([], result.error);
      return remoteSuccess((result.data || []).map(mapCollege));
    } catch (error) {
      return failure([], error);
    }
  }
  const localData = await LocalProvider.getColleges();
  return localSuccess(localData);
}

export async function getCollegeBySlug(slug: string): Promise<DataResult<CollegeRecord | null>> {
  if (supabase) {
    try {
      const result = await supabase.from("colleges").select("*").eq("slug", slug).maybeSingle();
      if (!result.error && result.data) {
        return remoteSuccess(mapCollege(result.data));
      }
    } catch {
      // fallback to local on network error
    }
  }
  const localCollege = await LocalProvider.getCollegeBySlug(slug);
  return localSuccess(localCollege);
}

// ==========================================
// REVIEWS
// ==========================================
export async function getReviewsByCollege(collegeId: string): Promise<DataResult<ReviewRecord[]>> {
  if (supabase) {
    try {
      const result = await supabase
        .from("college_reviews")
        .select("*, colleges(name)")
        .eq("college_id", collegeId)
        .eq("status", "approved")
        .order("created_at", { ascending: false });
      if (!result.error && result.data) {
        return remoteSuccess(
          result.data.map((row) => ({
            ...mapReview(row),
            collegeName: (row.colleges as { name?: string } | null)?.name,
          }))
        );
      }
    } catch {
      // fallback to local
    }
  }
  const localReviews = await LocalProvider.getReviewsByCollege(collegeId);
  return localSuccess(localReviews);
}

export async function getApprovedReviews(limit = 12): Promise<DataResult<ReviewRecord[]>> {
  if (supabase) {
    try {
      const result = await supabase
        .from("college_reviews")
        .select("*, colleges(name, slug)")
        .eq("status", "approved")
        .order("created_at", { ascending: false })
        .limit(limit);
      if (!result.error && result.data) {
        return remoteSuccess(
          result.data.map((row) => ({
            ...mapReview(row),
            collegeName: (row.colleges as { name?: string; slug?: string } | null)?.name,
            collegeSlug: (row.colleges as { name?: string; slug?: string } | null)?.slug,
          }))
        );
      }
    } catch {
      // fallback
    }
  }
  const allReviews = await LocalProvider.getAdminReviews();
  const approved = allReviews.filter((r) => r.status === "approved").slice(0, limit);
  return localSuccess(approved);
}

export async function createAnonymousReview(input: {
  collegeId: string;
  name: string;
  rating: number;
  review: string;
}): Promise<DataResult<ReviewRecord | null>> {
  if (supabase) {
    try {
      const result = await supabase.from("college_reviews").insert({
        college_id: input.collegeId,
        name: input.name.trim(),
        rating: input.rating,
        review: input.review.trim(),
        status: "pending",
      });
      if (result.error) return failure(null, result.error);
      return remoteSuccess(null);
    } catch (err) {
      return failure(null, err);
    }
  }
  const created = await LocalProvider.createAnonymousReview(input);
  return localSuccess(created);
}

export async function getAdminReviews(): Promise<DataResult<ReviewRecord[]>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure([], new Error("Admin access requires an authenticated Supabase backend."));
  }
  try {
    const result = await supabase.from("college_reviews").select("*, colleges(name)").order("created_at", { ascending: false });
    if (result.error) return failure([], result.error);
    return remoteSuccess(
      (result.data || []).map((row) => ({
        ...mapReview(row),
        collegeName: (row.colleges as { name?: string } | null)?.name,
      }))
    );
  } catch (err) {
    return failure([], err);
  }
}

export async function moderateReview(id: string, status: "approved" | "rejected"): Promise<DataResult<boolean>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(false, new Error("Unauthorized: Supabase admin authentication required."));
  }
  try {
    const result = await supabase.from("college_reviews").update({ status }).eq("id", id);
    if (result.error) return failure(false, result.error);
    return remoteSuccess(true);
  } catch (err) {
    return failure(false, err);
  }
}

export async function deleteReview(id: string): Promise<DataResult<boolean>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(false, new Error("Unauthorized: Supabase admin authentication required."));
  }
  try {
    const result = await supabase.from("college_reviews").delete().eq("id", id);
    if (result.error) return failure(false, result.error);
    return remoteSuccess(true);
  } catch (err) {
    return failure(false, err);
  }
}

// ==========================================
// MENTORS
// ==========================================
export async function getMentors(): Promise<DataResult<MentorRecord[]>> {
  if (supabase) {
    try {
      const result = await supabase.from("mentors").select("*").eq("active", true).order("sort_order").order("created_at");
      if (result.error) return failure([], result.error);
      return remoteSuccess((result.data || []).map(mapMentor));
    } catch (error) {
      return failure([], error);
    }
  }
  const localMentors = await LocalProvider.getMentors();
  return localSuccess(localMentors);
}

export async function getMentorsByCollege(collegeName: string): Promise<DataResult<MentorRecord[]>> {
  if (supabase) {
    try {
      const result = await supabase.from("mentors").select("*").eq("college", collegeName).eq("active", true).order("sort_order").order("created_at");
      if (!result.error && result.data && result.data.length > 0) {
        return remoteSuccess(result.data.map(mapMentor));
      }
    } catch {
      // fallback to local
    }
  }
  const localMentors = await LocalProvider.getMentorsByCollege(collegeName);
  return localSuccess(localMentors);
}

export async function getAdminMentors(): Promise<DataResult<MentorRecord[]>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure([], new Error("Admin access requires an authenticated Supabase backend."));
  }
  try {
    const result = await supabase.from("mentors").select("*").order("sort_order").order("created_at");
    if (result.error) return failure([], result.error);
    return remoteSuccess((result.data || []).map(mapMentor));
  } catch (err) {
    return failure([], err);
  }
}

export async function saveMentor(input: Omit<MentorRecord, "id">, id?: string): Promise<DataResult<MentorRecord | null>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(null, new Error("Unauthorized: Supabase admin authentication required."));
  }
  try {
    const payload = {
      name: input.name.trim(),
      photo_url: input.photoUrl,
      college: input.college,
      course: input.course,
      year: input.year,
      bio: input.bio,
      designation: input.role,
      expertise: input.expertise,
      profile_url: input.profileUrl,
      contact_url: input.contactUrl,
      active: input.active !== undefined ? input.active : true,
      sort_order: input.sortOrder !== undefined ? input.sortOrder : 0,
    };
    const result = id
      ? await supabase.from("mentors").update(payload).eq("id", id).select("*").single()
      : await supabase.from("mentors").insert(payload).select("*").single();
    if (result.error) return failure(null, result.error);
    return remoteSuccess(mapMentor(result.data));
  } catch (err) {
    return failure(null, err);
  }
}

export async function deleteMentor(id: string): Promise<DataResult<boolean>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(false, new Error("Unauthorized: Supabase admin authentication required."));
  }
  try {
    const result = await supabase.from("mentors").delete().eq("id", id);
    if (result.error) return failure(false, result.error);
    return remoteSuccess(true);
  } catch (err) {
    return failure(false, err);
  }
}

export async function uploadMentorPhoto(file: File): Promise<DataResult<string | null>> {
  if (supabase) {
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
      const filePath = `mentors/${crypto.randomUUID()}-${safeName}`;
      const upload = await supabase.storage.from("mentor-photos").upload(filePath, file, {
        upsert: true,
        contentType: file.type || "image/jpeg",
      });
      if (upload.error) return failure(null, upload.error);
      const { data } = supabase.storage.from("mentor-photos").getPublicUrl(filePath);
      return remoteSuccess(data.publicUrl);
    } catch (err) {
      return failure(null, err);
    }
  }
  try {
    const localUrl = URL.createObjectURL(file);
    return localSuccess(localUrl);
  } catch {
    return localSuccess(null);
  }
}

// ==========================================
// VIDEOS
// ==========================================
export async function getVideos(): Promise<DataResult<VideoRecord[]>> {
  if (supabase) {
    try {
      const result = await supabase
        .from("videos")
        .select("*, colleges(name, hero_image_url)")
        .eq("active", true)
        .order("featured", { ascending: false })
        .order("sort_order")
        .order("created_at", { ascending: false });
      if (result.error) return failure([], result.error);
      return remoteSuccess((result.data || []).map(mapVideo));
    } catch (error) {
      return failure([], error);
    }
  }
  const localVideos = await LocalProvider.getVideos();
  return localSuccess(localVideos);
}

export async function getVideosByCollege(collegeId: string): Promise<DataResult<VideoRecord[]>> {
  if (supabase) {
    try {
      const result = await supabase
        .from("videos")
        .select("*, colleges(name)")
        .eq("college_id", collegeId)
        .eq("active", true)
        .order("sort_order")
        .order("created_at", { ascending: false });
      if (!result.error && result.data && result.data.length > 0) {
        return remoteSuccess(result.data.map(mapVideo));
      }
    } catch {
      // fallback to local
    }
  }
  const localVideos = await LocalProvider.getVideosByCollege(collegeId);
  return localSuccess(localVideos);
}

export async function getAdminVideos(): Promise<DataResult<VideoRecord[]>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure([], new Error("Admin access requires an authenticated Supabase backend."));
  }
  try {
    const result = await supabase
      .from("videos")
      .select("*, colleges(name)")
      .order("sort_order")
      .order("created_at", { ascending: false });
    if (result.error) return failure([], result.error);
    return remoteSuccess((result.data || []).map(mapVideo));
  } catch (err) {
    return failure([], err);
  }
}

export async function saveVideo(input: Omit<VideoRecord, "id">, id?: string): Promise<DataResult<VideoRecord | null>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(null, new Error("Unauthorized: Supabase admin authentication required."));
  }
  try {
    const payload = {
      title: input.title.trim(),
      youtube_url: optionalUrl(input.youtubeUrl),
      thumbnail_url: input.thumbnail,
      category: input.category,
      college_id: input.collegeId || null,
      description: input.description,
      duration: input.duration,
      featured: Boolean(input.featured),
      active: input.active !== undefined ? input.active : true,
      sort_order: input.sortOrder !== undefined ? input.sortOrder : 0,
    };
    const result = id
      ? await supabase.from("videos").update(payload).eq("id", id).select("*, colleges(name)").single()
      : await supabase.from("videos").insert(payload).select("*, colleges(name)").single();
    if (result.error) return failure(null, result.error);
    return remoteSuccess(mapVideo(result.data));
  } catch (err) {
    return failure(null, err);
  }
}

export async function deleteVideo(id: string): Promise<DataResult<boolean>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(false, new Error("Unauthorized: Supabase admin authentication required."));
  }
  try {
    const result = await supabase.from("videos").delete().eq("id", id);
    if (result.error) return failure(false, result.error);
    return remoteSuccess(true);
  } catch (err) {
    return failure(false, err);
  }
}

// ==========================================
// TEAM MEMBERS & ROLES
// ==========================================
export async function getTeamMembers(): Promise<DataResult<TeamMemberRecord[]>> {
  if (supabase) {
    try {
      const result = await supabase.from("team_members").select("*").eq("active", true).order("sort_order").order("created_at");
      if (!result.error && result.data && result.data.length > 0) {
        return remoteSuccess(result.data.map(mapTeamMember));
      }
    } catch {
      // fallback to local
    }
  }
  const localMembers = await LocalProvider.getTeamMembers();
  return localSuccess(localMembers);
}

export async function getAdminTeamMembers(): Promise<DataResult<TeamMemberRecord[]>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure([], new Error("Admin access requires an authenticated Supabase backend."));
  }
  try {
    const result = await supabase.from("team_members").select("*").order("sort_order").order("created_at");
    if (result.error) return failure([], result.error);
    return remoteSuccess((result.data || []).map(mapTeamMember));
  } catch (err) {
    return failure([], err);
  }
}

export async function saveTeamMember(input: Omit<TeamMemberRecord, "id">, id?: string): Promise<DataResult<TeamMemberRecord | null>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(null, new Error("Unauthorized: Supabase admin authentication required."));
  }
  try {
    const payload = {
      name: input.name,
      photo_url: input.photoUrl,
      role: input.role,
      college: input.college,
      course: input.course,
      short_bio: input.shortBio,
      linkedin_url: input.linkedinUrl,
    };
    const result = id
      ? await supabase.from("team_members").update(payload).eq("id", id).select("*").single()
      : await supabase.from("team_members").insert(payload).select("*").single();
    if (result.error) return failure(null, result.error);
    return remoteSuccess(mapTeamMember(result.data));
  } catch (err) {
    return failure(null, err);
  }
}

export async function deleteTeamMember(id: string): Promise<DataResult<boolean>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(false, new Error("Unauthorized: Supabase admin authentication required."));
  }
  try {
    const result = await supabase.from("team_members").delete().eq("id", id);
    if (result.error) return failure(false, result.error);
    return remoteSuccess(true);
  } catch (err) {
    return failure(false, err);
  }
}

export async function getOpenTeamRoles(): Promise<DataResult<TeamRoleRecord[]>> {
  if (supabase) {
    try {
      const result = await supabase.from("team_roles").select("*").eq("is_open", true).order("sort_order").order("created_at");
      if (!result.error && result.data && result.data.length > 0) {
        return remoteSuccess(result.data.map(mapTeamRole));
      }
    } catch {
      // fallback to local
    }
  }
  const localRoles = await LocalProvider.getOpenTeamRoles();
  return localSuccess(localRoles);
}

export async function getAdminTeamRoles(): Promise<DataResult<TeamRoleRecord[]>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure([], new Error("Admin access requires an authenticated Supabase backend."));
  }
  try {
    const result = await supabase.from("team_roles").select("*").order("sort_order").order("created_at");
    if (result.error) return failure([], result.error);
    return remoteSuccess((result.data || []).map(mapTeamRole));
  } catch (err) {
    return failure([], err);
  }
}

export async function saveTeamRole(input: Omit<TeamRoleRecord, "id">, id?: string): Promise<DataResult<TeamRoleRecord | null>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(null, new Error("Unauthorized: Supabase admin authentication required."));
  }
  try {
    const payload = {
      title: input.title,
      slug: input.slug,
      short_description: input.shortDescription,
      full_description: input.fullDescription,
      responsibilities: input.responsibilities,
      requirements: input.requirements,
      benefits: input.benefits,
      work_mode: input.workMode,
      duration: input.duration,
      google_form_url: input.googleFormUrl,
      is_open: input.isOpen,
    };
    const result = id
      ? await supabase.from("team_roles").update(payload).eq("id", id).select("*").single()
      : await supabase.from("team_roles").insert(payload).select("*").single();
    if (result.error) return failure(null, result.error);
    return remoteSuccess(mapTeamRole(result.data));
  } catch (err) {
    return failure(null, err);
  }
}

export async function deleteTeamRole(id: string): Promise<DataResult<boolean>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(false, new Error("Unauthorized: Supabase admin authentication required."));
  }
  try {
    const result = await supabase.from("team_roles").delete().eq("id", id);
    if (result.error) return failure(false, result.error);
    return remoteSuccess(true);
  } catch (err) {
    return failure(false, err);
  }
}

// ==========================================
// OPPORTUNITIES
// ==========================================
export async function getOpportunities(category?: OpportunityRecord["category"]): Promise<DataResult<OpportunityRecord[]>> {
  if (supabase) {
    try {
      const run = async (extraFilter: string | null) => {
        let query = supabase!
          .from("opportunities")
          .select("*")
          .eq("status", "published")
          .order("featured", { ascending: false })
          .order("deadline");
        if (category) query = query.eq("category", category);
        if (extraFilter) query = query.or(extraFilter);
        return await query;
      };
      const result = await selectOpenOpportunities(run);
      // A configured backend is authoritative — an empty feed stays empty rather
      // than surfacing the local development seeds as if they were real listings.
      if (result.error) return failure([], result.error);
      // Filtered again here for the pre-013 fallback path, so an expired listing
      // is absent from every public feed either way.
      return remoteSuccess((result.data || []).map(mapOpportunity).filter(isListingOpen));
    } catch (err) {
      return failure([], err);
    }
  }
  const localOpportunities = await LocalProvider.getOpportunities(category);
  return localSuccess(localOpportunities);
}

/**
 * Count published opportunities that are still open under the same deadline
 * rule as the public feed. Prefer a read-only exact-count query; use the feed
 * reader when the deadline column is unavailable or a client-side predicate is
 * needed to distinguish a subset such as competitions from hackathons.
 */
export async function getOpenOpportunityCount(
  category: OpportunityRecord["category"],
  belongs?: (item: OpportunityRecord) => boolean
): Promise<DataResult<number>> {
  const countVisibleRows = async (): Promise<DataResult<number>> => {
    const result = await getOpportunities(category);
    if (result.error) return failure(0, result.error);
    const matching = result.data.filter(isListingOpen).filter((item) => !belongs || belongs(item));
    return supabase ? remoteSuccess(matching.length) : localSuccess(matching.length);
  };

  if (!supabase || belongs) return countVisibleRows();

  try {
    if (!(await deadlineColumnAvailable())) return countVisibleRows();

    const result = await supabase
      .from("opportunities")
      .select("id", { count: "exact", head: true })
      .eq("status", "published")
      .eq("category", category)
      .or(openListingFilter());
    if (result.error) return failure(0, result.error);
    return remoteSuccess(result.count ?? 0);
  } catch (err) {
    return failure(0, err);
  }
}

export async function getOpportunityById(id: string): Promise<DataResult<OpportunityRecord | null>> {
  if (supabase) {
    try {
      const result = await supabase.from("opportunities").select("*").eq("id", id).maybeSingle();
      if (result.error) return failure(null, result.error);
      return remoteSuccess(result.data ? mapOpportunity(result.data) : null);
    } catch (err) {
      return failure(null, err);
    }
  }
  const localOpp = await LocalProvider.getOpportunityById(id);
  return localSuccess(localOpp);
}

export async function getAdminOpportunities(): Promise<DataResult<OpportunityRecord[]>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure([], new Error("Admin access requires an authenticated Supabase backend."));
  }
  try {
    const result = await supabase.from("opportunities").select("*").order("updated_at", { ascending: false });
    if (result.error) return failure([], result.error);
    return remoteSuccess((result.data || []).map(mapOpportunity));
  } catch (err) {
    return failure([], err);
  }
}

export async function saveOpportunity(input: OpportunityInput, id?: string): Promise<DataResult<OpportunityRecord | null>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(null, new Error("Unauthorized: Supabase admin authentication required."));
  }
  try {
    const client = supabase;
    // When a precise deadline is supplied without a legacy date, the date is
    // derived from it in IST so the surfaces that still read `deadline` show the
    // same day the admin meant, rather than a UTC day that can be one off.
    const derivedDate = !input.deadline && input.deadlineAt
      ? new Date(new Date(input.deadlineAt).getTime() + IST_OFFSET_MS).toISOString().slice(0, 10)
      : input.deadline || null;

    const payload = {
      title: input.title,
      organization: input.organization.trim(),
      ...(input.organizationLogoUrl !== undefined && { organization_logo_url: input.organizationLogoUrl || null }),
      category: input.category,
      description: input.description,
      eligibility: input.eligibility,
      field: input.field,
      eligible_courses: input.eligibleCourses,
      location: input.location,
      mode: input.mode,
      stipend: input.stipend,
      duration: input.duration,
      deadline: derivedDate,
      application_url: input.applicationUrl,
      // Migration 034. Only internships may be javlin; everything else is forced external.
      application_mode: input.category === "internship" && input.applicationMode === "javlin" ? "javlin" : "external",
      image_url: input.imageUrl,
      status: input.status,
      featured: input.featured,
      team_formation_enabled: input.teamFormationEnabled,
      min_team_size: input.minTeamSize ?? null,
      max_team_size: input.maxTeamSize ?? null,
      // Migration 013.
      deadline_at: input.deadlineAt || null,
      start_at: input.startAt || null,
      prize_amount: input.prizeAmount ?? null,
      rewards: input.rewards?.trim() || null,
      rounds: input.rounds ?? [],
      poster_crop: input.posterCrop ?? null,
      organizer_email: input.organizerEmail?.trim() || null,
      organizer_whatsapp: input.organizerWhatsapp?.trim() || null,
      organizer_website: input.organizerWebsite?.trim() || null,
      // Migration 016.
      stream: input.stream?.trim() || null,
    };

    // Migration 013 has to actually be applied for those columns to exist, and
    // an unknown column makes PostgREST reject the whole write — which would
    // break opportunity creation entirely on a project that is otherwise fine.
    // So the 013 fields are separated, and a write that fails specifically on
    // one is retried with the pre-013 shape.
    const extendedKeys = [
      "deadline_at",
      "start_at",
      "prize_amount",
      "rewards",
      "rounds",
      "poster_crop",
      "organizer_email",
      "organizer_whatsapp",
      "organizer_website",
      // Migration 016. Same retry contract: an unapplied migration must never
      // break opportunity creation.
      "stream",
      // Migration 034 — see the guard below: JAVLIN mode is NEVER silently dropped.
      "application_mode",
    ];
    const corePayload = Object.fromEntries(
      Object.entries(payload).filter(([key]) => !extendedKeys.includes(key))
    );

    const write = async (body: typeof payload | typeof corePayload) =>
      id
        ? await client.from("opportunities").update(body).eq("id", id).select("*").single()
        : await client.from("opportunities").insert(body).select("*").single();

    // Defence in depth for the admin form: an external internship must carry a valid
    // https URL (the database trigger in 034 enforces the same rule).
    if (input.category === "internship" && payload.application_mode === "external") {
      const checked = validateCompanyUrl(input.applicationUrl);
      if (!checked.ok) return failure(null, new Error(checked.message));
    }

    let result = await write(payload);
    if (result.error && /could not find the .*column|PGRST204/i.test(result.error.message)) {
      if (result.error.message.includes("organization_logo_url")) {
        return failure(null, new Error("Organization logos need database migration 027. Nothing was saved."));
      }
      // A write that asked for JAVLIN mode must not "succeed" as an external internship
      // just because migration 034 is missing. Refuse, loudly.
      if (payload.application_mode === "javlin") {
        return failure(null, new Error(
          "Apply with JAVLIN needs the application database migrations (034–038) to be run first. Nothing was saved."
        ));
      }
      result = await write(corePayload);
    }
    if (result.error) return failure(null, result.error);
    return remoteSuccess(mapOpportunity(result.data));
  } catch (err) {
    return failure(null, err);
  }
}

export async function deleteOpportunity(id: string): Promise<DataResult<boolean>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(false, new Error("Unauthorized: Supabase admin authentication required."));
  }
  try {
    const result = await supabase.from("opportunities").delete().eq("id", id);
    if (result.error) return failure(false, result.error);
    return remoteSuccess(true);
  } catch (err) {
    return failure(false, err);
  }
}

// ==========================================
// OPPORTUNITY POSTER UPLOAD
// ==========================================
export async function uploadOpportunityPoster(file: File): Promise<DataResult<string | null>> {
  if (supabase) {
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
      const filePath = `opportunities/${crypto.randomUUID()}-${safeName}`;
      const upload = await supabase.storage.from("opportunity-posters").upload(filePath, file, {
        upsert: true,
        contentType: file.type || "image/jpeg",
      });
      if (upload.error) return failure(null, upload.error);
      const { data } = supabase.storage.from("opportunity-posters").getPublicUrl(filePath);
      return remoteSuccess(data.publicUrl);
    } catch (err) {
      return failure(null, err);
    }
  }
  try {
    return localSuccess(URL.createObjectURL(file));
  } catch {
    return localSuccess(null);
  }
}

// ==========================================
// COLLEGE IMAGE UPLOAD + SAVE
// ==========================================
export async function uploadCollegeImage(collegeId: string, file: File): Promise<DataResult<string | null>> {
  if (supabase) {
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
      const filePath = `colleges/${collegeId}/${crypto.randomUUID()}-${safeName}`;
      const upload = await supabase.storage.from("college-images").upload(filePath, file, {
        upsert: true,
        contentType: file.type || "image/jpeg",
      });
      if (upload.error) return failure(null, upload.error);
      const { data } = supabase.storage.from("college-images").getPublicUrl(filePath);
      return remoteSuccess(data.publicUrl);
    } catch (err) {
      return failure(null, err);
    }
  }
  try {
    return localSuccess(URL.createObjectURL(file));
  } catch {
    return localSuccess(null);
  }
}

export async function saveCollegeImage(collegeId: string, heroImageUrl: string | null): Promise<DataResult<boolean>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(false, new Error("Unauthorized: Supabase admin authentication required."));
  }
  try {
    const result = await supabase
      .from("colleges")
      .update({ hero_image_url: heroImageUrl })
      .eq("id", collegeId);
    if (result.error) return failure(false, result.error);
    return remoteSuccess(true);
  } catch (err) {
    return failure(false, err);
  }
}

// ==========================================
// COMPETITION TEAMS
// ==========================================

export type CompetitionTeamRecord = {
  id: string;
  competitionId: string;
  competitionTitle: string;
  name: string;
  inviteCode: string;
  captainUserId: string;
  status: "active" | "closed" | "disbanded";
  memberCount: number;
  members: CompetitionTeamMemberRecord[];
  createdAt: string;
  updatedAt: string;
};

export type CompetitionTeamMemberRecord = {
  id: string;
  teamId: string;
  userId: string;
  fullName: string;
  college: string | null;
  course: string | null;
  /** Bare handle. Public elsewhere too, so no extra gating needed here. */
  instagramHandle: string | null;
  /**
   * Only ever populated by the team-scoped RPC, and only when the caller is the
   * team captain (migration 030). For ordinary members and non-members the
   * database returns null, so the UI cannot invent or reveal it.
   */
  phone: string | null;
  role: "captain" | "member";
  joinedAt: string;
};

// Columns every API role may read on competition_teams. invite_code is
// deliberately absent — migration 004 revokes it from the API roles and
// members fetch it through the get_team_invite_code RPC instead.
const TEAM_SAFE_COLUMNS = "id, competition_id, name, captain_user_id, status, created_at, updated_at, opportunities(title)";

/**
 * Invite codes are protected by column-level grants: no API role may select
 * the invite_code column. The only way to read one is the get_team_invite_code
 * RPC, which authorises captain-or-member server-side (migration 004), and the
 * code itself is minted by the database default (migration 010).
 *
 * An empty return therefore means "this caller is not entitled to the code" —
 * it is never a reason to try reading the column directly, which 004 blocks
 * and which used to fail silently into an empty code on every team page.
 */
async function fetchInviteCodeForMember(teamId: string): Promise<string> {
  if (!supabase) return "";
  const { data, error } = await supabase.rpc("get_team_invite_code", {
    p_team_id: teamId,
  });
  if (error || typeof data !== "string") return "";
  return displayTeamCode(data);
}

/**
 * Roster details for one team. The RPC behind this is security definer and
 * returns nothing unless the caller is on that team. Names, college, course and
 * Instagram go to any teammate; phone_number is returned only to the team
 * captain (migration 030), which is what makes it safe to carry here.
 */
type TeamProfile = {
  full_name?: string;
  college_id?: string;
  course?: string;
  instagram_handle?: string;
  phone_number?: string;
};

async function fetchTeamProfiles(teamId: string, userIds: string[]): Promise<Map<string, TeamProfile>> {
  const profiles = new Map<string, TeamProfile>();

  if (!supabase || !teamId || userIds.length === 0) return profiles;

  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  const { data, error } = await supabase.rpc("get_team_member_profiles", {
    p_team_id: teamId,
    p_user_ids: uniqueIds,
  });

  if (error) {
    console.error("Team profile lookup failed.");
    return profiles;
  }

  for (const row of data ?? []) {
    profiles.set(String(row.user_id), {
      full_name: row.full_name ?? undefined,
      college_id: row.college_id ?? undefined,
      course: row.course ?? undefined,
      instagram_handle: row.instagram_handle ?? undefined,
      phone_number: row.phone_number ?? undefined,
    });
  }

  return profiles;
}

const mapCompetitionMember = (
  row: Record<string, unknown>,
  profile?: TeamProfile
): CompetitionTeamMemberRecord => ({
  id: String(row.id),
  teamId: String(row.team_id),
  userId: String(row.user_id),
  fullName: profile?.full_name ?? "Student",
  college: profile?.college_id ?? null,
  course: profile?.course ?? null,
  instagramHandle: profile?.instagram_handle ?? null,
  phone: profile?.phone_number ?? null,
  role: (row.role as "captain" | "member") ?? "member",
  joinedAt: String(row.joined_at),
});

const mapTeam = (
  row: Record<string, unknown>,
  members: CompetitionTeamMemberRecord[] = []
): CompetitionTeamRecord => ({
  id: String(row.id),
  competitionId: String(row.competition_id),
  competitionTitle: (row.opportunities as { title?: string } | null)?.title ?? "",
  name: String(row.name),
  inviteCode: row.invite_code != null ? displayTeamCode(String(row.invite_code)) : "",
  captainUserId: String(row.captain_user_id),
  status: (row.status as CompetitionTeamRecord["status"]) ?? "active",
  memberCount: members.length,
  members,
  createdAt: String(row.created_at),
  updatedAt: String(row.updated_at),
});

export async function createCompetitionTeam(
  competitionId: string,
  teamName: string
): Promise<DataResult<CompetitionTeamRecord | null>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(null, new Error("Authentication required to create a team."));
  }
  try {
    const { data: userRes, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userRes.user) return failure(null, new Error("You must be signed in to create a team."));
    const userId = userRes.user.id;

    // Check competition exists and has team formation enabled
    const { data: opp, error: oppErr } = await supabase
      .from("opportunities")
      .select("id, title, team_formation_enabled, max_team_size, status")
      .eq("id", competitionId)
      .maybeSingle();
    if (oppErr || !opp) return failure(null, new Error("Competition not found."));
    if (!opp.team_formation_enabled) return failure(null, new Error("Team formation is not enabled for this competition."));
    if (opp.status !== "published") return failure(null, new Error("This competition is not currently active."));

    // Check student isn't already in a team for this competition
    const { data: existingMembership } = await supabase
      .from("competition_team_members")
      .select("team_id, competition_teams!inner(competition_id,status)")
      .eq("user_id", userId)
      .eq("competition_teams.competition_id", competitionId)
      .eq("competition_teams.status", "active")
      .maybeSingle();
    if (existingMembership) return failure(null, new Error("You are already in a team for this competition."));

    // Insert team. The database mints the invite code (migration 010 sets the
    // column default), so a team can never exist without one and the client
    // never has to invent, retry, or guess it. The unique index is the
    // collision guard.
    const { data: inserted, error: insertError } = await supabase
      .from("competition_teams")
      .insert({
        competition_id: competitionId,
        name: teamName.trim(),
        captain_user_id: userId,
        status: "active",
      })
      .select(TEAM_SAFE_COLUMNS)
      .single();
    if (insertError || !inserted) return failure(null, insertError ?? new Error("Failed to create team."));
    const team = inserted as Record<string, unknown>;

    // The captain is a member or the roster has nobody to authorise the
    // invite-code RPC against. competition_teams grants no DELETE, so the only
    // available rollback is to close the half-built team out of discovery.
    const captainJoin = await supabase.from("competition_team_members").insert({
      team_id: team.id,
      user_id: userId,
      role: "captain",
    });
    if (captainJoin.error) {
      await supabase.from("competition_teams").update({ status: "closed" }).eq("id", team.id);
      return failure(null, captainJoin.error);
    }

    // Fetch members and profiles separately. competition_team_members.user_id
    // references auth.users, so PostgREST cannot embed public.profiles directly.
    const { data: membersRaw, error: membersError } = await supabase
      .from("competition_team_members")
      .select("id, team_id, user_id, role, joined_at")
      .eq("team_id", team.id)
      .order("joined_at", { ascending: true });

    if (membersError) {
      await supabase.from("competition_teams").update({ status: "closed" }).eq("id", team.id);
      return failure(null, membersError);
    }

    const profileMap = await fetchTeamProfiles(
      String(team.id),
      (membersRaw ?? []).map((member) => String(member.user_id))
    );

    const members = (membersRaw ?? []).map((member) =>
      mapCompetitionMember(
        member as Record<string, unknown>,
        profileMap.get(String(member.user_id))
      )
    );

    // Read back the code the database generated, through the authorised RPC.
    const mapped = mapTeam(team, members);
    mapped.inviteCode = await fetchInviteCodeForMember(String(team.id));
    return remoteSuccess(mapped);
  } catch (err) {
    return failure(null, err);
  }
}

export async function getCompetitionTeam(
  teamId: string,
  requestingUserId?: string
): Promise<DataResult<CompetitionTeamRecord | null>> {
  if (!supabase) return failure(null, new Error("Not connected."));

  try {
    const { data: team, error } = await supabase
      .from("competition_teams")
      .select(TEAM_SAFE_COLUMNS)
      .eq("id", teamId)
      .maybeSingle();

    if (error) return failure(null, error);
    if (!team) return remoteSuccess(null);

    // Fetch members without embedding profiles. The member user_id points to
    // auth.users, not directly to public.profiles.
    const { data: membersRaw, error: membErr } = await supabase
      .from("competition_team_members")
      .select("id, team_id, user_id, role, joined_at")
      .eq("team_id", teamId)
      .order("joined_at", { ascending: true });

    if (membErr) {
      console.error("Team member lookup failed.");
      return failure(null, membErr);
    }

    const profileMap = await fetchTeamProfiles(
      teamId,
      (membersRaw ?? []).map((member) => String(member.user_id))
    );

    const members = (membersRaw ?? []).map((member) =>
      mapCompetitionMember(
        member as Record<string, unknown>,
        profileMap.get(String(member.user_id))
      )
    );

    const callerId =
      requestingUserId ??
      (await supabase.auth.getUser()).data.user?.id ??
      null;

    const isMemberOrCaptain =
      callerId != null &&
      (team.captain_user_id === callerId ||
        members.some((member) => member.userId === callerId));

    const mapped = mapTeam(team as Record<string, unknown>, members);
    mapped.inviteCode = isMemberOrCaptain
      ? await fetchInviteCodeForMember(teamId)
      : "";

    return remoteSuccess(mapped);
  } catch (err) {
    return failure(null, err);
  }
}

export async function getCompetitionTeamsForCompetition(
  competitionId: string
): Promise<DataResult<CompetitionTeamRecord[]>> {
  if (!supabase) return remoteSuccess([]);
  try {
    const { data: teams, error } = await supabase
      .from("competition_teams")
      .select(TEAM_SAFE_COLUMNS)
      .eq("competition_id", competitionId)
      .eq("status", "active")
      .order("created_at", { ascending: true });
    if (error) return failure([], error);
    const result: CompetitionTeamRecord[] = [];
    for (const team of teams || []) {
      // The listing only shows names and member counts — counting rows is
      // cheaper than fetching every member (with profiles) per team and
      // also works for signed-out visitors, whose profiles are not
      // readable.
      const { count } = await supabase
        .from("competition_team_members")
        .select("id", { count: "exact", head: true })
        .eq("team_id", team.id);
      const mapped = mapTeam(team as Record<string, unknown>, []);
      mapped.memberCount = count ?? 0;
      result.push(mapped);
    }
    return remoteSuccess(result);
  } catch (err) {
    return failure([], err);
  }
}

export async function getMyCompetitionTeams(): Promise<DataResult<CompetitionTeamRecord[]>> {
  if (!supabase || !isSupabaseConfigured) return remoteSuccess([]);
  try {
    const { data: userRes, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userRes.user) return remoteSuccess([]);
    const userId = userRes.user.id;

    const { data: memberships, error } = await supabase
      .from("competition_team_members")
      .select("team_id")
      .eq("user_id", userId);
    if (error) return failure([], error);
    if (!memberships?.length) return remoteSuccess([]);

    const teamIds = memberships.map((m: { team_id: string }) => m.team_id);
    const { data: teams, error: teamsErr } = await supabase
      .from("competition_teams")
      .select(TEAM_SAFE_COLUMNS)
      .in("id", teamIds)
      .order("created_at", { ascending: false });
    if (teamsErr) return failure([], teamsErr);

    const result: CompetitionTeamRecord[] = [];
    for (const team of teams || []) {
      // Dashboard cards only need the member count.
      const { count } = await supabase
        .from("competition_team_members")
        .select("id", { count: "exact", head: true })
        .eq("team_id", team.id);
      const mapped = mapTeam(team as Record<string, unknown>, []);
      mapped.memberCount = count ?? 0;
      result.push(mapped);
    }
    return remoteSuccess(result);
  } catch (err) {
    return failure([], err);
  }
}

export async function joinCompetitionTeamByCode(
  inviteCode: string,
  competitionId?: string
): Promise<DataResult<CompetitionTeamRecord | null>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(null, new Error("Authentication required to join a team."));
  }
  try {
    const code = teamCodeForLookup(inviteCode);
    if (!code) return failure(null, new Error("Enter a team code."));

    // The lookup is done twice on purpose. The RPC below is the authoritative
    // join — it locks the team, re-checks the deadline, capacity and the
    // one-team-per-competition rule in one transaction, and returns the team id
    // so the caller can show the roster. Resolving the code first is only so a
    // wrong code produces its specific message instead of a generic one, and it
    // never sees the code value itself.
    const { data: lookupRows, error: lookupErr } = await supabase.rpc("find_team_by_invite_code", {
      p_code: code,
    });
    if (lookupErr) return failure(null, lookupErr);
    const lookedUp = Array.isArray(lookupRows) ? lookupRows[0] : null;
    if (!lookedUp) return failure(null, new Error("Team code not found. Check the code and try again."));
    if (competitionId && lookedUp.competition_id !== competitionId) {
      return failure(null, new Error("That team code belongs to another competition. Check the invitation and try again."));
    }
    if ((lookedUp as Record<string, unknown>).status !== "active") {
      return failure(null, new Error("This team is no longer accepting members."));
    }

    const { data: teamId, error } = await supabase.rpc("join_competition_team_by_code", {
      p_code: code,
    });
    if (error) return failure(null, error);
    if (!teamId) return failure(null, new Error("Could not join that team. Check the code and try again."));

    // Pass userId so the new member sees the invite code.
    return getCompetitionTeam(String(teamId));
  } catch (err) {
    return failure(null, err);
  }
}

export async function leaveCompetitionTeam(teamId: string): Promise<DataResult<boolean>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(false, new Error("Authentication required."));
  }
  try {
    const { data: userRes, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userRes.user) return failure(false, new Error("Not authenticated."));
    const userId = userRes.user.id;

    // Captain must transfer captaincy or disband before leaving
    const { data: team } = await supabase
      .from("competition_teams")
      .select("captain_user_id")
      .eq("id", teamId)
      .maybeSingle();
    if (team?.captain_user_id === userId) {
      return failure(false, new Error("You are the captain. Transfer captaincy or disband the team before leaving."));
    }

    const { error } = await supabase
      .from("competition_team_members")
      .delete()
      .eq("team_id", teamId)
      .eq("user_id", userId);
    if (error) return failure(false, error);
    return remoteSuccess(true);
  } catch (err) {
    return failure(false, err);
  }
}

export async function removeCompetitionTeamMember(
  teamId: string,
  targetUserId: string
): Promise<DataResult<boolean>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(false, new Error("Authentication required."));
  }
  try {
    const { data: userRes, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userRes.user) return failure(false, new Error("Not authenticated."));

    // Verify caller is captain
    const { data: team } = await supabase
      .from("competition_teams")
      .select("captain_user_id")
      .eq("id", teamId)
      .maybeSingle();
    if (!team || team.captain_user_id !== userRes.user.id) {
      return failure(false, new Error("Only the team captain can remove members."));
    }
    if (targetUserId === userRes.user.id) {
      return failure(false, new Error("Captain cannot remove themselves. Transfer captaincy first."));
    }

    const { error } = await supabase
      .from("competition_team_members")
      .delete()
      .eq("team_id", teamId)
      .eq("user_id", targetUserId);
    if (error) return failure(false, error);
    return remoteSuccess(true);
  } catch (err) {
    return failure(false, err);
  }
}

export async function transferCompetitionTeamCaptain(
  teamId: string,
  newCaptainUserId: string
): Promise<DataResult<boolean>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(false, new Error("Authentication required."));
  }
  try {
    const { data: userRes, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userRes.user) return failure(false, new Error("Not authenticated."));

    const { data: team } = await supabase
      .from("competition_teams")
      .select("captain_user_id")
      .eq("id", teamId)
      .maybeSingle();
    if (!team || team.captain_user_id !== userRes.user.id) {
      return failure(false, new Error("Only the current captain can transfer captaincy."));
    }

    const { error } = await supabase.rpc("transfer_competition_captain", {
      p_team: teamId, p_member: newCaptainUserId,
    });
    if (error) return failure(false, error);
    return remoteSuccess(true);
  } catch (err) {
    return failure(false, err);
  }
}

export async function closeCompetitionTeam(teamId: string): Promise<DataResult<boolean>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(false, new Error("Authentication required."));
  }
  try {
    const { data: userRes, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userRes.user) return failure(false, new Error("Not authenticated."));

    const { data: team } = await supabase
      .from("competition_teams")
      .select("captain_user_id")
      .eq("id", teamId)
      .maybeSingle();
    if (!team || team.captain_user_id !== userRes.user.id) {
      return failure(false, new Error("Only the captain can disband the team."));
    }

    const { error } = await supabase
      .from("competition_teams")
      .update({ status: "disbanded" })
      .eq("id", teamId);
    if (error) return failure(false, error);
    return remoteSuccess(true);
  } catch (err) {
    return failure(false, err);
  }
}

// ==========================================
// TEAM JOIN REQUESTS (captain-approval flow)
// ==========================================

export type CompetitionTeamJoinRequestRecord = {
  id: string;
  teamId: string;
  userId: string;
  fullName: string;
  college: string | null;
  course: string | null;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
};

const mapJoinRequest = (
  row: Record<string, unknown>,
  profile?: { full_name?: string; college_id?: string; course?: string }
): CompetitionTeamJoinRequestRecord => ({
  id: String(row.id),
  teamId: String(row.team_id),
  userId: String(row.user_id),
  fullName: profile?.full_name ?? "Student",
  college: profile?.college_id ?? null,
  course: profile?.course ?? null,
  status: (row.status as CompetitionTeamJoinRequestRecord["status"]) ?? "pending",
  createdAt: String(row.created_at),
});

export async function requestToJoinCompetitionTeam(
  teamId: string
): Promise<DataResult<{ status: "sent" | "already_pending" | "already_member" } | null>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(null, new Error("Authentication required."));
  }
  try {
    const { data: userRes, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userRes.user) return failure(null, new Error("You must be signed in."));
    const userId = userRes.user.id;

    // Check not already a member
    const { data: member } = await supabase
      .from("competition_team_members")
      .select("id")
      .eq("team_id", teamId)
      .eq("user_id", userId)
      .maybeSingle();
    if (member) return remoteSuccess({ status: "already_member" });

    // Check for existing pending request
    const { data: existing } = await supabase
      .from("competition_team_join_requests")
      .select("id, status")
      .eq("team_id", teamId)
      .eq("user_id", userId)
      .eq("status", "pending")
      .maybeSingle();
    if (existing) return remoteSuccess({ status: "already_pending" });

    // Check team + competition validity
    const { data: team } = await supabase
      .from("competition_teams")
      .select("status, competition_id, captain_user_id, opportunities(team_formation_enabled, max_team_size, status)")
      .eq("id", teamId)
      .maybeSingle();
    if (!team || team.status !== "active") return failure(null, new Error("This team is not accepting requests."));

    const opp = (Array.isArray(team.opportunities) ? team.opportunities[0] : team.opportunities) as { team_formation_enabled: boolean; max_team_size: number | null; status: string } | null;
    if (!opp?.team_formation_enabled) return failure(null, new Error("Team formation is not enabled."));
    if (opp?.status !== "published") return failure(null, new Error("This competition is no longer active."));

    // Check competition-level: not already in another team for this competition
    const { data: competitionMembership } = await supabase
      .from("competition_team_members")
      .select("team_id, competition_teams!inner(competition_id,status)")
      .eq("user_id", userId)
      .eq("competition_teams.competition_id", team.competition_id)
      .maybeSingle();
    if (competitionMembership) return failure(null, new Error("You are already in a team for this competition."));

    // Check capacity
    const { count } = await supabase
      .from("competition_team_members")
      .select("id", { count: "exact", head: true })
      .eq("team_id", teamId);
    if (opp?.max_team_size && (count ?? 0) >= opp.max_team_size) {
      return failure(null, new Error("This team is already full."));
    }

    const { data: insertedRequest, error: insertErr } = await supabase
      .from("competition_team_join_requests")
      .insert({
        team_id: teamId,
        user_id: userId,
        status: "pending",
      })
      .select("id")
      .single();
    if (insertErr) return failure(null, insertErr);
    if (insertedRequest?.id) {
      void requestPushDelivery({ kind: "team", requestId: String(insertedRequest.id), event: "join_requested" });
    }
    cue("team");
    return remoteSuccess({ status: "sent" });
  } catch (err) {
    return failure(null, err);
  }
}

export async function getMyJoinRequestStatus(
  teamId: string
): Promise<DataResult<"none" | "pending" | "approved" | "rejected" | "member">> {
  if (!supabase || !isSupabaseConfigured) return remoteSuccess("none");
  try {
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) return remoteSuccess("none");
    const userId = userRes.user.id;

    const { data: member } = await supabase
      .from("competition_team_members")
      .select("id")
      .eq("team_id", teamId)
      .eq("user_id", userId)
      .maybeSingle();
    if (member) return remoteSuccess("member");

    const { data: req } = await supabase
      .from("competition_team_join_requests")
      .select("status")
      .eq("team_id", teamId)
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!req) return remoteSuccess("none");
    return remoteSuccess(req.status as "pending" | "approved" | "rejected");
  } catch {
    return remoteSuccess("none");
  }
}

export async function getPendingTeamJoinRequests(
  teamId: string
): Promise<DataResult<CompetitionTeamJoinRequestRecord[]>> {
  if (!supabase || !isSupabaseConfigured) return remoteSuccess([]);

  try {
    const { data: userRes, error: userError } = await supabase.auth.getUser();
    if (userError || !userRes.user) {
      return failure([], new Error("You must be signed in to view join requests."));
    }

    const { data, error } = await supabase
      .from("competition_team_join_requests")
      .select("id, team_id, user_id, status, created_at")
      .eq("team_id", teamId)
      .eq("status", "pending")
      .order("created_at", { ascending: true });

    if (error) {
      console.error("Join request lookup failed.");
      return failure([], error);
    }

    const requests = data ?? [];

    const profileMap = await fetchTeamProfiles(
      teamId,
      requests.map((request) => String(request.user_id))
    );

    const mapped = requests.map((request) =>
      mapJoinRequest(
        request as Record<string, unknown>,
        profileMap.get(String(request.user_id))
      )
    );

    return remoteSuccess(mapped);
  } catch (err) {
    return failure([], err);
  }
}

export async function approveCompetitionTeamJoinRequest(
  requestId: string
): Promise<DataResult<boolean>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(false, new Error("Authentication required."));
  }

  try {
    const { data: userRes, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userRes.user) {
      return failure(false, new Error("Not authenticated."));
    }

    // Approval is performed by the SECURITY DEFINER database function.
    // The browser must never INSERT directly into competition_team_members:
    // that direct INSERT is what caused the RLS violation.
    const { data, error } = await supabase.rpc("approve_team_join_request", {
      p_request_id: requestId,
    });

    if (error) return failure(false, error);
    if (data === true) {
      void requestPushDelivery({ kind: "team", requestId, event: "join_decided" });
    }
    return remoteSuccess(data === true);
  } catch (err) {
    return failure(false, err);
  }
}

export async function rejectCompetitionTeamJoinRequest(
  requestId: string
): Promise<DataResult<boolean>> {
  if (!supabase || !isSupabaseConfigured) return failure(false, new Error("Authentication required."));
  try {
    const { data: userRes, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userRes.user) return failure(false, new Error("Not authenticated."));
    const captainId = userRes.user.id;

    const { data: req } = await supabase
      .from("competition_team_join_requests")
      .select("id, team_id, status")
      .eq("id", requestId)
      .maybeSingle();
    if (!req || req.status !== "pending") return failure(false, new Error("Request not found or already processed."));

    const { data: team } = await supabase
      .from("competition_teams")
      .select("captain_user_id")
      .eq("id", req.team_id)
      .maybeSingle();
    if (!team || team.captain_user_id !== captainId) {
      return failure(false, new Error("Only the team captain can reject requests."));
    }

    const { error: rejectErr } = await supabase
      .from("competition_team_join_requests")
      .update({ status: "rejected" })
      .eq("id", requestId);
    if (rejectErr) return failure(false, rejectErr);
    void requestPushDelivery({ kind: "team", requestId, event: "join_decided" });
    return remoteSuccess(true);
  } catch (err) {
    return failure(false, err);
  }
}

export async function getFeaturedOpportunities(): Promise<DataResult<OpportunityRecord[]>> {
  if (supabase) {
    try {
      const run = async (extraFilter: string | null) => {
        let query = supabase!
          .from("opportunities")
          .select("*")
          .eq("status", "published")
          .eq("featured", true)
          .order("created_at", { ascending: false })
          .limit(20);
        if (extraFilter) query = query.or(extraFilter);
        return await query;
      };
      // Trending is a public active feed, so it excludes expired listings on the
      // same terms as every other one — an expired competition must not linger
      // here while being gone from FIELD.
      const result = await selectOpenOpportunities(run);
      if (result.error) return failure([], result.error);
      return remoteSuccess((result.data ?? []).map(mapOpportunity).filter(isListingOpen));
    } catch (error) {
      return failure([], error);
    }
  }
  const local = await LocalProvider.getOpportunities();
  return localSuccess(local.filter((o) => o.featured).slice(0, 20));
}

// ==========================================
// GENERAL APPLICATIONS
// ==========================================
export async function submitGeneralApplication(email: string, file: File): Promise<DataResult<boolean>> {
  if (supabase) {
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
      const filePath = `general/${crypto.randomUUID()}-${safeName}`;
      const upload = await supabase.storage.from("general-applications").upload(filePath, file, { upsert: false });
      if (upload.error) return failure(false, upload.error);
      const insert = await supabase.from("general_applications").insert({
        email: email.trim(),
        cv_path: filePath,
        status: "new",
      });
      if (insert.error) return failure(false, insert.error);
      return remoteSuccess(true);
    } catch (err) {
      return failure(false, err);
    }
  }
  const localSubmit = await LocalProvider.submitGeneralApplication(email, file);
  return localSuccess(localSubmit);
}

// ==========================================
// PROFILE ACCESS (student accounts)
// ==========================================
// These functions never accept a user_id from the caller. The owning
// user is always resolved from the live Supabase Auth session, matching
// the production RLS policy (user_id = auth.uid()) already configured
// on public.profiles.

/**
 * Migration 023's two definer paths, and why the client degrades rather than
 * failing when they are absent.
 *
 *   get_own_profile()          the only way to read `gender`, `id`, `created_at`
 *                              and `updated_at` once 023's column grants apply —
 *                              those four stop being grantable to `authenticated`.
 *   get_connected_peer_names() the only way an accepted connection learns a
 *                              private peer's name (approved rule 2).
 *
 * The rollout installs both functions first (023a) and removes privileges last
 * (023c), so a "function does not exist" answer always comes from a database
 * where the broad read still works. Falling back in exactly that case is what
 * lets the client ship before, after or between the two migration halves
 * without a broken window in either direction.
 */
const MISSING_FUNCTION_CODES = ["PGRST202", "42883"];

function isMissingFunctionError(error: unknown): boolean {
  if (!error) return false;
  const code = String((error as { code?: unknown }).code ?? "");
  const message = String((error as { message?: unknown }).message ?? "");
  return MISSING_FUNCTION_CODES.includes(code) || /could not find the function/i.test(message);
}

export async function getCurrentUserProfile(): Promise<DataResult<ProfileRecord | null>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(null, new Error("Supabase authentication is not configured."));
  }
  try {
    const { data: userRes, error: userErr } = await supabase.auth.getUser();
    const user = userRes?.user;
    if (userErr || !user) {
      return failure(null, new Error("You must be signed in to view your profile."));
    }

    // `returns setof public.profiles`, so PostgREST hands back an array.
    const rpc = await supabase.rpc("get_own_profile");
    let row: Record<string, unknown> | null = null;
    if (!rpc.error) {
      const rows = Array.isArray(rpc.data) ? rpc.data : rpc.data ? [rpc.data] : [];
      row = (rows[0] as Record<string, unknown>) ?? null;
    } else if (isMissingFunctionError(rpc.error)) {
      const fallback = await supabase
        .from("profiles")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();
      if (fallback.error) return failure(null, fallback.error);
      row = (fallback.data as Record<string, unknown> | null) ?? null;
    } else {
      return failure(null, rpc.error);
    }

    if (!row) return remoteSuccess(null);

    // A column the reader has no privilege on is omitted from the object rather
    // than returned as null, so an absent `gender` here means the read was
    // filtered — not that the student never answered it. Reporting it as an
    // error keeps the dashboard from rendering a blank field and then asking for
    // a gender the owner already chose.
    if (row.gender === undefined || row.id === undefined) {
      return failure(
        null,
        new Error(
          "Your profile could not be read in full. Sign out and back in; if it persists, profile access is only partly migrated on this project."
        )
      );
    }

    const profile = mapProfile(row);
    // The owner is the one person allowed to see their own number, and it lives
    // in profile_contacts rather than on the profile row.
    const { data: contact } = await supabase
      .from("profile_contacts")
      .select("phone_number")
      .eq("user_id", user.id)
      .maybeSingle();
    profile.phone = contact?.phone_number ? String(contact.phone_number) : null;
    return remoteSuccess(profile);
  } catch (err) {
    return failure(null, err);
  }
}

/**
 * Phone lives in its own table so that no public profile projection can reach
 * it (see migration 011). The owner's upsert is idempotent, and an absent or
 * unchanged value never writes a row.
 */
async function savePhoneNumber(userId: string, phone: string | null | undefined) {
  if (!supabase) return { error: null as unknown };
  const value = normalizePhoneNumber(phone);
  return supabase
    .from("profile_contacts")
    .upsert({ user_id: userId, phone_number: value }, { onConflict: "user_id" });
}

export async function createProfile(input: ProfileInput): Promise<DataResult<ProfileRecord | null>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(null, new Error("Supabase authentication is not configured."));
  }
  try {
    const { data: userRes, error: userErr } = await supabase.auth.getUser();
    const user = userRes?.user;
    if (userErr || !user) {
      return failure(null, new Error("You must be signed in to create a profile."));
    }

    // Validate before any write so an over-limit headline cannot be persisted by
    // a caller that skipped the UI check.
    if (input.headline !== undefined) {
      const headlineError = validateHeadline(input.headline);
      if (headlineError) return failure(null, new Error(headlineError));
    }

    const payload = {
      user_id: user.id, // always the authenticated session's user id
      full_name: input.fullName.trim(),
      college_id: input.collegeId,
      course: input.course.trim(),
      year_of_study: input.yearOfStudy,
      graduation_year: input.graduationYear,
      gender: input.gender,
    };

    // upsert (rather than insert) makes this call idempotent: if the row
    // was already written on a previous attempt but the client lost the
    // response (network hiccup, crash, etc.), the retry merges cleanly
    // instead of hitting the UNIQUE constraint on user_id.
    //
    // No returning projection. Asking the table to hand the row back asks for
    // `gender`, `id` and the timestamps, and after 023c those four are not
    // grantable to `authenticated` at all. The authoritative copy is read once
    // at the end through get_own_profile().
    const result = await supabase.from("profiles").upsert(payload, { onConflict: "user_id" });
    if (result.error) return failure(null, result.error);

    // Instagram and phone sit behind migration 011, so they are written after
    // the core row and never fail it: an account whose project has not applied
    // 011 yet still gets a working profile instead of a broken signup.
    const handle = normalizeInstagramHandle(input.instagramHandle);
    if (handle) {
      const extra = await supabase
        .from("profiles")
        .update({ instagram_handle: handle })
        .eq("user_id", user.id);
      if (extra.error) console.error("Instagram handle could not be saved.");
    }

    // Headline sits behind migration 014. It is written separately so a project
    // that has not applied 014 yet still gets a working account: the failure is
    // logged, and the re-read below reports what the database actually holds
    // rather than echoing back a string that never persisted.
    const headline = normalizeHeadline(input.headline);
    if (input.headline !== undefined) {
      const hl = await supabase.from("profiles").update({ headline }).eq("user_id", user.id);
      if (hl.error) console.error("Headline could not be saved.");
    }

    // A phone number is optional and unverified, so a failure here must not
    // strand a student who already has a working account.
    const contact = await savePhoneNumber(String(user.id), input.phone);
    if (contact.error) console.error("Phone number could not be saved.");

    // Authoritative, owner-scoped re-read (all columns, via the definer path).
    // One request, replacing the row the mutation used to return.
    const refreshed = await getCurrentUserProfile();
    if (refreshed.error) return failure(null, refreshed.error);
    return remoteSuccess(refreshed.data);
  } catch (err) {
    return failure(null, err);
  }
}

// ==========================================
// CIRCLE — STUDENT DIRECTORY
// ------------------------------------------
// The directory projects public.profiles onto the columns that student
// discovery actually needs. Two deliberate omissions:
//   * gender — stored for college reporting, never intended for discovery;
//   * email / auth metadata — profiles is keyed by user_id, and auth.users
//     is never queried from the client.
// Query projections do not enforce privacy; row policies and column grants do.
const DIRECTORY_COLUMNS =
  "user_id, full_name, college_id, course, year_of_study, graduation_year, is_public, avatar_url, instagram_handle, headline, colleges(name)";

const mapStudent = (row: Record<string, unknown>): StudentProfileRecord => ({
  userId: String(row.user_id),
  fullName: String(row.full_name ?? ""),
  collegeId: row.college_id ? String(row.college_id) : "",
  collegeName:
    (row.colleges as { name?: string } | null)?.name ??
    (Array.isArray(row.colleges) ? String((row.colleges as Array<{ name?: string }>)[0]?.name ?? "") : ""),
  course: String(row.course ?? ""),
  yearOfStudy: Number(row.year_of_study ?? 0),
  graduationYear: Number(row.graduation_year ?? 0),
  avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
  isPublic: Boolean(row.is_public),
  headline: row.headline ? String(row.headline) : null,
  instagramHandle: row.instagram_handle ? String(row.instagram_handle) : null,
});

export async function getStudentDirectory(limit = 240): Promise<DataResult<StudentProfileRecord[]>> {
  if (!supabase || !isSupabaseConfigured) return remoteSuccess([]);
  try {
    // Discovery must stay opt-in even when the caller can read additional profiles.
    const { data, error } = await supabase
      .from("profiles")
      .select(DIRECTORY_COLUMNS)
      .eq("is_public", true)
      .order("full_name", { ascending: true })
      .limit(limit);
    if (error) return failure([], error);
    return remoteSuccess((data || []).map((row) => mapStudent(row as Record<string, unknown>)));
  } catch (err) {
    return failure([], err);
  }
}

export async function getStudentProfile(userId: string): Promise<DataResult<StudentProfileRecord | null>> {
  if (!supabase || !isSupabaseConfigured) return remoteSuccess(null);
  try {
    const { data, error } = await supabase
      .from("profiles")
      .select(DIRECTORY_COLUMNS)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) return failure(null, error);
    if (!data) return remoteSuccess(null);
    return remoteSuccess(mapStudent(data as Record<string, unknown>));
  } catch (err) {
    return failure(null, err);
  }
}

export async function updateProfile(input: ProfileInput): Promise<DataResult<ProfileRecord | null>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(null, new Error("Supabase authentication is not configured."));
  }

  try {
    const { data: userRes, error: userErr } = await supabase.auth.getUser();
    const user = userRes?.user;
    if (userErr || !user) {
      return failure(null, new Error("You must be signed in to update your profile."));
    }

    // The word/character limit lives here too, not only in the form, so no
    // caller can bypass it by writing straight through the data layer.
    if (input.headline !== undefined) {
      const headlineError = validateHeadline(input.headline);
      if (headlineError) return failure(null, new Error(headlineError));
    }
    // A completed/edited profile must carry a headline. This guard lives on the
    // update path, not on createProfile: sign-up shares createProfile and must
    // never be blocked by a profile detail.
    if (!normalizeHeadline(input.headline)) {
      return failure(null, new Error("Add a headline before saving. It appears on your public profile."));
    }

    // user_id is intentionally omitted from the payload — it can never be changed.
    const payload = {
      full_name: input.fullName.trim(),
      college_id: input.collegeId,
      course: input.course.trim(),
      year_of_study: input.yearOfStudy,
      graduation_year: input.graduationYear,
      gender: input.gender,
    };

    // No returning projection: see createProfile. `gender`, `id` and the
    // timestamps are read back once, at the end, through get_own_profile().
    const result = await supabase.from("profiles").update(payload).eq("user_id", user.id);
    if (result.error) return failure(null, result.error);

    // Both fields sit behind migration 011 and are written separately so a
    // project that has not applied it yet keeps a working profile editor.
    // `undefined` means "not offered"; a blank string means "clear it".
    if (input.instagramHandle !== undefined) {
      const handle = normalizeInstagramHandle(input.instagramHandle);
      const extra = await supabase
        .from("profiles")
        .update({ instagram_handle: handle })
        .eq("user_id", user.id);
      if (extra.error) console.error("Instagram handle could not be saved.");
    }

    let headlineFailed = false;
    if (input.headline !== undefined) {
      const headline = normalizeHeadline(input.headline);
      const hl = await supabase.from("profiles").update({ headline }).eq("user_id", user.id);
      if (hl.error) headlineFailed = true;
    }

    if (input.phone !== undefined) {
      const phone = normalizePhoneNumber(input.phone);
      const contact = await savePhoneNumber(String(user.id), phone);
      if (contact.error) console.error("Phone number could not be saved.");
    }

    // One authoritative, owner-scoped read for the whole write batch. Its
    // headline is the value the database holds, so a failed headline write is
    // reported without ever echoing back an unpersisted string — and this also
    // covers an unapplied migration 014 (missing column) without claiming
    // success. Core fields persisted above.
    const refreshed = await getCurrentUserProfile();
    if (headlineFailed) {
      console.error("Headline could not be saved.");
      return failure(
        refreshed.data ?? null,
        new Error("Couldn't save your headline. Your other changes were saved. Please try the headline again."),
      );
    }
    if (refreshed.error) return failure(null, refreshed.error);
    return remoteSuccess(refreshed.data);
  } catch (err) {
    return failure(null, err);
  }
}

// ==========================================
// ADMIN AUTHENTICATION
// ==========================================
export async function isCurrentUserAdmin(): Promise<DataResult<boolean>> {
  if (!supabase || !isSupabaseConfigured) {
    return remoteSuccess(false);
  }

  try {
    // 1. Get the current authenticated user from Supabase Auth
    const { data: userResult, error: userError } = await supabase.auth.getUser();
    const user = userResult?.user;
    if (userError || !user) {
      return remoteSuccess(false);
    }

    // 2. Validate against database security definer function is_admin()
    try {
      const { data: rpcIsAdmin, error: rpcError } = await supabase.rpc("is_admin");
      if (!rpcError && typeof rpcIsAdmin === "boolean") {
        if (!rpcIsAdmin) return remoteSuccess(false);
      }
    } catch {
      // Continue to direct admin_users query
    }

    // 3. Verify user exists in public.admin_users with active role = 'admin'
    const result = await supabase
      .from("admin_users")
      .select("id, user_id, role")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();

    if (result.error || !result.data) {
      return remoteSuccess(false);
    }

    return remoteSuccess(true);
  } catch (err) {
    return failure(false, err);
  }
}

// ==========================================
// CONNECTIONS — STUDENT SOCIAL GRAPH
// ==========================================
// public.student_connections (migration 005) is the only source of truth for
// relationships, and it is reachable only with an authenticated session.
// There is deliberately no LocalProvider fallback here: seeded or invented
// friendships would look like a real social graph, so an unconfigured backend
// reads as "no connections" and every write fails loudly instead.
const CONNECTION_COLUMNS = "id, requester_user_id, recipient_user_id, status, created_at";

// Peer ids reach PostgREST filter *strings*, so anything that isn't a uuid is
// rejected before interpolation instead of being smuggled into the query.
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

async function requireSessionUserId(): Promise<string | null> {
  if (!supabase || !isSupabaseConfigured) return null;
  try {
    const { data } = await supabase.auth.getUser();
    return data.user?.id ?? null;
  } catch {
    return null;
  }
}

/** Every row a student can touch is a row they are a participant in. */
async function getMyConnectionRows(userId: string): Promise<{ rows: ConnectionRow[]; error: string | null }> {
  if (!supabase) return { rows: [], error: "Supabase is not configured." };
  const { data, error } = await supabase
    .from("student_connections")
    .select(CONNECTION_COLUMNS)
    .or(`requester_user_id.eq.${userId},recipient_user_id.eq.${userId}`);
  if (error) return { rows: [], error: error.message };
  return { rows: (data || []).map((row) => mapConnectionRow(row as Record<string, unknown>)), error: null };
}

async function findPairRow(userId: string, targetUserId: string): Promise<ConnectionRow | null> {
  if (!supabase || !isUuid(targetUserId)) return null;
  const { data, error } = await supabase
    .from("student_connections")
    .select(CONNECTION_COLUMNS)
    .or(
      `and(requester_user_id.eq.${userId},recipient_user_id.eq.${targetUserId}),` +
        `and(recipient_user_id.eq.${userId},requester_user_id.eq.${targetUserId})`
    )
    .maybeSingle();
  if (error || !data) return null;
  return mapConnectionRow(data as Record<string, unknown>);
}

/**
 * Approved rule 2, in one request: the names of students I hold an **accepted**
 * connection with, including those who kept their profile private. The RPC takes
 * no arguments, so it can only ever describe the caller's own relationships, and
 * it returns `(user_id, full_name)` — no college, course, headline or avatar.
 *
 * Degrades to an empty map when migration 023a is absent or the function is not
 * executable: a missing name path must not break the connections list, which is
 * still correct without it, just less informative for private peers.
 */
export async function getConnectedPeerNames(): Promise<Record<string, string>> {
  if (!supabase) return {};
  const { data, error } = await supabase.rpc("get_connected_peer_names");
  if (error) return {};
  const names: Record<string, string> = {};
  for (const row of (Array.isArray(data) ? data : []) as Record<string, unknown>[]) {
    if (row.user_id && row.full_name) names[String(row.user_id)] = String(row.full_name);
  }
  return names;
}

async function getPeerProfiles(
  userIds: string[]
): Promise<{ profiles: StudentProfileRecord[]; names: Record<string, string>; error: string | null }> {
  if (!supabase || userIds.length === 0) return { profiles: [], names: {}, error: null };
  // One profiles query for the whole list — the directory projection already
  // carries college names through the existing FK embed.
  const { data, error } = await supabase
    .from("profiles")
    .select(DIRECTORY_COLUMNS)
    .in("user_id", userIds);
  if (error) return { profiles: [], names: {}, error: error.message };
  const profiles = (data || []).map((row) => mapStudent(row as Record<string, unknown>));

  // The name path is fetched only when a peer did not resolve, i.e. only for the
  // private profiles rule 2 exists for. When everyone on the list is public this
  // costs nothing extra.
  const resolved = new Set(profiles.map((profile) => profile.userId));
  const names = userIds.some((id) => !resolved.has(id)) ? await getConnectedPeerNames() : {};
  return { profiles, names, error: null };
}

async function listConnectionsByState(
  userId: string,
  wanted: ConnectionRef["state"][]
): Promise<DataResult<ConnectionItem[]>> {
  const mine = await getMyConnectionRows(userId);
  if (mine.error) return failure([], new Error(mine.error));

  const rows = mine.rows.filter((row) => {
    const state = stateOf(row, userId);
    return state !== null && wanted.includes(state);
  });
  if (rows.length === 0) return remoteSuccess([]);

  const peerIds = rows.map((row) => peerUserIdOf(row, userId)).filter((id): id is string => Boolean(id));
  const peers = await getPeerProfiles(peerIds);
  if (peers.error) return failure([], new Error(peers.error));

  return remoteSuccess(assembleConnections(rows, peers.profiles, userId, peers.names));
}

export async function getMyConnections(): Promise<DataResult<ConnectionItem[]>> {
  const userId = await requireSessionUserId();
  if (!userId) return failure([], new Error("You must be signed in to see your connections."));
  return listConnectionsByState(userId, ["accepted"]);
}

export async function getMyPendingRequests(): Promise<DataResult<ConnectionItem[]>> {
  const userId = await requireSessionUserId();
  if (!userId) return failure([], new Error("You must be signed in to see your requests."));
  return listConnectionsByState(userId, ["incoming_pending"]);
}

export async function getMySentRequests(): Promise<DataResult<ConnectionItem[]>> {
  const userId = await requireSessionUserId();
  if (!userId) return failure([], new Error("You must be signed in to see your requests."));
  return listConnectionsByState(userId, ["outgoing_pending"]);
}

/** peer user id -> relationship, for badges across the directory. */
export async function getConnectionStates(): Promise<DataResult<Record<string, ConnectionRef>>> {
  const userId = await requireSessionUserId();
  if (!userId) return remoteSuccess({});
  const mine = await getMyConnectionRows(userId);
  if (mine.error) return failure({}, new Error(mine.error));
  return remoteSuccess(buildConnectionMap(mine.rows, userId));
}

export async function getConnectionSummary(): Promise<DataResult<ConnectionSummary>> {
  const empty: ConnectionSummary = { connections: 0, incomingPending: 0, outgoingPending: 0 };
  const userId = await requireSessionUserId();
  if (!userId) return failure(empty, new Error("You must be signed in."));
  const mine = await getMyConnectionRows(userId);
  if (mine.error) return failure(empty, new Error(mine.error));
  return remoteSuccess(summarise(mine.rows, userId));
}

export async function getConnectionStatus(targetUserId: string): Promise<DataResult<ConnectionRef | null>> {
  const userId = await requireSessionUserId();
  if (!userId || userId === targetUserId) return remoteSuccess(null);
  const row = await findPairRow(userId, targetUserId);
  if (!row) return remoteSuccess(null);
  return remoteSuccess(buildConnectionMap([row], userId)[targetUserId] ?? null);
}

export type ConnectionRequestResult = {
  status: "sent" | "already_pending" | "incoming_request" | "already_connected";
};

export async function sendConnectionRequest(
  targetUserId: string
): Promise<DataResult<ConnectionRequestResult | null>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(null, new Error("Connections need an authenticated Supabase backend."));
  }

  try {
    const userId = await requireSessionUserId();
    if (!userId) return failure(null, new Error("You must be signed in."));
    if (userId === targetUserId) return failure(null, new Error("You can't connect with yourself."));
    if (!isUuid(targetUserId)) return failure(null, new Error("That student profile isn't reachable."));

    const existing = await findPairRow(userId, targetUserId);
    if (existing) {
      const state = stateOf(existing, userId);
      if (state === "accepted") return remoteSuccess({ status: "already_connected" });
      if (state === "outgoing_pending") return remoteSuccess({ status: "already_pending" });
      if (state === "incoming_pending") return remoteSuccess({ status: "incoming_request" });
    }

    const { data: inserted, error } = await supabase
      .from("student_connections")
      .insert({
        requester_user_id: userId,
        recipient_user_id: targetUserId,
        status: "pending",
      })
      .select("id")
      .single();

    if (error) {
      // 23505: the canonical pair index already holds this pair — someone
      // acted on the same relationship a moment before us.
      if (error.code === "23505") return remoteSuccess({ status: "already_pending" });
      return failure(null, error);
    }
    if (inserted?.id) {
      void requestPushDelivery({ kind: "connection", connectionId: String(inserted.id), event: "connection_request" });
    }
    cue("team");
    return remoteSuccess({ status: "sent" });
  } catch (err) {
    return failure(null, err);
  }
}

async function loadOwnConnection(
  connectionId: string
): Promise<{ row: ConnectionRow; userId: string } | { error: string }> {
  if (!supabase || !isSupabaseConfigured) return { error: "Connections need an authenticated Supabase backend." };
  const userId = await requireSessionUserId();
  if (!userId) return { error: "You must be signed in." };

  const { data, error } = await supabase
    .from("student_connections")
    .select(CONNECTION_COLUMNS)
    .eq("id", connectionId)
    .maybeSingle();
  if (error) return { error: error.message };
  if (!data) return { error: "That connection no longer exists." };

  const row = mapConnectionRow(data as Record<string, unknown>);
  if (row.requesterUserId !== userId && row.recipientUserId !== userId) {
    return { error: "You can only change your own connections." };
  }
  return { row, userId };
}

async function deleteConnectionRow(connectionId: string): Promise<DataResult<boolean>> {
  if (!supabase) return failure(false, new Error("Supabase is not configured."));
  const { error } = await supabase.from("student_connections").delete().eq("id", connectionId);
  if (error) return failure(false, error);
  return remoteSuccess(true);
}

export async function acceptConnectionRequest(connectionId: string): Promise<DataResult<boolean>> {
  const found = await loadOwnConnection(connectionId);
  if ("error" in found) return failure(false, new Error(found.error));
  if (found.row.recipientUserId !== found.userId) {
    return failure(false, new Error("Only the student who received this request can accept it."));
  }
  if (found.row.status !== "pending") {
    return failure(false, new Error("This request has already been handled."));
  }

  const { data, error } = await supabase!
    .from("student_connections")
    .update({ status: "accepted" })
    .eq("id", connectionId)
    .eq("status", "pending")
    .select("id");
  if (error) return failure(false, error);
  if (!data || data.length === 0) return failure(false, new Error("This request has already been handled."));
  void requestPushDelivery({ kind: "connection", connectionId, event: "connection_accepted" });
  return remoteSuccess(true);
}

export async function rejectConnectionRequest(connectionId: string): Promise<DataResult<boolean>> {
  const found = await loadOwnConnection(connectionId);
  if ("error" in found) return failure(false, new Error(found.error));
  if (found.row.recipientUserId !== found.userId) {
    return failure(false, new Error("Only the student who received this request can reject it."));
  }
  if (found.row.status !== "pending") {
    return failure(false, new Error("This request has already been handled."));
  }
  // A response from a different tab must never delete a newly accepted connection.
  const { data, error } = await supabase!.from("student_connections").delete()
    .eq("id", connectionId).eq("recipient_user_id", found.userId).eq("status","pending").select("id");
  if (error) return failure(false,error);
  if (!data?.length) return failure(false, new Error("This request has already been handled."));
  return remoteSuccess(true);
}

export async function cancelConnectionRequest(connectionId: string): Promise<DataResult<boolean>> {
  const found = await loadOwnConnection(connectionId);
  if ("error" in found) return failure(false, new Error(found.error));
  if (found.row.requesterUserId !== found.userId) {
    return failure(false, new Error("Only the student who sent this request can cancel it."));
  }
  if (found.row.status !== "pending") {
    return failure(false, new Error("Only a pending request can be cancelled."));
  }
  return deleteConnectionRow(connectionId);
}

export async function removeConnection(connectionId: string): Promise<DataResult<boolean>> {
  const found = await loadOwnConnection(connectionId);
  if ("error" in found) return failure(false, new Error(found.error));
  if (found.row.status !== "accepted") {
    return failure(false, new Error("Use cancel or reject for a pending request."));
  }
  return deleteConnectionRow(connectionId);
}

// ==========================================
// NOTIFICATIONS — STUDENT ACTIVITY
// ==========================================
// Rows in public.student_notifications (migration 006) are written by database
// triggers on activity tables, never by a client, so these readers only
// ever surface what actually happened. There is no LocalProvider fallback: an
// unconfigured backend reports an empty inbox rather than invented activity.
const NOTIFICATION_COLUMNS =
  "id, user_id, type, actor_user_id, connection_id, subject, destination, read_at, created_at, student_connections(status, requester_user_id, recipient_user_id)";

export async function getMyNotifications(limit = 50): Promise<DataResult<NotificationRecord[]>> {
  const userId = await requireSessionUserId();
  if (!userId) return failure([], new Error("You must be signed in to see notifications."));
  if (!supabase) return failure([], new Error("Supabase is not configured."));

  const { data, error } = await supabase
    .from("student_notifications")
    .select(NOTIFICATION_COLUMNS)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) return failure([], new Error(error.message));

  const rows = (data || [])
    .map((row) => mapNotificationRow(row as Record<string, unknown>))
    .filter((row): row is NotificationRow => row !== null);
  if (rows.length === 0) return remoteSuccess([]);

  const actorIds = Array.from(
    new Set(rows.map((row) => row.actorUserId).filter((id): id is string => Boolean(id)))
  );
  const actors = await getPeerProfiles(actorIds);
  // A missing profile must not hide registration or application events.

  return remoteSuccess(assembleNotifications(rows, actors.profiles, actors.names));
}

export async function getUnreadNotificationCount(): Promise<DataResult<number>> {
  const userId = await requireSessionUserId();
  if (!userId) return failure(0, new Error("You must be signed in to see notifications."));
  if (!supabase) return failure(0, new Error("Supabase is not configured."));

  const { count, error } = await supabase
    .from("student_notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .is("read_at", null);
  if (error) return failure(0, new Error(error.message));
  return remoteSuccess(count ?? 0);
}

export async function markNotificationRead(notificationId: string): Promise<DataResult<boolean>> {
  const userId = await requireSessionUserId();
  if (!userId) return failure(false, new Error("You must be signed in."));
  if (!supabase) return failure(false, new Error("Supabase is not configured."));

  // The guard trigger in 006 makes an already-read row reject a second write,
  // so a stale click simply reports back as "already read" instead of lying.
  const { data, error } = await supabase
    .from("student_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId)
    .eq("user_id", userId)
    .is("read_at", null)
    .select("id");
  if (error) return failure(false, new Error(error.message));
  if (!data || data.length === 0) return failure(false, new Error("That notification is already read."));
  return remoteSuccess(true);
}

export async function markAllNotificationsRead(): Promise<DataResult<number>> {
  const userId = await requireSessionUserId();
  if (!userId) return failure(0, new Error("You must be signed in."));
  if (!supabase) return failure(0, new Error("Supabase is not configured."));

  const { data, error } = await supabase
    .from("student_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", userId)
    .is("read_at", null)
    .select("id");
  if (error) return failure(0, new Error(error.message));
  return remoteSuccess(data?.length ?? 0);
}

// ==========================================
// COLLEGE SEARCH AUTOCOMPLETE
// ==========================================
/** Optional link columns store NULL rather than an empty string, and only
 *  http(s) survives — the same rule src/lib/urlSafety.ts applies to every
 *  anchor in the app, enforced here on the way in. */
const optionalUrl = (raw: string | null | undefined): string | null => sanitizeExternalUrl(raw) ?? null;

/** What the navbar's type-ahead needs: enough to identify and link a college. */
export type CollegeSearchResult = {
  id: string;
  name: string;
  slug: string;
  location: string;
  campus: string;
};

/**
 * PostgREST treats % and _ as wildcards inside an ilike pattern, so a user
 * typing either would get surprising matches. They appear in no college name.
 */
function sanitizeSearchTerm(raw: string): string {
  return raw.replace(/[%_]/g, " ").replace(/\s+/g, " ").trim();
}

function toCollegeSearchResult(row: { id?: string; name?: string; slug?: string; location?: string; campus?: string }): CollegeSearchResult {
  return {
    id: String(row.id ?? ""),
    name: String(row.name ?? ""),
    slug: String(row.slug ?? ""),
    location: String(row.location ?? ""),
    campus: String(row.campus ?? ""),
  };
}

/**
 * The directory is searched in the browser because it has to be: an alias like
 * "SRCC" or "IIT Delhi" is not a substring of any stored name, so no SQL LIKE
 * can find it. One fetch per session — the same list the /explore grid already
 * loads — then one index, then every keystroke is answered locally.
 */
let collegeIndexPromise: Promise<{ index: CollegeSearchIndex; configured: boolean }> | null = null;

function collegeDirectoryIndex() {
  if (!collegeIndexPromise) {
    collegeIndexPromise = getColleges()
      .then((result) => ({
        index: buildCollegeSearchIndex(result.data ?? []),
        configured: result.configured,
      }))
      .catch(() => {
        collegeIndexPromise = null;
        return { index: buildCollegeSearchIndex([]), configured: isSupabaseConfigured };
      });
  }
  return collegeIndexPromise;
}

export async function searchColleges(
  query: string,
  limit = 8
): Promise<DataResult<CollegeSearchResult[]>> {
  const term = sanitizeSearchTerm(query);
  if (!term) return remoteSuccess([]);
  const { index, configured } = await collegeDirectoryIndex();
  const matches = scoreCollegeIndex(index, term, limit).map((match) =>
    toCollegeSearchResult(match.college)
  );
  return { data: matches, error: null, configured };
}

// ==========================================
// PUBLIC STUDENT PROFILES (migration 007)
// ==========================================
// A profile is public only when its owner says so. Anonymous visitors reach the
// DIRECTORY_COLUMNS set and nothing else — enforced by column-level grants plus
// the is_public row policy, not by this file.

/** Competition counts per student, for the real JAVLIN level badge. */
export async function getStudentLevels(userIds: string[]): Promise<DataResult<Record<string, number>>> {
  if (!supabase || userIds.length === 0) return remoteSuccess({});
  const { data, error } = await supabase.rpc("get_javlin_levels", { p_user_ids: userIds });
  if (error) return failure({}, error);
  const levels: Record<string, number> = {};
  for (const row of data ?? []) {
    levels[String((row as Record<string, unknown>).student_id)] = Number((row as Record<string, unknown>).competitions ?? 0);
  }
  return remoteSuccess(levels);
}

export async function getStudentLevel(userId: string): Promise<DataResult<number>> {
  if (!supabase) return remoteSuccess(0);
  const { data, error } = await supabase.rpc("get_javlin_level", { p_user_id: userId });
  if (error) return failure(0, error);
  return remoteSuccess(Number(data ?? 0));
}

export async function setProfileVisibility(isPublic: boolean): Promise<DataResult<boolean>> {
  const userId = await requireSessionUserId();
  if (!userId) return failure(false, new Error("You must be signed in to change profile visibility."));
  if (!supabase) return failure(false, new Error("Supabase is not configured."));

  const { error } = await supabase.from("profiles").update({ is_public: isPublic }).eq("user_id", userId);
  if (error) return failure(false, error);
  return remoteSuccess(true);
}

export async function uploadStudentAvatar(file: File): Promise<DataResult<string | null>> {
  const userId = await requireSessionUserId();
  if (!userId) return failure(null, new Error("You must be signed in to upload an avatar."));
  if (!supabase) {
    try {
      return localSuccess(URL.createObjectURL(file));
    } catch {
      return localSuccess(null);
    }
  }

  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
    // The folder IS the owner: migration 007 lets a student write only under
    // their own uid, so the path is a security input, not just tidiness.
    const filePath = `${userId}/${crypto.randomUUID()}-${safeName}`;
    const upload = await supabase.storage.from("student-avatars").upload(filePath, file, {
      upsert: false,
      contentType: file.type || "image/jpeg",
    });
    if (upload.error) return failure(null, upload.error);

    const { data } = supabase.storage.from("student-avatars").getPublicUrl(filePath);
    const saved = await supabase.from("profiles").update({ avatar_url: data.publicUrl }).eq("user_id", userId);
    if (saved.error) return failure(null, saved.error);
    return remoteSuccess(data.publicUrl);
  } catch (err) {
    return failure(null, err);
  }
}

// ==========================================
// MARK — EXTERNAL STUDENT RECORDS (migration 008)
// ==========================================
export const STUDENT_RECORD_CATEGORIES = [
  "internship",
  "achievement",
  "competition",
  "project",
  "certification",
  "leadership",
  "research",
  "fellowship",
  "scholarship",
  "other",
] as const;

export type StudentRecordCategory = (typeof STUDENT_RECORD_CATEGORIES)[number];

export type StudentRecord = {
  id: string;
  userId: string;
  category: StudentRecordCategory;
  title: string;
  organization: string;
  description: string;
  year: number;
  proofUrl: string | null;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
};

export type StudentRecordInput = {
  category: StudentRecordCategory;
  title: string;
  organization: string;
  description: string;
  year: number;
  proofUrl: string;
  isPublic: boolean;
};

const STUDENT_RECORD_COLUMNS =
  "id, user_id, category, title, organization, description, year, proof_url, is_public, created_at, updated_at";

const mapStudentRecord = (row: Record<string, unknown>): StudentRecord => ({
  id: String(row.id),
  userId: String(row.user_id),
  category: (row.category as StudentRecordCategory) ?? "other",
  title: String(row.title ?? ""),
  organization: String(row.organization ?? ""),
  description: String(row.description ?? ""),
  year: Number(row.year ?? 0),
  proofUrl: row.proof_url ? String(row.proof_url) : null,
  isPublic: Boolean(row.is_public),
  createdAt: String(row.created_at ?? ""),
  updatedAt: String(row.updated_at ?? ""),
});

/**
 * RLS decides what comes back: every row for the owner, public rows of public
 * profiles for everyone else. So this same call serves /mark and a visitor's
 * view of somebody else's profile.
 */
export async function getStudentRecords(userId: string): Promise<DataResult<StudentRecord[]>> {
  if (!supabase) return remoteSuccess([]);
  const { data, error } = await supabase
    .from("student_records")
    .select(STUDENT_RECORD_COLUMNS)
    .eq("user_id", userId)
    .order("year", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) return failure([], error);
  return remoteSuccess((data ?? []).map((row) => mapStudentRecord(row as Record<string, unknown>)));
}

export async function createStudentRecord(
  input: StudentRecordInput
): Promise<DataResult<StudentRecord | null>> {
  const userId = await requireSessionUserId();
  if (!userId) return failure(null, new Error("You must be signed in to add a record."));
  if (!supabase) return failure(null, new Error("Supabase is not configured."));

  const title = input.title.trim();
  if (!title) return failure(null, new Error("Give the record a title."));
  const year = Number(input.year);
  if (!Number.isFinite(year) || year < 1990 || year > 2200) {
    return failure(null, new Error("Use a valid year between 1990 and 2200."));
  }

  const { data, error } = await supabase
    .from("student_records")
    .insert({
      user_id: userId,
      category: input.category,
      title,
      organization: input.organization.trim(),
      description: input.description.trim(),
      year,
      proof_url: optionalUrl(input.proofUrl),
      is_public: input.isPublic,
    })
    .select(STUDENT_RECORD_COLUMNS)
    .single();
  if (error) return failure(null, error);
  return remoteSuccess(mapStudentRecord(data as Record<string, unknown>));
}

export async function updateStudentRecord(
  recordId: string,
  input: StudentRecordInput
): Promise<DataResult<StudentRecord | null>> {
  const userId = await requireSessionUserId();
  if (!userId) return failure(null, new Error("You must be signed in to edit a record."));
  if (!supabase) return failure(null, new Error("Supabase is not configured."));

  const { data, error } = await supabase
    .from("student_records")
    .update({
      category: input.category,
      title: input.title.trim(),
      organization: input.organization.trim(),
      description: input.description.trim(),
      year: Number(input.year),
      proof_url: optionalUrl(input.proofUrl),
      is_public: input.isPublic,
    })
    .eq("id", recordId)
    .eq("user_id", userId)
    .select(STUDENT_RECORD_COLUMNS)
    .single();
  if (error) return failure(null, error);
  return remoteSuccess(mapStudentRecord(data as Record<string, unknown>));
}

export async function deleteStudentRecord(recordId: string): Promise<DataResult<boolean>> {
  const userId = await requireSessionUserId();
  if (!userId) return failure(false, new Error("You must be signed in to delete a record."));
  if (!supabase) return failure(false, new Error("Supabase is not configured."));

  const { error } = await supabase.from("student_records").delete().eq("id", recordId).eq("user_id", userId);
  if (error) return failure(false, error);
  return remoteSuccess(true);
}

// ==========================================
// MARK — SKILLS AND EXPERIENCE (migration 019)
// ==========================================
// `student_records` is the evidence trail and carries a ten-value category
// CHECK; a skill and a job are neither, so they live in the two tables 019
// adds. Until that migration is applied these calls fail with a message naming
// the missing relation rather than pretending the write worked.
export type StudentSkill = {
  id: string;
  userId: string;
  name: string;
  source: "self" | "verified";
  isPublic: boolean;
  position: number;
  createdAt: string;
};

export type StudentSkillInput = {
  name: string;
  isPublic: boolean;
};

const STUDENT_SKILL_COLUMNS = "id, user_id, name, source, is_public, position, created_at";

const mapStudentSkill = (row: Record<string, unknown>): StudentSkill => ({
  id: String(row.id),
  userId: String(row.user_id),
  name: String(row.name ?? ""),
  source: row.source === "verified" ? "verified" : "self",
  isPublic: Boolean(row.is_public),
  position: Number(row.position ?? 0),
  createdAt: String(row.created_at ?? ""),
});

export async function getStudentSkills(userId: string): Promise<DataResult<StudentSkill[]>> {
  if (!supabase) return remoteSuccess([]);
  const { data, error } = await supabase
    .from("student_skills")
    .select(STUDENT_SKILL_COLUMNS)
    .eq("user_id", userId)
    .order("position", { ascending: true })
    .order("created_at", { ascending: false });
  if (error) return failure([], error);
  return remoteSuccess((data ?? []).map((row) => mapStudentSkill(row as Record<string, unknown>)));
}

export async function createStudentSkill(
  input: StudentSkillInput
): Promise<DataResult<StudentSkill | null>> {
  const userId = await requireSessionUserId();
  if (!userId) return failure(null, new Error("You must be signed in to add a skill."));
  if (!supabase) return failure(null, new Error("Supabase is not configured."));

  const name = input.name.trim().replace(/\s+/g, " ");
  if (!name) return failure(null, new Error("Give the skill a name."));
  if (name.length > 60) return failure(null, new Error("Keep the skill name to 60 characters."));

  const { data, error } = await supabase
    .from("student_skills")
    .insert({ user_id: userId, name, is_public: input.isPublic })
    .select(STUDENT_SKILL_COLUMNS)
    .single();
  // The unique index is on (user_id, lower(name)), so a second "Python" is a
  // constraint violation and not something to show the student as a stack trace.
  if (error) {
    if ((error as { code?: string }).code === "23505") {
      return failure(null, new Error(`You already list ${name}.`));
    }
    return failure(null, error);
  }
  return remoteSuccess(mapStudentSkill(data as Record<string, unknown>));
}

export async function deleteStudentSkill(skillId: string): Promise<DataResult<boolean>> {
  const userId = await requireSessionUserId();
  if (!userId) return failure(false, new Error("You must be signed in to remove a skill."));
  if (!supabase) return failure(false, new Error("Supabase is not configured."));

  const { error } = await supabase.from("student_skills").delete().eq("id", skillId).eq("user_id", userId);
  if (error) return failure(false, error);
  return remoteSuccess(true);
}

export type StudentExperience = {
  id: string;
  userId: string;
  role: string;
  organization: string;
  period: string;
  location: string;
  description: string;
  isCurrent: boolean;
  isPublic: boolean;
  position: number;
  createdAt: string;
};

export type StudentExperienceInput = {
  role: string;
  organization: string;
  period: string;
  /** Optional: the column is nullable and the CIRCLE form does not ask for it. */
  location?: string;
  isPublic: boolean;
};

const STUDENT_EXPERIENCE_COLUMNS =
  "id, user_id, role, organization, period, location, description, is_current, is_public, position, created_at";

const mapStudentExperience = (row: Record<string, unknown>): StudentExperience => ({
  id: String(row.id),
  userId: String(row.user_id),
  role: String(row.role ?? ""),
  organization: String(row.organization ?? ""),
  period: String(row.period ?? ""),
  location: String(row.location ?? ""),
  description: String(row.description ?? ""),
  isCurrent: Boolean(row.is_current),
  isPublic: Boolean(row.is_public),
  position: Number(row.position ?? 0),
  createdAt: String(row.created_at ?? ""),
});

export async function getStudentExperience(userId: string): Promise<DataResult<StudentExperience[]>> {
  if (!supabase) return remoteSuccess([]);
  const { data, error } = await supabase
    .from("student_experience")
    .select(STUDENT_EXPERIENCE_COLUMNS)
    .eq("user_id", userId)
    .order("position", { ascending: true })
    .order("created_at", { ascending: false });
  if (error) return failure([], error);
  return remoteSuccess((data ?? []).map((row) => mapStudentExperience(row as Record<string, unknown>)));
}

export async function createStudentExperience(
  input: StudentExperienceInput
): Promise<DataResult<StudentExperience | null>> {
  const userId = await requireSessionUserId();
  if (!userId) return failure(null, new Error("You must be signed in to add experience."));
  if (!supabase) return failure(null, new Error("Supabase is not configured."));

  const role = input.role.trim().replace(/\s+/g, " ");
  if (!role) return failure(null, new Error("Say what the role was."));
  if (role.length > 120) return failure(null, new Error("Keep the role to 120 characters."));
  const organization = input.organization.trim();
  if (organization.length > 160) return failure(null, new Error("Keep the organisation to 160 characters."));

  const { data, error } = await supabase
    .from("student_experience")
    .insert({
      user_id: userId,
      role,
      organization,
      period: input.period.trim() || null,
      location: (input.location ?? "").trim() || null,
      is_public: input.isPublic,
    })
    .select(STUDENT_EXPERIENCE_COLUMNS)
    .single();
  if (error) return failure(null, error);
  return remoteSuccess(mapStudentExperience(data as Record<string, unknown>));
}

export async function deleteStudentExperience(experienceId: string): Promise<DataResult<boolean>> {
  const userId = await requireSessionUserId();
  if (!userId) return failure(false, new Error("You must be signed in to remove experience."));
  if (!supabase) return failure(false, new Error("Supabase is not configured."));

  const { error } = await supabase
    .from("student_experience")
    .delete()
    .eq("id", experienceId)
    .eq("user_id", userId);
  if (error) return failure(false, error);
  return remoteSuccess(true);
}

// ==========================================
// PULSE POSTS (migration 009)
// ==========================================
export const PULSE_POST_CATEGORIES = [
  "announcement",
  "campus_story",
  "opportunity_alert",
  "results",
  "interview",
  "guide",
] as const;

export type PulsePostCategory = (typeof PULSE_POST_CATEGORIES)[number];

export type PulsePostRecord = {
  id: string;
  title: string;
  summary: string;
  content: string;
  category: PulsePostCategory;
  imageUrl: string | null;
  externalUrl: string | null;
  status: "draft" | "published";
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PulsePostInput = {
  title: string;
  summary: string;
  content: string;
  category: PulsePostCategory;
  imageUrl: string;
  externalUrl: string;
  status: "draft" | "published";
};

const PULSE_POST_COLUMNS =
  "id, title, summary, content, category, image_url, external_url, status, published_at, created_at, updated_at";

const mapPulsePost = (row: Record<string, unknown>): PulsePostRecord => ({
  id: String(row.id),
  title: String(row.title ?? ""),
  summary: String(row.summary ?? ""),
  content: String(row.content ?? ""),
  category: (row.category as PulsePostCategory) ?? "announcement",
  imageUrl: row.image_url ? String(row.image_url) : null,
  externalUrl: row.external_url ? String(row.external_url) : null,
  status: (row.status as "draft" | "published") ?? "draft",
  publishedAt: row.published_at ? String(row.published_at) : null,
  createdAt: String(row.created_at ?? ""),
  updatedAt: String(row.updated_at ?? ""),
});

/** Homepage and /pulse read this. RLS hides drafts, so no status filter here. */
export async function getPulsePosts(limit = 12): Promise<DataResult<PulsePostRecord[]>> {
  if (!supabase) return remoteSuccess([]);
  const { data, error } = await supabase
    .from("pulse_posts")
    .select(PULSE_POST_COLUMNS)
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(limit);
  if (error) return failure([], error);
  return remoteSuccess((data ?? []).map((row) => mapPulsePost(row as Record<string, unknown>)));
}

/** Admin list: sees drafts too, because is_admin() widens the policy. */
export async function getAdminPulsePosts(): Promise<DataResult<PulsePostRecord[]>> {
  if (!supabase) return remoteSuccess([]);
  const { data, error } = await supabase
    .from("pulse_posts")
    .select(PULSE_POST_COLUMNS)
    .order("updated_at", { ascending: false });
  if (error) return failure([], error);
  return remoteSuccess((data ?? []).map((row) => mapPulsePost(row as Record<string, unknown>)));
}

export async function savePulsePost(
  input: PulsePostInput,
  id?: string
): Promise<DataResult<PulsePostRecord | null>> {
  if (!supabase) return failure(null, new Error("Supabase is not configured."));
  const userId = await requireSessionUserId();
  if (!userId) return failure(null, new Error("You must be signed in to publish to PULSE."));

  const title = input.title.trim();
  if (!title) return failure(null, new Error("A Pulse post needs a title."));

  const payload = {
    title,
    summary: input.summary.trim(),
    content: input.content.trim(),
    category: input.category,
    image_url: optionalUrl(input.imageUrl),
    external_url: optionalUrl(input.externalUrl),
    status: input.status,
  };

  // Publishing stamps the feed order; unpublishing leaves the original stamp.
  const { data, error } = id
    ? await supabase
        .from("pulse_posts")
        .update({ ...payload, published_at: input.status === "published" ? new Date().toISOString() : undefined })
        .eq("id", id)
        .select(PULSE_POST_COLUMNS)
        .single()
    : await supabase
        .from("pulse_posts")
        .insert({ ...payload, published_at: input.status === "published" ? new Date().toISOString() : null, author_user_id: userId })
        .select(PULSE_POST_COLUMNS)
        .single();

  if (error) return failure(null, error);
  return remoteSuccess(mapPulsePost(data as Record<string, unknown>));
}

/** Only clears the stamp when a post really does go back to draft. */
export async function setPulsePostStatus(id: string, status: "draft" | "published"): Promise<DataResult<boolean>> {
  if (!supabase) return failure(false, new Error("Supabase is not configured."));
  const patch =
    status === "published"
      ? { status, published_at: new Date().toISOString() }
      : { status };
  const { error } = await supabase.from("pulse_posts").update(patch).eq("id", id);
  if (error) return failure(false, error);
  return remoteSuccess(true);
}

export async function deletePulsePost(id: string): Promise<DataResult<boolean>> {
  if (!supabase) return failure(false, new Error("Supabase is not configured."));
  const { error } = await supabase.from("pulse_posts").delete().eq("id", id);
  if (error) return failure(false, error);
  return remoteSuccess(true);
}

export async function uploadPulseImage(file: File): Promise<DataResult<string | null>> {
  if (!supabase) {
    try {
      return localSuccess(URL.createObjectURL(file));
    } catch {
      return localSuccess(null);
    }
  }
  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
    const filePath = `pulse/${crypto.randomUUID()}-${safeName}`;
    const upload = await supabase.storage.from("pulse-media").upload(filePath, file, {
      upsert: true,
      contentType: file.type || "image/jpeg",
    });
    if (upload.error) return failure(null, upload.error);
    const { data } = supabase.storage.from("pulse-media").getPublicUrl(filePath);
    return remoteSuccess(data.publicUrl);
  } catch (err) {
    return failure(null, err);
  }
}

// ==========================================
// HOMEPAGE ANIMATION (migration 012)
// ==========================================

export const HOMEPAGE_ANIMATION_BUCKET = "homepage-animations";

/** Mirrors the extension allowlist the storage INSERT policy enforces. */
export const HOMEPAGE_ANIMATION_TYPES = ["image/gif", "image/webp", "image/png", "image/jpeg"];

export type HomepageAnimationRecord = {
  id: string;
  title: string;
  /** Storage object key — needed so deleting the row can delete the file. */
  filePath: string;
  fileUrl: string;
  enabled: boolean;
  updatedAt: string;
};

function mapHomepageAnimation(row: Record<string, unknown>): HomepageAnimationRecord {
  return {
    id: String(row.id),
    title: String(row.title ?? "Homepage animation"),
    filePath: String(row.file_path ?? ""),
    fileUrl: String(row.file_url ?? ""),
    enabled: row.enabled === true,
    updatedAt: String(row.updated_at ?? ""),
  };
}

// The header asks for this on every mount. One cached result means a
// re-render cannot turn into a query, and a project that has not applied 012
// yet caches its single "no animation" answer instead of retrying on every
// navigation.
let activeAnimationResult: Promise<DataResult<HomepageAnimationRecord | null>> | null = null;

export function getActiveHomepageAnimation(): Promise<DataResult<HomepageAnimationRecord | null>> {
  if (!activeAnimationResult) activeAnimationResult = loadActiveHomepageAnimation();
  return activeAnimationResult;
}

async function loadActiveHomepageAnimation(): Promise<DataResult<HomepageAnimationRecord | null>> {
  if (!supabase || !isSupabaseConfigured) return localSuccess(null);
  try {
    const result = await supabase
      .from("homepage_animations")
      .select("id, title, file_path, file_url, enabled, updated_at")
      .eq("enabled", true)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    // No table yet, or no enabled row: both mean "show nothing", which is the
    // documented empty state rather than an error the header should surface.
    if (result.error) return localSuccess(null);
    return remoteSuccess(result.data ? mapHomepageAnimation(result.data as Record<string, unknown>) : null);
  } catch {
    return localSuccess(null);
  }
}

/** Called after any admin change so the header agrees with the database. */
export function resetHomepageAnimationCache(): void {
  activeAnimationResult = null;
}

export async function getAdminHomepageAnimations(): Promise<DataResult<HomepageAnimationRecord[]>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure([], new Error("Admin access requires an authenticated Supabase backend."));
  }
  try {
    const result = await supabase
      .from("homepage_animations")
      .select("id, title, file_path, file_url, enabled, updated_at")
      .order("updated_at", { ascending: false });
    if (result.error) return failure([], result.error);
    return remoteSuccess((result.data || []).map((row) => mapHomepageAnimation(row as Record<string, unknown>)));
  } catch (err) {
    return failure([], err);
  }
}

/**
 * Uploads the file and records it as a retired row. Activating is deliberately
 * a separate step, because the database permits at most one enabled row and a
 * single client call that both inserted-enabled and disabled-the-previous would
 * have a window where two are live.
 */
export async function uploadHomepageAnimation(
  file: File,
  title?: string,
): Promise<DataResult<HomepageAnimationRecord | null>> {
  const userId = await requireSessionUserId();
  if (!userId) return failure(null, new Error("You must be signed in to upload a homepage animation."));
  if (!supabase) return failure(null, new Error("Supabase is not configured."));
  if (!HOMEPAGE_ANIMATION_TYPES.includes(file.type)) {
    return failure(null, new Error("Use a GIF, WebP, PNG or JPEG image."));
  }

  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
    const filePath = `${crypto.randomUUID()}-${safeName}`;
    const upload = await supabase.storage.from(HOMEPAGE_ANIMATION_BUCKET).upload(filePath, file, {
      upsert: false,
      contentType: file.type,
    });
    if (upload.error) return failure(null, upload.error);

    const { data: publicData } = supabase.storage.from(HOMEPAGE_ANIMATION_BUCKET).getPublicUrl(filePath);
    const inserted = await supabase
      .from("homepage_animations")
      .insert({
        title: (title || file.name).slice(0, 120),
        file_path: filePath,
        file_url: publicData.publicUrl,
        enabled: false,
      })
      .select("id, title, file_path, file_url, enabled, updated_at")
      .single();
    if (inserted.error) {
      // The row did not land, so the file would be orphaned in the bucket.
      void supabase.storage.from(HOMEPAGE_ANIMATION_BUCKET).remove([filePath]);
      return failure(null, inserted.error);
    }
    resetHomepageAnimationCache();
    return remoteSuccess(mapHomepageAnimation(inserted.data as Record<string, unknown>));
  } catch (err) {
    return failure(null, err);
  }
}

export async function setActiveHomepageAnimation(id: string): Promise<DataResult<boolean>> {
  if (!supabase) return failure(false, new Error("Supabase is not configured."));
  const result = await supabase.rpc("set_active_homepage_animation", { p_id: id });
  if (result.error) return failure(false, result.error);
  resetHomepageAnimationCache();
  return remoteSuccess(true);
}

export async function setHomepageAnimationEnabled(id: string, enabled: boolean): Promise<DataResult<boolean>> {
  if (!supabase) return failure(false, new Error("Supabase is not configured."));
  // Enabling goes through the RPC so the previous row is retired atomically;
  // turning the live one off is a single-row update.
  if (enabled) return setActiveHomepageAnimation(id);
  const result = await supabase.from("homepage_animations").update({ enabled: false }).eq("id", id);
  if (result.error) return failure(false, result.error);
  resetHomepageAnimationCache();
  return remoteSuccess(true);
}

export async function deleteHomepageAnimation(id: string): Promise<DataResult<boolean>> {
  if (!supabase) return failure(false, new Error("Supabase is not configured."));
  try {
    const existing = await supabase
      .from("homepage_animations")
      .select("file_path")
      .eq("id", id)
      .maybeSingle();
    if (existing.error) return failure(false, existing.error);

    const removed = await supabase.from("homepage_animations").delete().eq("id", id);
    if (removed.error) return failure(false, removed.error);

    const filePath = existing.data ? String((existing.data as Record<string, unknown>).file_path ?? "") : "";
    if (filePath) void supabase.storage.from(HOMEPAGE_ANIMATION_BUCKET).remove([filePath]);
    resetHomepageAnimationCache();
    return remoteSuccess(true);
  } catch (err) {
    return failure(false, err);
  }
}

// ==========================================
// FIELD 2.0 — DEADLINES, REGISTRATION, ROSTERS (migration 013)
// ==========================================

export type CompetitionRegistrationStatus = "registered" | "incomplete" | "withdrawn";

export type MyCompetitionRegistration = {
  submitted: boolean;
  teamName: string;
  memberCount: number;
  captain: boolean;
  registrationId: string;
  registrationType: "solo" | "team";
  status: CompetitionRegistrationStatus;
  teamId: string | null;
  registeredAt: string;
};

/** A team open for recruitment. Deliberately carries no member identity at all. */
export type DiscoverableCompetitionTeam = {
  id: string;
  name: string;
  memberCount: number;
  placesAvailable: number | null;
  recruiting: boolean;
};

export type CompetitionRosterEntry = {
  userId: string;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  role: "captain" | "member";
};

/** Admin-only. Never returned to a non-admin, and never rendered publicly. */
export type CompetitionRegistrationRecord = {
  registrationId: string;
  registrationType: "solo" | "team";
  status: CompetitionRegistrationStatus;
  registeredAt: string;
  contestantName: string | null;
  contestantEmail: string | null;
  contestantPhone: string | null;
  teamId: string | null;
  teamName: string | null;
  captainName: string | null;
  roster: CompetitionRosterEntry[];
};

/**
 * A listing is open when it is published and its deadline has not passed.
 *
 * This mirrors `competition_registration_open()` in the database so the UI and
 * the server reach the same verdict from the same data. It is a presentation
 * helper only — every write below is still authorised server-side, because a
 * client clock is not a security boundary.
 */
export function isListingOpen(
  opportunity: Pick<OpportunityRecord, "status" | "deadlineAt" | "deadline">,
  now: number = Date.now()
): boolean {
  if (opportunity.status !== "published") return false;
  const instant = deadlineInstant(opportunity.deadlineAt, opportunity.deadline);
  return instant === null || now < instant;
}

/**
 * PostgREST filter that hides an expired listing.
 *
 * A null deadline means "rolling", which is open — not expired — so it is kept.
 */
function openListingFilter(): string {
  return `deadline_effective.is.null,deadline_effective.gt.${new Date().toISOString()}`;
}

/**
 * Whether this project's database has the 013 deadline column.
 *
 * The homepage issues four opportunity queries in parallel. If each had to be
 * rejected by PostgREST before falling back, the page would repeat the same
 * known failure four times over, so one probe answers for all of them. Its
 * verdict is then kept for the rest of the tab session, because the probe is
 * itself a rejected query and measured cold it costs about as much as the feeds
 * it protects — a toll worth paying once per visit rather than once per page.
 *
 * Deliberately sessionStorage rather than localStorage: a stored "no" has to
 * expire on its own, or a visitor whose tab remembered the answer before
 * migration 013 was applied would never use the server-side filter again.
 */
const DEADLINE_COLUMN_KEY = "javlin.deadline-effective.available";
let deadlineColumnProbe: Promise<boolean> | null = null;

function cachedDeadlineColumnVerdict(): boolean | null {
  try {
    const stored = window.sessionStorage.getItem(DEADLINE_COLUMN_KEY);
    if (stored === "1") return true;
    if (stored === "0") return false;
  } catch {
    /* private mode: fall through to probing */
  }
  return null;
}

function deadlineColumnAvailable(): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured) return Promise.resolve(false);
  const cached = cachedDeadlineColumnVerdict();
  if (cached !== null) return Promise.resolve(cached);
  if (!deadlineColumnProbe) {
    // PostgREST builders are thenables rather than promises, so wrap before
    // chaining — `.catch` does not exist on what they return.
    deadlineColumnProbe = Promise.resolve(
      supabase.from("opportunities").select("deadline_effective").limit(1)
    )
      .then((result) => {
        const available = !result.error || !/deadline_effective/i.test(result.error.message);
        try {
          window.sessionStorage.setItem(DEADLINE_COLUMN_KEY, available ? "1" : "0");
        } catch {
          /* the in-memory answer still stands for this page */
        }
        return available;
      })
      .catch(() => false);
  }
  return deadlineColumnProbe;
}

/**
 * Migration 013 adds `deadline_effective`. Until it is applied, filtering on
 * that column fails outright, and the wrong failure mode would be an empty
 * FIELD page. So: ask the database once whether it can filter, use the
 * authoritative server-side filter when it can, and let `isListingOpen` do the
 * hiding when it cannot. The client-side filter runs either way, so an expired
 * listing is absent from every public feed on both paths.
 */
async function selectOpenOpportunities(
  run: (extraFilter: string | null) => Promise<{ data: Record<string, unknown>[] | null; error: { message: string; code?: string } | null }>
) {
  if (await deadlineColumnAvailable()) return run(openListingFilter());
  return run(null);
}

/**
 * Which registration paths a competition offers.
 *
 * Driven entirely by the configured team size, so a competition that needs a
 * crew of four never offers a solo button. A competition with no team formation
 * at all offers neither — it is an application, not an entry.
 */
export function competitionRegistrationOptions(opportunity: OpportunityRecord): {
  solo: boolean;
  createTeam: boolean;
  joinTeam: boolean;
} {
  const min = opportunity.minTeamSize ?? null;
  const max = opportunity.maxTeamSize ?? null;

  if (!opportunity.teamFormationEnabled) {
    return { solo: false, createTeam: false, joinTeam: false };
  }
  // Teams of two or more cannot admit a solo entry by definition.
  if (min !== null && min >= 2) {
    return { solo: false, createTeam: true, joinTeam: true };
  }
  // min 1 (or unset) with room above one means both paths are legitimate.
  if (max !== null && max > 1) {
    return { solo: true, createTeam: true, joinTeam: true };
  }
  return { solo: true, createTeam: false, joinTeam: false };
}

export async function registerForCompetitionSolo(
  competitionId: string
): Promise<DataResult<string | null>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(null, new Error("You must be signed in to register."));
  }
  try {
    const { data, error } = await supabase.rpc("register_for_competition_solo", {
      p_competition_id: competitionId,
    });
    if (error) return failure(null, error);
    return remoteSuccess(data ? String(data) : null);
  } catch (err) {
    return failure(null, err);
  }
}

export async function submitCompetitionTeamRegistration(
  teamId: string
): Promise<DataResult<string | null>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure(null, new Error("You must be signed in to register a team."));
  }
  try {
    const { data, error } = await supabase.rpc("submit_competition_team_registration", {
      p_team_id: teamId,
    });
    if (error) return failure(null, error);
    return remoteSuccess(data ? String(data) : null);
  } catch (err) {
    return failure(null, err);
  }
}

export async function withdrawCompetitionRegistration(
  registrationId: string
): Promise<DataResult<boolean>> {
  if (!supabase) return failure(false, new Error("Supabase is not configured."));
  const { error } = await supabase.rpc("withdraw_competition_registration", {
    p_registration_id: registrationId,
  });
  if (error) return failure(false, error);
  return remoteSuccess(error === null);
}

export async function getMyCompetitionRegistration(
  competitionId: string
): Promise<DataResult<MyCompetitionRegistration | null>> {
  if (!supabase || !isSupabaseConfigured) return localSuccess(null);
  try {
    const { data, error } = await supabase.rpc("my_competition_registration", {
      p_competition_id: competitionId,
    });
    if (error) return failure(null, error);
    if (!data || typeof data !== "object") return remoteSuccess(null);
    const row = data as Record<string, unknown>;
    if (!row.registrationId) return localSuccess(null);
    return remoteSuccess({
      registrationId: String(row.registrationId),
      registrationType: row.registrationType === "team" ? "team" : "solo",
      status: row.status === "withdrawn" ? "withdrawn" : row.status === "incomplete" ? "incomplete" : "registered",
      submitted: row.submitted === true,
      teamName: String(row.teamName ?? ""),
      memberCount: Number(row.memberCount ?? 0),
      captain: row.captain === true,
      teamId: row.teamId ? String(row.teamId) : null,
      registeredAt: String(row.registeredAt ?? ""),
    });
  } catch (error) {
    return failure(null, error);
  }
}

export type MyCompetitionRegistrationSummary = {
  progress: "incomplete" | "registered" | "submitted";
  liveRound?: string;
  roundCount?: number;
  registrationId: string;
  competitionId: string;
  title: string;
  organization: string;
  registrationType: "solo" | "team";
  teamId: string | null;
  registeredAt: string;
  deadline: string | null;
  deadlineAt: string | null;
};

/**
 * The signed-in student's own submitted competition registrations.
 *
 * Reads public.competition_registrations (migration 013) directly through the
 * authenticated client. Its RLS policy already limits rows to those where the
 * caller is the participant or a member of the registered team, so this query
 * cannot widen that access — no filter here bypasses RLS. Withdrawn entries are
 * excluded. Competition name and organizer come from the embedded opportunities
 * row, which RLS returns only for published listings; a missing embed simply
 * means those fields are unavailable, never that the registration is invented.
 */
export async function getMyCompetitionRegistrations(): Promise<
  DataResult<MyCompetitionRegistrationSummary[]>
> {
  if (!supabase || !isSupabaseConfigured) return remoteSuccess([]);
  try {
    const { data, error } = await supabase
      .from("competition_registrations")
      .select(
        "id, competition_id, status, registration_type, team_id, registered_at, competition_round_entries(submitted_at), opportunities(id, title, organization, deadline, deadline_at, rounds)"
      )
      .in("status", ["registered","incomplete"])
      .order("registered_at", { ascending: false });
    if (error) return failure([], error);

    // Show the newest entry once, including for legacy competitions with multiple records.
    const byCompetition = new Map<string, MyCompetitionRegistrationSummary>();
    for (const raw of data ?? []) {
      const row = raw as Record<string, unknown>;
      const competitionId = String(row.competition_id ?? "");
      if (!competitionId || byCompetition.has(competitionId)) continue;
      const opp = (row.opportunities as Record<string, unknown> | null) ?? null;
      const stages = Array.isArray(opp?.rounds) ? opp.rounds : [];
      const live = stages.findIndex(round => round?.phase === "live");
      byCompetition.set(competitionId, {
        progress: row.status === "incomplete" ? "incomplete" :
          Array.isArray(row.competition_round_entries) && row.competition_round_entries.some(e => e.submitted_at) ? "submitted" : "registered",
        roundCount: stages.length,
        liveRound: live < 0 ? undefined : String(stages[live]?.title || "Round " + (live+1)),
        registrationId: String(row.id ?? ""),
        competitionId,
        title: opp ? String(opp.title ?? "") : "",
        organization: opp ? String(opp.organization ?? "") : "",
        registrationType: row.registration_type === "team" ? "team" : "solo",
        teamId: row.team_id ? String(row.team_id) : null,
        registeredAt: String(row.registered_at ?? ""),
        deadline: opp?.deadline ? String(opp.deadline) : null,
        deadlineAt: opp?.deadline_at ? String(opp.deadline_at) : null,
      });
    }
    return remoteSuccess([...byCompetition.values()]);
  } catch (err) {
    return failure([], err);
  }
}

/** Registered teams only — a team still looking for members is not an entry. */
export async function getCompetitionRegisteredTeamCount(
  competitionId: string
): Promise<DataResult<number>> {
  if (!supabase) return failure(0, new Error("No backend is configured."));
  const { data, error } = await supabase.rpc("competition_registered_team_count", {
    p_competition_id: competitionId,
  });
  // A failed count is reported as a failure rather than folded into zero: "no
  // teams have registered yet" and "this project has not applied migration 013"
  // look identical to a student and mean very different things.
  if (error) return failure(0, error);
  return remoteSuccess(Number(data ?? 0));
}

export async function getDiscoverableCompetitionTeams(
  competitionId: string
): Promise<DataResult<DiscoverableCompetitionTeam[]>> {
  if (!supabase) return remoteSuccess([]);
  const { data, error } = await supabase.rpc("competition_discoverable_teams", {
    p_competition_id: competitionId,
  });
  if (error) return failure([], error);
  return remoteSuccess(
    ((data ?? []) as Record<string, unknown>[]).map((row) => ({
      id: String(row.id),
      name: String(row.name),
      memberCount: Number(row.member_count ?? 0),
      placesAvailable: row.places_available == null ? null : Number(row.places_available),
      recruiting: Boolean(row.recruiting),
    }))
  );
}

/**
 * Admin registration records for one competition, including contact details.
 *
 * The function behind this raises unless public.is_admin() is true, so a
 * non-admin gets an error rather than an empty-but-suspicious success. Personal
 * data is read live from auth and profile_contacts at call time and is never
 * copied into a publicly selectable column.
 */
export async function getCompetitionRegistrationRecords(
  competitionId: string
): Promise<DataResult<CompetitionRegistrationRecord[]>> {
  if (!supabase || !isSupabaseConfigured) {
    return failure([], new Error("Admin access requires an authenticated Supabase backend."));
  }
  try {
    const { data, error } = await supabase.rpc("competition_registration_records", {
      p_competition_id: competitionId,
    });
    if (error) return failure([], error);
    return remoteSuccess(
      ((data ?? []) as Record<string, unknown>[]).map((row) => ({
        registrationId: String(row.registration_id),
        registrationType: row.registration_type === "team" ? "team" : "solo",
        status: row.registration_status === "withdrawn" ? "withdrawn" : row.registration_status === "incomplete" ? "incomplete" : "registered",
        registeredAt: String(row.registered_at ?? ""),
        contestantName: row.contestant_name ? String(row.contestant_name) : null,
        contestantEmail: row.contestant_email ? String(row.contestant_email) : null,
        contestantPhone: row.contestant_phone ? String(row.contestant_phone) : null,
        teamId: row.team_id ? String(row.team_id) : null,
        teamName: row.team_name ? String(row.team_name) : null,
        captainName: row.captain_name ? String(row.captain_name) : null,
        roster: Array.isArray(row.roster)
          ? (row.roster as Record<string, unknown>[]).map((entry) => ({
              userId: String(entry.user_id ?? ""),
              fullName: entry.full_name ? String(entry.full_name) : null,
              email: entry.email ? String(entry.email) : null,
              phone: entry.phone ? String(entry.phone) : null,
              role: entry.role === "captain" ? "captain" : "member",
            }))
          : [],
      }))
    );
  } catch (err) {
    return failure([], err);
  }
}

// ==========================================
// USER PREFERENCES (migration 015)
// ==========================================

/**
 * Owner-scoped filter and sort preferences.
 *
 * One row per user in `public.user_preferences`, readable and writable only by
 * that user (RLS in migration 015). The value is an opaque object the caller
 * validates — see `lib/opportunityFilters.sanitizeFilters` — so a stale or
 * hand-edited blob can never reach the feed unfiltered.
 *
 * Nothing here is a security boundary: preferences only shape what the owner
 * already sees, and every listing read is still gated by the opportunities
 * policies.
 */

export type StoredPreferenceObject = Record<string, unknown>;

const PREFERENCES_TABLE = "user_preferences";

/**
 * Whether this project has applied migration 015.
 *
 * A missing table is the expected state until the owner applies it, and the
 * answer is cached for the session in memory (not storage) so applying the
 * migration takes effect on the next visit rather than never. A failure to
 * read or write is not an error the student needs to see — preferences just
 * stay in this browser.
 */
let preferencesTablePresent: boolean | null = null;

function preferenceWriteRejected(error: { message?: string } | null | undefined): boolean {
  const message = String(error?.message ?? "");
  return /user_preferences|relation .* does not exist|does not exist|incomplete|schema cache/i.test(message);
}

/**
 * The three outcomes that matter to the caller, kept explicit rather than
 * folded into `DataResult`: "unavailable" means there is no account store to
 * talk to (no backend, or migration 015 not applied), which is a different
 * instruction than "available, this student has saved nothing yet".
 */
export type UserPreferencesRead =
  | { status: "ok"; filters: StoredPreferenceObject | null }
  | { status: "unavailable"; error: string }
  | { status: "error"; error: string };

export type UserPreferencesWrite =
  | { status: "ok" }
  | { status: "unavailable"; error: string }
  | { status: "error"; error: string };

function describeError(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err !== null && "message" in err) return String((err as { message: unknown }).message);
  return String(err);
}

export async function getUserPreferences(userId: string): Promise<UserPreferencesRead> {
  if (!supabase || !isSupabaseConfigured) return { status: "unavailable", error: "No backend configured" };
  if (preferencesTablePresent === false) return { status: "unavailable", error: "Preferences table unavailable" };
  try {
    const result = await supabase.from(PREFERENCES_TABLE).select("filters").eq("user_id", userId).maybeSingle();
    if (result.error) {
      if (preferenceWriteRejected(result.error)) preferencesTablePresent = false;
      return { status: "unavailable", error: describeError(result.error) };
    }
    preferencesTablePresent = true;
    const filters = result.data?.filters;
    if (typeof filters !== "object" || filters === null) return { status: "ok", filters: null };
    return { status: "ok", filters: filters as StoredPreferenceObject };
  } catch (err) {
    return { status: "error", error: describeError(err) };
  }
}

export async function saveUserPreferences(
  userId: string,
  filters: StoredPreferenceObject
): Promise<UserPreferencesWrite> {
  if (!supabase || !isSupabaseConfigured) return { status: "unavailable", error: "No backend configured" };
  if (preferencesTablePresent === false) return { status: "unavailable", error: "Preferences table unavailable" };
  try {
    const result = await supabase
      .from(PREFERENCES_TABLE)
      .upsert({ user_id: userId, filters, updated_at: new Date().toISOString() }, { onConflict: "user_id" })
      .select("user_id")
      .maybeSingle();
    if (result.error) {
      if (preferenceWriteRejected(result.error)) preferencesTablePresent = false;
      return { status: "unavailable", error: describeError(result.error) };
    }
    preferencesTablePresent = true;
    return { status: "ok" };
  } catch (err) {
    return { status: "error", error: describeError(err) };
  }
}

// ==========================================
// MIGRATION CAPABILITY PROBES
// ==========================================

/**
 * Whether `opportunities.stream` (migration 016) exists on this project.
 *
 * The Stream filter is only offered when the answer is yes. Without the
 * column, a Stream control would either be a lie (filtering free text by a
 * taxonomy it does not store) or silently empty the feed — so the filter
 * stays hidden until the migration is applied. Mirrors the
 * `deadlineColumnAvailable` contract: one probe per tab, sessionStorage so a
 * cached "no" expires on its own.
 */
const STREAM_COLUMN_KEY = "javlin.opportunity-stream.available";
let streamColumnProbe: Promise<boolean> | null = null;

export async function opportunitiesStreamAvailable(): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured) return false;
  try {
    const stored = window.sessionStorage.getItem(STREAM_COLUMN_KEY);
    if (stored === "1") return true;
    if (stored === "0") return false;
  } catch {
    /* private mode: fall through to probing */
  }
  if (!streamColumnProbe) {
    streamColumnProbe = Promise.resolve(
      supabase.from("opportunities").select("stream").limit(1)
    )
      .then((result) => {
        const available = !result.error || !/stream/i.test(result.error.message ?? "");
        try {
          window.sessionStorage.setItem(STREAM_COLUMN_KEY, available ? "1" : "0");
        } catch {
          /* the in-memory answer still stands for this page */
        }
        return available;
      })
      .catch(() => false);
  }
  return streamColumnProbe;
}
/** Fetch only the public preview fields, in batches instead of queries per card. */
export type StudentPreview = {skills:string[]; role?:string; achievement?:string};
export async function getStudentPreviews(ids: string[]) {
  const previews: Record<string,StudentPreview> = {};
  if (!supabase) return previews;
  for (let start=0; start<ids.length; start+=60) {
    const group=ids.slice(start,start+60);
    const [skills, experience, records] = await Promise.all([
      supabase.from("student_skills").select("user_id,name").eq("is_public",true).in("user_id",group)
        .order("position").order("created_at",{ascending:false}),
      supabase.from("student_experience").select("user_id,role,organization").eq("is_public",true).in("user_id",group)
        .order("position").order("created_at",{ascending:false}),
      supabase.from("student_records").select("user_id,title").eq("is_public",true).in("user_id",group)
        .in("category",["achievement","certification"]).order("year",{ascending:false,nullsFirst:false}).order("created_at",{ascending:false}),
    ]);
    for (const id of group) previews[id]={skills:[]};
    for (const row of skills.data ?? []) {
      const list=previews[row.user_id]?.skills;
      if (list && row.name && list.length<3) list.push(row.name);
    }
    for (const row of experience.data ?? []) {
      const item=previews[row.user_id];
      if (item && !item.role) item.role=[row.role,row.organization].filter(Boolean).join(" · ");
    }
    for (const row of records.data ?? []) {
      const item=previews[row.user_id];
      if (item && !item.achievement) item.achievement=row.title;
    }
  }
  return previews;
}
