import { inspectItemReferences, parseIds, resolveTrashActor, moveToTrash, restoreFromTrash, purgeFromTrash, listTrash, type ModuleKind, type TrashScope } from "@/lib/moduleTrash";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const KINDS: ModuleKind[] = ["exam", "quiz", "paper"];
const SCOPES: TrashScope[] = ["dashboard", "admin"];

async function readBody(request: Request) {
  try {
    return (await request.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** GET ?scope=dashboard|admin&kind=exam|quiz|paper&org=uuid — list the 30-day trash. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const scope = SCOPES.includes(url.searchParams.get("scope") as TrashScope)
    ? (url.searchParams.get("scope") as TrashScope)
    : "dashboard";
  const kindParam = url.searchParams.get("kind");
  const kind = KINDS.includes(kindParam as ModuleKind) ? (kindParam as ModuleKind) : undefined;
  try {
    const result = await listTrash(scope, url.searchParams.get("org") ?? undefined, kind);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 403 });
    return NextResponse.json(result.data);
  } catch (error) {
    console.error("[api/module-trash GET]", error);
    return NextResponse.json({ error: "Impossible de charger la corbeille." }, { status: 500 });
  }
}

/** POST { operation: "trash"|"restore"|"purge", kind?, scope?, ids[] } */
export async function POST(request: Request) {
  const body = await readBody(request);
  if (!body) return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  const scope = SCOPES.includes(body.scope as TrashScope) ? (body.scope as TrashScope) : "dashboard";
  const operation = String(body.operation ?? "");
  const ids = parseIds(body.ids);
  if (!["inspect", "trash", "restore", "purge"].includes(operation)) {
    return NextResponse.json({ error: "Opération inconnue." }, { status: 400 });
  }
  if (!ids.length) return NextResponse.json({ error: "Aucun élément sélectionné." }, { status: 400 });
  try {
    if (operation === "inspect") {
      const auth = await resolveTrashActor(scope);
      if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: 403 });
      const kind = KINDS.includes(body.kind as ModuleKind) ? (body.kind as ModuleKind) : null;
      if (!kind) return NextResponse.json({ error: "Type d'élément invalide." }, { status: 400 });
      const { admin, orgIds } = auth.data;
      const table = kind === "exam" ? "exams" : "quizzes";
      const { data: owned, error: readError } = await admin
        .from(table)
        .select("id, title")
        .in("id", ids)
        .in("organization_id", orgIds);
      if (readError) return NextResponse.json({ error: readError.message }, { status: 403 });
      const refs = await inspectItemReferences(admin, kind, ids);
      return NextResponse.json({
        items: (owned ?? []).map((r: { id: string; title: string }) => ({
          id: r.id,
          title: r.title,
          results: refs.get(r.id)?.results ?? 0,
          references: refs.get(r.id)?.references ?? 0,
        })),
      });
    }
    if (operation === "restore") {
      const result = await restoreFromTrash(scope, ids);
      return NextResponse.json(result.ok ? result.data : { error: result.error }, { status: result.ok ? 200 : 403 });
    }
    if (operation === "purge") {
      const result = await purgeFromTrash(scope, ids);
      return NextResponse.json(result.ok ? result.data : { error: result.error }, { status: result.ok ? 200 : 403 });
    }
    const kind = KINDS.includes(body.kind as ModuleKind) ? (body.kind as ModuleKind) : null;
    if (!kind) return NextResponse.json({ error: "Type d'élément invalide." }, { status: 400 });
    const auth = await resolveTrashActor(scope);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: 403 });
    const result = await moveToTrash(scope, kind, ids);
    return NextResponse.json(result.ok ? result.data : { error: result.error }, { status: result.ok ? 200 : 403 });
  } catch (error) {
    console.error("[api/module-trash POST]", error);
    return NextResponse.json({ error: "L'opération n'a pas pu être confirmée. Aucune donnée modifiée." }, { status: 500 });
  }
}
