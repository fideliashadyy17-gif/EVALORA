/**
 * Shared trash / bulk-deletion engine for Examination, Paper Builder and Quiz.
 *
 * Every operation goes through one server-side pathway that:
 *   1. authenticates the actor,
 *   2. resolves the organization (Super Admin may target any organization),
 *   3. verifies the per-item permission and tenant ownership for EVERY id,
 *   4. performs ONE set-based server operation (soft-archive into the 30-day
 *      trash, restore, or permanent purge),
 *   5. purges expired items automatically before returning the trash list.
 *
 * Only the service role can call the purge RPCs; the RPCs are restricted to
 * service_role in SQL. Application-level authorization is therefore mandatory
 * and happens before any RPC call.
 */
import { audit } from "@/lib/admin";
import { activeOrg, requireUser, type SessionContext } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { createAdminClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const PROTECTED_BENCHMARKS = new Set([
  "cd000000-0000-4000-8000-000000000002",
  "ce000000-0000-4000-8000-000000000002",
]);
export const TRASH_DAYS = 30;

export type ModuleKind = "exam" | "quiz" | "paper";
export type TrashScope = "dashboard" | "admin";

export type TrashActor = SessionContext & { isSuperAdmin: boolean };

export type TrashRow = {
  id: string;
  organization_id: string;
  item_type: ModuleKind;
  item_id: string;
  title: string;
  previous_status: string | null;
  results_count: number;
  references_count: number;
  deleted_at: string;
  deleted_by: string | null;
  purge_after: string;
  organizations?: { name: string } | { name: string }[] | null;
};

export type TrashResult<T> = { ok: true; data: T } | { ok: false; error: string };

const TABLES: Record<ModuleKind, "exams" | "quizzes"> = {
  exam: "exams",
  quiz: "quizzes",
  paper: "quizzes",
};

const PERMISSION: Record<"delete" | "restore" | "purge", Record<ModuleKind, string>> = {
  delete: { exam: "exams.delete", quiz: "quizzes.delete", paper: "paper_builder.delete" },
  restore: { exam: "exams.edit", quiz: "quizzes.edit", paper: "paper_builder.edit" },
  purge: { exam: "exams.delete", quiz: "quizzes.delete", paper: "paper_builder.delete" },
};

const MODULE_GATE: Record<ModuleKind, string> = {
  exam: "examinations",
  quiz: "quizzes",
  paper: "paper_builder",
};

const BACK_PATH: Record<ModuleKind, string> = {
  exam: "examinations",
  quiz: "quizzes",
  paper: "paper-builder",
};

/** Resolve the authenticated actor and the target organization(s). */
export async function resolveTrashActor(
  scope: TrashScope,
  requestedOrgId?: string,
): Promise<TrashResult<{ actor: TrashActor; orgIds: string[]; orgId: string | null; admin: ReturnType<typeof createAdminClient> }>> {
  const ctx = await requireUser();
  const isSuperAdmin = ctx.profile.platform_role === "super_admin";
  const admin = createAdminClient();
  const actor: TrashActor = { ...ctx, isSuperAdmin };

  if (scope === "admin") {
    if (!isSuperAdmin) return { ok: false, error: "Accès réservé au Super Admin." };
    if (requestedOrgId) {
      if (!UUID_RE.test(requestedOrgId)) return { ok: false, error: "Organisation invalide." };
      const { data: org } = await admin.from("organizations").select("id").eq("id", requestedOrgId).maybeSingle();
      if (!org) return { ok: false, error: "Organisation introuvable." };
      return { ok: true, data: { actor, orgIds: [requestedOrgId], orgId: requestedOrgId, admin } };
    }
    const { data: orgs } = await admin.from("organizations").select("id");
    return { ok: true, data: { actor, orgIds: (orgs ?? []).map((o) => o.id), orgId: null, admin } };
  }

  const org = activeOrg(ctx);
  if (!org || (org.status !== "active" && !isSuperAdmin)) {
    return { ok: false, error: "Organisation active requise." };
  }
  return { ok: true, data: { actor, orgIds: [org.id], orgId: org.id, admin } };
}

export function parseIds(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : [];
  return [...new Set(list.map((x) => String(x ?? "")).filter((x) => UUID_RE.test(x)))].slice(0, 200);
}

/** All references that make an examination or quiz/paper unsafe to purge silently. */
export async function inspectItemReferences(
  admin: ReturnType<typeof createAdminClient>,
  kind: ModuleKind,
  ids: string[],
): Promise<Map<string, { results: number; references: number }>> {
  const out = new Map<string, { results: number; references: number }>();
  for (const id of ids) out.set(id, { results: 0, references: 0 });
  if (!ids.length) return out;

  const add = (key: string, field: "results" | "references", value: number) => {
    const cur = out.get(key);
    if (cur) cur[field] += value;
  };

  if (kind === "exam") {
    const tables = [
      { name: "exam_attempts", field: "results" as const },
      { name: "exam_candidates", field: "references" as const },
      { name: "exam_rubric_links", field: "references" as const },
      { name: "grading_assignments", field: "references" as const },
      { name: "proctoring_rooms", field: "references" as const },
      { name: "exam_retake_requests", field: "references" as const },
      { name: "assessment_contributions", field: "references" as const },
      { name: "grade_consolidation_results", field: "results" as const },
      { name: "competition_phase_classes", field: "references" as const },
    ];
    await Promise.all(
      tables.map(async ({ name, field }) => {
        const { data } = await admin.from(name).select("exam_id").in("exam_id", ids);
        for (const row of (data ?? []) as { exam_id: string }[]) add(row.exam_id, field, 1);
      }),
    );
  } else {
    const [attempts, refs] = await Promise.all([
      admin.from("exam_attempts").select("exam_id, exams!inner(quiz_id)").in("exams.quiz_id", ids),
      Promise.all([
        admin.from("exams").select("quiz_id").in("quiz_id", ids),
        admin.from("quiz_sessions").select("quiz_id").in("quiz_id", ids),
        admin.from("competitions").select("quiz_id").in("quiz_id", ids),
        admin.from("competition_phase_classes").select("quiz_id").in("quiz_id", ids),
        admin.from("proctoring_incidents").select("quiz_id").in("quiz_id", ids),
      ]),
    ]);
    for (const row of (attempts.data ?? []) as { exams: { quiz_id: string } | { quiz_id: string }[] | null }[]) {
      const exam = Array.isArray(row.exams) ? row.exams[0] : row.exams;
      if (exam?.quiz_id) add(exam.quiz_id, "results", 1);
    }
    for (const res of refs) {
      for (const row of (res.data ?? []) as { quiz_id: string }[]) add(row.quiz_id, "references", 1);
    }
    for (const id of ids) {
      const entry = out.get(id)!;
      // A live quiz session with participants is an in-progress usage.
      const { count } = await admin
        .from("quiz_sessions")
        .select("id", { count: "exact", head: true })
        .eq("quiz_id", id)
        .in("status", ["lobby", "live"]);
      if (count) entry.references += count;
    }
  }
  return out;
}

/** Automatic purge of trash entries older than 30 days, latest first. */
export async function autoPurgeExpiredTrash(
  admin: ReturnType<typeof createAdminClient>,
  orgIds: string[],
): Promise<number> {
  if (!orgIds.length) return 0;
  const now = new Date().toISOString();
  const { data: expired } = await admin
    .from("module_trash_items")
    .select("id, organization_id, item_type, item_id")
    .in("organization_id", orgIds)
    .lte("purge_after", now);
  const rows = (expired ?? []) as TrashRow[];
  if (!rows.length) return 0;

  const exams = rows.filter((r) => r.item_type === "exam").map((r) => r.item_id);
  const quizzes = rows.filter((r) => r.item_type !== "exam").map((r) => r.item_id);
  if (exams.length) await admin.rpc("evalora_purge_exam_records", { p_ids: exams });
  if (quizzes.length) await admin.rpc("evalora_purge_quiz_records", { p_ids: quizzes });
  return rows.length;
}

export async function listTrash(
  scope: TrashScope,
  orgId?: string,
  kind?: ModuleKind,
): Promise<TrashResult<{ rows: TrashRow[]; purged: number }>> {
  const auth = await resolveTrashActor(scope, orgId);
  if (!auth.ok) return auth;
  const { admin, orgIds } = auth.data;
  const purged = await autoPurgeExpiredTrash(admin, orgIds);
  let q = admin
    .from("module_trash_items")
    .select("*, organizations(name)")
    .in("organization_id", orgIds)
    .order("deleted_at", { ascending: false })
    .limit(300);
  if (kind) q = q.eq("item_type", kind);
  const { data, error } = await q;
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: { rows: (data ?? []) as TrashRow[], purged } };
}

