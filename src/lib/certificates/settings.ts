/**
 * Organization certificate identity resolution.
 *
 * Layers the certificate-specific configuration (director, head of
 * department, signatures, numbering) on top of the existing organization
 * identity (registered name, logo, accent colour) so every organization's
 * certificates carry its own institutional voice — and only its own.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveOrganizationIdentity } from "@/lib/orgIdentity";
import { orgCodeFromSlug } from "./numbering";

export interface CertificateSettingsRow {
  organization_id: string;
  director_name: string | null;
  director_title: string | null;
  head_name: string | null;
  head_title: string | null;
  footer_text: string | null;
  org_code: string | null;
  number_prefix: string;
  signatures_enabled: boolean;
  director_signature_path: string | null;
  head_signature_path: string | null;
  stamp_path: string | null;
  default_photo_enabled: boolean;
  qr_enabled: boolean;
  public_download_enabled: boolean;
  sequence: number;
  number_year: number;
  updated_at?: string;
}

export interface ResolvedCertificateSettings extends CertificateSettingsRow {
  organization_name: string;
  logo_url: string | null;
  accent_color: string | null;
  slug: string;
}

const DEFAULTS: Omit<CertificateSettingsRow, "organization_id"> = {
  director_name: null,
  director_title: "Director",
  head_name: null,
  head_title: "Head of Department",
  footer_text: null,
  org_code: null,
  number_prefix: "EVAL",
  signatures_enabled: false,
  director_signature_path: null,
  head_signature_path: null,
  stamp_path: null,
  default_photo_enabled: false,
  qr_enabled: true,
  public_download_enabled: true,
  sequence: 0,
  number_year: new Date().getFullYear(),
};

export async function loadCertificateSettings(
  admin: SupabaseClient,
  organizationId: string,
): Promise<ResolvedCertificateSettings> {
  const [identity, row] = await Promise.all([
    resolveOrganizationIdentity(organizationId).catch(() => null),
    admin
      .from("certificate_settings")
      .select("*")
      .eq("organization_id", organizationId)
      .maybeSingle(),
  ]);

  const settings = { organization_id: organizationId, ...DEFAULTS, ...(row.data ?? {}) } as CertificateSettingsRow;

  return {
    ...settings,
    organization_name: identity?.displayName ?? "EVALORA",
    logo_url: identity?.logoUrl ?? null,
    accent_color: identity?.accentColor ?? null,
    slug: identity?.slug ?? "",
    org_code: settings.org_code || orgCodeFromSlug(identity?.slug ?? ""),
  };
}

export const certificateSettingsSchemaKeys = [
  "director_name", "director_title", "head_name", "head_title", "footer_text",
  "org_code", "number_prefix", "signatures_enabled", "director_signature_path",
  "head_signature_path", "stamp_path", "default_photo_enabled", "qr_enabled",
  "public_download_enabled",
] as const;

export type CertificateSettingsPatch = Partial<
  Pick<CertificateSettingsRow, (typeof certificateSettingsSchemaKeys)[number]>
>;
