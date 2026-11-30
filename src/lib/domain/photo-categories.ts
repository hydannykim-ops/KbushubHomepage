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
 * The live photo check constraint (migrations 0001/0002) rejects `other` and
 * `registration`. Until that constraint is widened, those tabs are stored as
 * `defect` — which already belongs to the 기타 tab — and a registration card
 * keeps this marker in alt_en so it still opens on the 등록증 tab.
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
  if (category === "defect") return "other";
  return category;
}

/** Category that can be inserted with the current database check. */
export function persistPhotoCategory(category: PhotoCategory, altEn: string): { category: PhotoCategory; altEn: string } {
  const clean = stripRegistrationMark(altEn);
  if (category === "registration") {
    return { category: "defect", altEn: clean ? `${REGISTRATION_MARK} ${clean}` : REGISTRATION_MARK };
  }
  if (category === "other" || category === "defect") return { category: "defect", altEn: clean };
  return { category, altEn: clean };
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