/**
 * Verify rights and ownership for EVERY requested id, then soft-archive all of
 * them in a single batched update. Never partially succeeds: if any id fails
 * validation, nothing is changed and the exact reason is returned.
 */
export async function moveToTrash(
  scope: TrashScope,
  kind: ModuleKind,
  ids: string[],
): Promise<TrashResult<{ count: number; withResults: number; withReferences: number }>> {
  const auth = await resolveTrashActor(scope);
  if (!auth.ok) return auth;
  const { actor, orgIds, admin } = auth.data;
  if (!ids.length) return { ok: false, error: "Aucun élément sélectionné." };
  const table = TABLES[kind];
  const permission = PERMISSION.delete[kind];

  const { data: rows, error: readError } = await admin
    .from(table)
    .select("id, title, organization_id, status, deleted_at")
    .in("id", ids)
    .in("organization_id", orgIds);
  if (readError) return { ok: false, error: readError.message };
  const found = (rows ?? []) as {
    id: string; title: string; organization_id: string; status: string | null; deleted_at: string | null;
  }[];
  if (found.length !== ids.length) {
    return { ok: false, error: `${ids.length - found.length} élément(s) introuvable(s) ou hors de votre organisation.` };
  }
  for (const row of found) {
    if (kind === "exam" && PROTECTED_BENCHMARKS.has(row.id)) {
      return { ok: false, error: "Les examinations de référence de la plateforme sont protégés." };
    }
    if (row.deleted_at) return { ok: false, error: "Un ou plusieurs éléments sont déjà dans la corbeille." };
    if (!(await canOperate(actor, row.organization_id, permission, MODULE_GATE[kind]))) {
      return { ok: false, error: `Droit insuffisant sur « ${row.title} » (${permission}).` };
    }
  }

  const refs = await inspectItemReferences(admin, kind, ids);
  const now = new Date().toISOString();
  const { error: updError } = await admin
    .from(table)
    .update({
      deleted_at: now,
      deleted_by: actor.user.id,
      deletion_reason: "Déplacement vers la corbeille (conservation 30 jours)",
      ...(kind === "exam" ? { status: "closed" } : {}),
    })
    .in("id", ids);
  if (updError) return { ok: false, error: updError.message };

  const trashRows = found.map((row) => {
    const info = refs.get(row.id) ?? { results: 0, references: 0 };
    return {
      organization_id: row.organization_id,
      item_type: kind,
      item_id: row.id,
      title: row.title,
      previous_status: row.status,
      results_count: info.results,
      references_count: info.references,
      deleted_at: now,
      deleted_by: actor.user.id,
      purge_after: new Date(Date.parse(now) + TRASH_DAYS * 86_400_000).toISOString(),
    };
  });
  const { error: insError } = await admin.from("module_trash_items").upsert(trashRows, {
    onConflict: "item_type,item_id",
  });
  if (insError) {
    // Roll back the soft-delete so the user never sees a half-applied operation.
    await admin.from(table).update({ deleted_at: null, deleted_by: null, deletion_reason: null }).in("id", ids);
    return { ok: false, error: insError.message };
  }

  await audit(actor, `${kind}.moved_to_trash`, table, ids.join(","), orgIds[0] ?? null, {
    count: ids.length,
    scope,
  });
  revalidatePaths(kind, scope);
  return {
    ok: true,
    data: {
      count: ids.length,
      withResults: trashRows.filter((r) => r.results_count > 0).length,
      withReferences: trashRows.filter((r) => r.references_count > 0).length,
    },
  };
}

