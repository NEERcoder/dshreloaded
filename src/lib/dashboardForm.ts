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

export type ProfileFormFieldKey =
  | "fullName"
  | "collegeId"
  | "course"
  | "yearOfStudy"
  | "graduationYear"
  | "photo"
  | "gender"
  | "headline"
  | "instagramHandle"
  | "phone";

export type ProfileFormProgress = {
  filled: number;
  total: number;
  percent: number;
  missing: string[];
};

const PROFILE_FORM_FIELDS: { key: ProfileFormFieldKey; label: string }[] = [
  { key: "fullName", label: "Name" },
  { key: "collegeId", label: "College" },
  { key: "course", label: "Course" },
  { key: "yearOfStudy", label: "Year" },
  { key: "graduationYear", label: "Graduation year" },
  { key: "photo", label: "Photo" },
  { key: "gender", label: "Gender" },
  { key: "headline", label: "Headline" },
  { key: "instagramHandle", label: "Instagram" },
  { key: "phone", label: "Phone" },
];

/** Live completion of the profile editor, updated on every keystroke. */
export function profileFormProgress(form: DashboardFormState, hasPhoto: boolean): ProfileFormProgress {
  const missing: string[] = [];
  let filled = 0;
  for (const field of PROFILE_FORM_FIELDS) {
    const done = field.key === "photo" ? hasPhoto : form[field.key].trim().length > 0;
    if (done) filled += 1;
    else missing.push(field.label);
  }
  const total = PROFILE_FORM_FIELDS.length;
  return { filled, total, percent: Math.round((filled / total) * 100), missing };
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
