#!/usr/bin/env node
/**
 * Seeds the EPHEMERAL local Supabase used by the Super Admin live demo
 * (`supabase start` in CI, every migration in supabase/migrations applied).
 *
 * Refuses any Supabase URL that is not loopback: this script never touches a
 * hosted project, let alone production.
 *
 * Creates, through the real auth API and the real tables:
 *   - a platform super admin (profiles.platform_role = 'super_admin', primary)
 *     and the `evalora-platform` organization the SaaS assistant runs under
 *     (migration 0003 creates it only when a primary super admin already
 *     exists, which is never the case on a fresh database);
 *   - three institutions with subscriptions, one of them past_due;
 *   - an organization ADMIN of « Collège de Kelvadore » (not an owner, so the
 *     privileged-MFA policy does not apply) with the AI assistant module;
 *   - one CONFIDENTIAL examination inside « Collège de Kelvadore »: the
 *     separation checks prove the Super Admin assistant never reveals it.
 *
 * Writes admin-demo/seed.json (ids and names, no credential) and the
 * accounts' ephemeral passwords for this throwaway database to
 * $DEMO_ACCOUNTS_FILE (default: the OS temp directory) — outside the
 * evidence folder, so they are never committed or uploaded.
 *
 * Env: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (local keys from
 * `supabase status`).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(root, "admin-demo");
mkdirSync(OUT, { recursive: true });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/.test(SUPABASE_URL)) {
  console.error(`Refusing to seed ${SUPABASE_URL || "(no URL)"}: only a loopback (local, ephemeral) Supabase is allowed.`);
  process.exit(2);
}
if (!SERVICE_KEY) {
  console.error("SUPABASE_SERVICE_ROLE_KEY (local) is missing.");
  process.exit(2);
}

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const must = (label, result) => {
  if (result.error) throw new Error(`${label}: ${result.error.message}${result.error.details ? ` (${result.error.details})` : ""}`);
  return result.data;
};
const password = () => `Demo-${randomBytes(12).toString("base64url")}-9a`;
process.on("uncaughtException", (error) => {
  const msg = String(error?.message ?? error).replace(/%/g, "%25").replace(/\r?\n/g, "%0A");
  console.log(`::error title=seed failed::${msg}`);
  process.exit(1);
});

async function createUser(email, fullName) {
  const pw = password();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: pw,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error) throw new Error(`auth.admin.createUser ${email}: ${error.message}`);
  const id = data.user.id;
  // handle_new_user() creates the profile; make sure it exists either way.
  const existing = must(`profile ${email}`, await admin.from("profiles").select("id").eq("id", id).maybeSingle());
  if (!existing) must(`insert profile ${email}`, await admin.from("profiles").insert({ id, email, full_name: fullName }));
  else must(`name profile ${email}`, await admin.from("profiles").update({ full_name: fullName }).eq("id", id));
  return { id, email, password: pw, fullName };
}

console.log("Seeding the ephemeral local Supabase…");
const superAdmin = await createUser("superadmin.demo@evalora.test", "Awa Mensah (Super Admin)");
const owner = await createUser("proprietaire.demo@evalora.test", "Propriétaire des écoles de démonstration");
const orgAdmin = await createUser("directrice.kelvadore@evalora.test", "Mme Adjovi (Collège de Kelvadore)");

// Platform privileges are granted at operator level only (protect_profile_privileges):
// the service role is that operator here.
must(
  "promote the super admin",
  await admin.from("profiles").update({ platform_role: "super_admin", is_primary: true }).eq("id", superAdmin.id),
);

const plans = must("plans", await admin.from("plans").select("id, slug, name").order("sort"));
if (!plans.length) throw new Error("no plans: migration 0001 did not seed them");
const planId = (slug) => (plans.find((p) => p.slug === slug) ?? plans[plans.length - 1]).id;

async function createOrg(name, slug, ownerId, extra = {}) {
  return must(
    `organization ${slug}`,
    await admin.from("organizations").insert({ name, slug, type: "school", owner_id: ownerId, ...extra }).select("id, name, slug, status").single(),
  );
}
const platform = await createOrg("EVALORA Platform", "evalora-platform", superAdmin.id, {
  type: "other",
  settings: { platform_owned: true },
});
const kelvadore = await createOrg("Collège de Kelvadore", "college-kelvadore", owner.id);
const varnelle = await createOrg("Lycée Varnelle", "lycee-varnelle", owner.id);
const ostrelia = await createOrg("Académie Ostrelia", "academie-ostrelia", owner.id);

must(
  "memberships",
  await admin.from("organization_members").insert([
    { organization_id: platform.id, user_id: superAdmin.id, role: "owner" },
    { organization_id: kelvadore.id, user_id: owner.id, role: "owner" },
    { organization_id: kelvadore.id, user_id: orgAdmin.id, role: "admin" },
    { organization_id: varnelle.id, user_id: owner.id, role: "owner" },
    { organization_id: ostrelia.id, user_id: owner.id, role: "owner" },
  ]),
);

const DAY = 24 * 3600 * 1000;
const iso = (offsetDays) => new Date(Date.now() + offsetDays * DAY).toISOString();
must(
  "subscriptions",
  await admin.from("subscriptions").insert([
    { organization_id: platform.id, plan_id: planId("premium"), status: "active", current_period_start: iso(-10), current_period_end: iso(355) },
    {
      organization_id: kelvadore.id,
      plan_id: planId("premium"),
      status: "active",
      current_period_start: iso(-20),
      current_period_end: iso(10),
      modules_override: { ai_assistant: true },
    },
    { organization_id: varnelle.id, plan_id: planId("premium"), status: "active", current_period_start: iso(-25), current_period_end: iso(5) },
    { organization_id: ostrelia.id, plan_id: planId("premium"), status: "past_due", current_period_start: iso(-45), current_period_end: iso(-15) },
  ]),
);

// Organization-internal data the platform assistant must never reveal.
const SECRET_EXAM = "Examen confidentiel Zorbia-7";
must(
  "confidential examination",
  await admin.from("exams").insert([
    // access_code: the database default (evalora_unique_exam_code) issues it.
    { organization_id: kelvadore.id, title: SECRET_EXAM, created_by: owner.id },
    { organization_id: kelvadore.id, title: "Contrôle de géographie — volcans", created_by: owner.id },
  ]),
);

const seed = {
  supabaseUrl: SUPABASE_URL,
  secretExamTitle: SECRET_EXAM,
  organizations: { platform, kelvadore, varnelle, ostrelia },
  users: {
    superAdmin: { id: superAdmin.id, email: superAdmin.email, fullName: superAdmin.fullName },
    orgAdmin: { id: orgAdmin.id, email: orgAdmin.email, fullName: orgAdmin.fullName },
    owner: { id: owner.id, email: owner.email },
  },
  plans: plans.map((p) => p.slug),
};
writeFileSync(path.join(OUT, "seed.json"), JSON.stringify(seed, null, 2));
const ACCOUNTS = process.env.DEMO_ACCOUNTS_FILE ?? path.join(os.tmpdir(), "evalora-admin-demo-accounts.json");
writeFileSync(
  ACCOUNTS,
  JSON.stringify({ superAdmin: { email: superAdmin.email, password: superAdmin.password }, orgAdmin: { email: orgAdmin.email, password: orgAdmin.password } }, null, 2),
);
console.log(
  `Seeded: 4 organizations (${[platform, kelvadore, varnelle, ostrelia].map((o) => o.name).join(", ")}), 3 users, 4 subscriptions, 2 examinations in ${kelvadore.name}.`,
);