/** Restore one or many trashed items together with their results. */
export async function restoreFromTrash(
  scope: TrashScope,
  ids: string[],
): Promise<TrashResult<{ count: number }>> {
  const auth = await resolveTrashActor(scope);
  if (!auth.ok) return auth;
  const { actor, orgIds, admin } = auth.data;
  if (!ids.length) return { ok: false, error: "Aucun élément sélectionné." };

  const { data: rows, error } = await admin
    .from("module_trash_items")
    .select("*")
    .in("id", ids)
    .in("organization_id", orgIds);
  if (error) return { ok: false, error: error.message };
  const trashed = (rows ?? []) as TrashRow[];
  if (trashed.length !== ids.length) {
    return { ok: false, error: `${ids.length - trashed.length} élément(s) introuvable(s) dans la corbeille.` };
  }

  // Validate rights on every item before any write.
  const byKind = new Map<ModuleKind, TrashRow[]>();
  for (const row of trashed) {
    const list = byKind.get(row.item_type) ?? [];
    list.push(row);
    byKind.set(row.item_type, list);
  }
  for (const [kind, list] of byKind) {
    for (const row of list) {
      if (!(await canOperate(actor, row.organization_id, PERMISSION.restore[kind], MODULE_GATE[kind]))) {
        return { ok: false, error: `Droit insuffisant pour restaurer « ${row.title} ».` };
      }
    }
  }

  const now = new Date().toISOString();
  for (const [kind, list] of byKind) {
    const table = TABLES[kind];
    const itemIds = list.map((r) => r.item_id);
    const restoreStatus = new Map(list.map((r) => [r.item_id, r.previous_status]));
    const { data: existing } = await admin.from(table).select("id, status").in("id", itemIds);
    const { error: updError } = await admin
      .from(table)
      .update({ deleted_at: null, deleted_by: null, deletion_reason: null })
      .in("id", itemIds);
    if (updError) return { ok: false, error: updError.message };
    // Restore the previous status for items that were not archived before trash.
    for (const row of (existing ?? []) as { id: string; status: string | null }[]) {
      const was = restoreStatus.get(row.id);
      if (was && was !== "archived" && was !== row.status) {
        await admin.from(table).update({ status: was }).eq("id", row.id);
      }
    }
    // Setting deleted_at back to null extends the retention window from now.
    const { error: touchError } = await admin
      .from("module_trash_items")
      .update({ deleted_at: now, purge_after: new Date(Date.parse(now) + TRASH_DAYS * 86_400_000).toISOString() })
      .in("item_type", kind === "quiz" ? ["quiz", "paper"] : [kind])
      .in("item_id", itemIds);
    if (touchError) return { ok: false, error: touchError.message };
  }

  await audit(actor, "module_trash.restored", "module_trash_items", ids.join(","), orgIds[0] ?? null, { count: ids.length, scope });
  for (const kind of byKind.keys()) revalidatePaths(kind, scope);
  return { ok: true, data: { count: ids.length } };
}

