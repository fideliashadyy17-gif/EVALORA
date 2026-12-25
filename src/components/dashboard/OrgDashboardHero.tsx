import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

/**
 * Single, premium home surface for every organization role.
 * The organization's own name, slug, logo and plan are the only variable
 * branding inputs — the layout and visual language are identical across tenants.
 */
export function OrgDashboardHero({
  orgName,
  orgSlug,
  orgLogoUrl,
  eyebrow,
  title,
  description,
  planName,
  statusLabel,
  meta,
  actions,
  className,
}: {
  orgName: string;
  orgSlug?: string;
  orgLogoUrl?: string | null;
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  planName?: string;
  statusLabel?: string;
  meta?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <section
      data-testid="org-dashboard-hero"
      data-org={orgSlug ?? orgName}
      className={cn("org-hero", className)}
    >
      <div aria-hidden="true" className="org-hero__glow" />
      <div className="org-hero__inner">
        <div className="org-hero__identity">
          <div data-testid="org-dashboard-logo" className="org-hero__logo">
            {orgLogoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={orgLogoUrl} alt="" className="org-hero__logo-img" />
            ) : (
              <span className="org-hero__logo-fallback">
                {orgName.slice(0, 2).toUpperCase()}
              </span>
            )}
          </div>
          <div className="org-hero__org">
            <p className="org-hero__org-name" title={orgName}>{orgName}</p>
            <div className="org-hero__org-meta">
              {eyebrow && <span className="org-hero__eyebrow">{eyebrow}</span>}
              {planName && <span className="org-hero__plan">{planName}</span>}
              {statusLabel && <span className="org-hero__status">{statusLabel}</span>}
            </div>
          </div>
        </div>

        <div className="org-hero__body">
          <div className="min-w-0 flex-1">
            <h1 className="org-hero__title">{title}</h1>
            {description && <p className="org-hero__description">{description}</p>}
            {meta && <div className="org-hero__meta">{meta}</div>}
          </div>
          {actions && <div className="org-hero__actions">{actions}</div>}
        </div>
      </div>
    </section>
  );
}

/** Shared CTA styling for hero actions, identical across all organization roles. */
export const ORG_HERO_PRIMARY_CTA =
  "inline-flex min-h-10 items-center gap-1.5 rounded-[var(--org-radius-sm)] bg-[var(--org-gold)] px-3.5 py-2 text-xs font-bold text-[#0b2419] shadow-sm transition hover:bg-[#efd685] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--org-gold)]";

export const ORG_HERO_SECONDARY_CTA =
  "inline-flex min-h-10 items-center gap-1.5 rounded-[var(--org-radius-sm)] border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--org-gold)]";
