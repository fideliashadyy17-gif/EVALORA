/**
 * Who may download an examination paper as a PDF.
 *
 * One decision, evaluated in one place, so the two dashboards cannot drift:
 *
 *  - the Super Admin may download any organization's paper — that is the
 *    existing platform role, unchanged;
 *  - organization staff need a real membership in the examination's own
 *    organization, an operative `exams.edit` permission (the same permission the
 *    printable page requires) and the `exam_printable` module;
 *  - a learner membership never yields a paper;
 *  - a request from another organization gets the same 404 as a missing
 *    examination, so exam IDs cannot be enumerated across tenants.
 *
 * The function is pure: the caller resolves the session, the membership and the
 * permission, and this module only decides. That makes the whole matrix testable
 * without a database or a browser.
 */
import { isMypLearner } from "./mypAccess";

export interface ExamPaperAccessInput {
  /** The organization that owns the examination. */
  examOrganizationId: string;
  /** `profile.platform_role` of the signed-in account. */
  platformRole: string;
  /** `profile.status` of the signed-in account. */
  profileStatus: string;
  /** Every organization the account belongs to, with the role it holds there. */
  memberships: { organization_id: string; role: string }[];
  /** `canOperate(ctx, examOrganizationId, "exams.edit")` as resolved by the caller. */
  canEditPapers: boolean;
  /** `moduleEnabled(entitlement.modules, "exam_printable")` for that organization. */
  printableEnabled: boolean;
  /** The examination is soft-deleted or marked archived in its settings. */
  archived: boolean;
}

export type ExamPaperAccessDecision =
  | { ok: true; mode: "super_admin" | "organization" }
  | { ok: false; status: 403 | 404 | 410; message: string };

export const PAPER_DOWNLOAD_MESSAGES = {
  notFound: "Examination not found.",
  forbidden: "You do not have permission to download papers for this organization.",
  moduleOff: "Printable papers are not enabled for this organization.",
  archived: "This examination has been archived or removed.",
} as const;

export function decideExamPaperAccess(input: ExamPaperAccessInput): ExamPaperAccessDecision {
  if (input.profileStatus !== "active") {
    return { ok: false, status: 403, message: "Account is not active." };
  }

  const isSuperAdmin = input.platformRole === "super_admin";
  if (!isSuperAdmin) {
    const membership = input.memberships.find((m) => m.organization_id === input.examOrganizationId);
    // Uniform 404: a paper from another school must be indistinguishable from a
    // paper that does not exist.
    if (!membership || isMypLearner(membership.role)) {
      return { ok: false, status: 404, message: PAPER_DOWNLOAD_MESSAGES.notFound };
    }
    if (!input.canEditPapers) {
      return { ok: false, status: 403, message: PAPER_DOWNLOAD_MESSAGES.forbidden };
    }
    if (!input.printableEnabled) {
      return { ok: false, status: 403, message: PAPER_DOWNLOAD_MESSAGES.moduleOff };
    }
  }

  if (input.archived) {
    return { ok: false, status: 410, message: PAPER_DOWNLOAD_MESSAGES.archived };
  }

  return { ok: true, mode: isSuperAdmin ? "super_admin" : "organization" };
}