/**
 * Permanent deletion with a single server operation per item type.
 * Every id is permission- and tenant-checked first; also blocks items still
 * referenced by an examination or live session so nothing else breaks.
 */
export async function purgeFromTrash(
  scope: TrashScope,
  ids: string[],
): Promise<TrashResult<{ count: number }>> {
  const auth = await resolveTrashActor(scope);
  if (!auth.ok) return auth;
  const { actor, orgIds, admin } = auth.data;
  if (!ids.length) return { ok: false, error: "Aucun élément sélectionné." };

  const { data: rows, error } = await admin
    .from("module_trash_items")
    .select("*")
    .in("id", ids)
    .in("organization_id", orgIds);
  if (error) return { ok: false, error: error.message };
  const trashed = (rows ?? []) as TrashRow[];
  if (trashed.length !== ids.length) {
    return { ok: false, error: `${ids.length - trashed.length} élément(s) introuvable(s) dans la corbeille.` };
  }

  const byKind = new Map<ModuleKind, TrashRow[]>();
  for (const row of trashed) {
    const list = byKind.get(row.item_type) ?? [];
    list.push(row);
    byKind.set(row.item_type, list);
  }
  for (const [kind, list] of byKind) {
    for (const row of list) {
      if (!(await canOperate(actor, row.organization_id, PERMISSION.purge[kind], MODULE_GATE[kind]))) {
        return { ok: false, error: `Droit insuffisant pour supprimer définitivement « ${row.title} ».` };
      }
    }
    // External references created after the item entered the trash.
    const itemIds = list.map((r) => r.item_id);
    if (kind === "quiz" || kind === "paper") {
      const { data: exams } = await admin.from("exams").select("id, deleted_at").in("quiz_id", itemIds);
      const active = (exams ?? []).filter((e) => !e.deleted_at);
      if (active.length) return { ok: false, error: "Un ou plusieurs éléments sont utilisés par une examination active." };
      const { data: sessions } = await admin.from("quiz_sessions").select("id").in("quiz_id", itemIds).in("status", ["lobby", "live"]);
      if (sessions?.length) return { ok: false, error: "Un ou plusieurs éléments ont une session en cours." };
    }
  }

  let removed = 0;
  for (const [kind, list] of byKind) {
    const itemIds = list.map((r) => r.item_id);
    if (kind === "exam") {
      const { data, error: rpcError } = await admin.rpc("evalora_purge_exam_records", { p_ids: itemIds });
      if (rpcError) return { ok: false, error: `Purge examinations refusée : ${rpcError.message}` };
      removed += Number(data ?? 0);
    } else {
      const { data, error: rpcError } = await admin.rpc("evalora_purge_quiz_records", { p_ids: itemIds });
      if (rpcError) return { ok: false, error: `Purge questions/quiz refusée : ${rpcError.message}` };
      removed += Number(data ?? 0);
    }
  }
  await audit(actor, "module_trash.purged", "module_trash_items", ids.join(","), orgIds[0] ?? null, {
    count: removed,
    scope,
  });
  for (const kind of byKind.keys()) revalidatePaths(kind, scope);
  return { ok: true, data: { count: removed } };
}

function revalidatePaths(kind: ModuleKind, scope: TrashScope) {
  const base = BACK_PATH[kind];
  revalidatePath(scope === "admin" ? "/admin" : `/dashboard/${base}`);
  revalidatePath(scope === "admin" ? "/admin" : "/dashboard");
  if (kind === "exam") {
    revalidatePath("/dashboard/exams");
    revalidatePath("/admin/examinations");
  } else {
    revalidatePath("/dashboard/quizzes");
    revalidatePath("/dashboard/paper-builder");
    revalidatePath("/admin/quizzes");
    revalidatePath("/admin/paper-builder");
  }
}
