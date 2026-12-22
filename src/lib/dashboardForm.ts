import type { ProfileRecord } from "./dataAccess";

export const GENDER_OPTIONS = ["Female", "Male", "Non-binary", "Prefer not to say"];

export type DashboardFormState = {
  fullName: string;
  collegeId: string;
  course: string;
  yearOfStudy: string;
  graduationYear: string;
  gender: string;
  /** Optional public headline, max 60 words. */
  headline: string;
  /** Bare handle, no @ and no URL. Public on the profile. */
  instagramHandle: string;
  /** Optional and unverified. Visible only to the owner and a shared team's captain. */
  phone: string;
};

export const blankDashboardForm: DashboardFormState = {
  fullName: "",
  collegeId: "",
  course: "",
  yearOfStudy: "",
  graduationYear: "",
  gender: "",
  headline: "",
  instagramHandle: "",
  phone: "",
};

/** One place to keep the form and the saved profile in step. */
export function formFromProfile(profile: ProfileRecord): DashboardFormState {
  return {
    fullName: profile.fullName,
    collegeId: profile.collegeId,
    course: profile.course,
    yearOfStudy: profile.yearOfStudy ? String(profile.yearOfStudy) : "",
    graduationYear: profile.graduationYear ? String(profile.graduationYear) : "",
    gender: profile.gender,
    headline: profile.headline ?? "",
    instagramHandle: profile.instagramHandle ?? "",
    phone: profile.phone ?? "",
  };
}

const ORDINAL_BY_LAST_DIGIT = ["th", "st", "nd", "rd"] as const;

/** General English ordinal rule: 1st, 2nd, 3rd, 4th, 11th–13th, 21st … */
export function yearLabel(year: number): string {
  const abs = Math.abs(year);
  const lastTwo = abs % 100;
  const suffix =
    lastTwo >= 11 && lastTwo <= 13 ? "th" : (ORDINAL_BY_LAST_DIGIT[abs % 10] ?? "th");
  return `${year}${suffix} Year`;
}
