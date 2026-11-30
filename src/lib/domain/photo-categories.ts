import type { PhotoCategory } from "@/lib/domain/types";

/** Public upload + gallery filter tabs (excluding "all"). */
export type PhotoTab = "exterior" | "interior" | "other" | "registration";

export const PHOTO_TABS: PhotoTab[] = ["exterior", "interior", "other", "registration"];

export const PHOTO_TAB_FIELD: Record<PhotoTab, string> = {
  exterior: "photos_exterior",
  interior: "photos_interior",
  other: "photos_other",
  registration: "photos_registration",
};

/**
 * Rows saved before the category check allowed `registration` kept this marker
 * in alt_en and used `defect` as the stored category. New rows store the real
 * category. The marker is still recognized so those older rows stay on the 등록증 tab.
 */
export const REGISTRATION_MARK = "[[kbus-registration]]";

export function registrationMarked(altEn?: string | null): boolean {
  return (altEn ?? "").includes(REGISTRATION_MARK);
}

function stripRegistrationMark(altEn: string): string {
  return altEn.replaceAll(REGISTRATION_MARK, "").replace(/[ \t]{2,}/g, " ").trim();
}

/** Value the admin category menu should show for a stored row. */
export function formPhotoCategory(category: PhotoCategory, altEn?: string | null): PhotoCategory {
  if (category === "registration" || (category === "defect" && registrationMarked(altEn))) return "registration";
  return category;
}

/** Store the selected tab as its own category and drop a legacy registration marker. */
export function persistPhotoCategory(category: PhotoCategory, altEn: string): { category: PhotoCategory; altEn: string } {
  return { category, altEn: stripRegistrationMark(altEn) };
}

/** Map any stored category onto one of the four gallery tabs. */
export function photoTabForCategory(category: PhotoCategory, altEn?: string | null): PhotoTab {
  if (category === "registration" || (category === "defect" && registrationMarked(altEn))) return "registration";
  switch (category) {
    case "interior":
    case "dashboard":
      return "interior";
    case "other":
    case "defect":
      return "other";
    default:
      return "exterior";
  }
}

export function photoMatchesTab(category: PhotoCategory, tab: PhotoTab | "all", altEn?: string | null): boolean {
  if (tab === "all") return true;
  return photoTabForCategory(category, altEn) === tab;
}
