/**
 * Campuses: several sites inside one organization.
 *
 * The important property is what a campus is NOT. It is not a tenant, not a
 * second organization and not a permission boundary. `organization_id` stays the
 * isolation line on every table; `campus_id` is a nullable narrowing filter that
 * is only ever applied *inside* an already-scoped query. That is why this module
 * has no authorization of its own: it is called by a page that has already
 * established "this actor may administer this organization".
 */

export interface Campus {
  id: string;
  name: string;
  code: string | null;
  city: string | null;
  address: string | null;
  status: "active" | "archived";
  isPrimary: boolean;
  classCount: number;
  studentCount: number;
}

export const CAMPUS_NAME_MAX = 120;
export const CAMPUS_CODE_MAX = 24;

export type CampusInput = { name: unknown; code?: unknown; city?: unknown; address?: unknown };

export type CampusValidation =
  | { ok: true; value: { name: string; code: string | null; city: string | null; address: string | null } }
  | { ok: false; error: string };

/**
 * Validate what a form submitted.
 *
 * Trimming and collapsing whitespace here as well as in the trigger is
 * deliberate: the trigger is the guarantee, this is the message a head teacher
 * can read. A name of only spaces is rejected rather than creating a campus
 * called "".
 */
export function validateCampus(input: CampusInput): CampusValidation {
  const name = typeof input.name === "string" ? input.name.replace(/\s+/g, " ").trim() : "";
  if (!name) return { ok: false, error: "A campus needs a name." };
  if (name.length > CAMPUS_NAME_MAX) return { ok: false, error: `A campus name can be at most ${CAMPUS_NAME_MAX} characters.` };

  const optional = (value: unknown, max: number, label: string) => {
    if (value === undefined || value === null) return { value: null as string | null, error: null as string | null };
    if (typeof value !== "string") return { value: null, error: `${label} must be text.` };
    const clean = value.replace(/\s+/g, " ").trim();
    if (!clean) return { value: null, error: null }; // empty means "not given"
    if (clean.length > max) return { value: null, error: `${label} can be at most ${max} characters.` };
    return { value: clean, error: null };
  };

  const code = optional(input.code, CAMPUS_CODE_MAX, "A campus code");
  if (code.error) return { ok: false, error: code.error };
  const city = optional(input.city, 120, "A city");
  if (city.error) return { ok: false, error: city.error };
  const address = optional(input.address, 300, "An address");
  if (address.error) return { ok: false, error: address.error };

  return { ok: true, value: { name, code: code.value, city: city.value, address: address.value } };
}

/**
 * The filter a campus applies to a list of already org-scoped rows.
 *
 * `null` — "the whole institution" — matches everything, which is what every
 * existing row means and what every existing caller keeps getting. An unknown
 * campus id matches nothing rather than everything: a stale id in a saved link
 * must not silently widen a report to the whole school.
 */
export function campusMatches(campusId: string | null | undefined, filter: string | null): boolean {
  if (!filter) return true;
  return campusId === filter;
}

/** A stable, human-readable summary for the settings page. */
export function describeCampus(campus: Campus): string {
  const parts = [campus.city, campus.code ? `code ${campus.code}` : null].filter(Boolean);
  const base = parts.length > 0 ? parts.join(" · ") : "No location recorded";
  return campus.status === "archived" ? `${base} · archived` : base;
}
