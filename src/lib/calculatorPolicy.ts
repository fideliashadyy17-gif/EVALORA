/**
 * M9 — examination calculator policy (additive, backward compatible).
 *
 * Existing examination settings store `calculator: boolean` and
 * `calculator_mode: "basic" | "scientific"`. Every existing examination keeps
 * that meaning unchanged. New examinations additionally store
 * `calculator_kind: "none" | "basic" | "scientific" | "graphing"`, which is the
 * single source of truth when present. This module is the only place that maps
 * one representation onto the other so no candidate surface can ever grant a
 * calculator the examination did not authorize.
 */

export type CalculatorKind = "none" | "basic" | "scientific" | "graphing";

export type ExamCalculatorSettings = {
  /** Legacy toggle, preserved verbatim for existing examinations. */
  calculator?: unknown;
  calculator_mode?: unknown;
  calculator_angle_mode?: unknown;
  /** Additive M9 policy. Absent on all pre-M9 examinations. */
  calculator_kind?: unknown;
  calculator_policy?: unknown;
};

export const CALCULATOR_KINDS: readonly CalculatorKind[] = ["none", "basic", "scientific", "graphing"];

export function normalizeCalculatorKind(value: unknown): CalculatorKind | null {
  return CALCULATOR_KINDS.includes(value as CalculatorKind) ? (value as CalculatorKind) : null;
}

/**
 * Resolve the effective calculator for an examination's `settings` object.
 * `calculator_kind` wins whenever it is valid; otherwise the legacy boolean and
 * mode determine the effective kind exactly as they did before M9.
 */
export function resolveExamCalculator(settings: ExamCalculatorSettings | null | undefined): {
  kind: CalculatorKind;
  enabled: boolean;
  angleMode: "deg" | "rad";
} {
  const raw = settings ?? {};
  const fromKind = normalizeCalculatorKind(raw.calculator_kind);
  const kind: CalculatorKind = fromKind ?? (raw.calculator === true
    ? raw.calculator_mode === "basic" ? "basic" : "scientific"
    : "none");
  return {
    kind,
    enabled: kind !== "none",
    angleMode: raw.calculator_angle_mode === "rad" ? "rad" : "deg",
  };
}

/** Parse a creation/edit form value into the stored `calculator_kind`. */
export function parseCalculatorFormValue(raw: unknown, allowed: boolean): CalculatorKind {
  const requested = normalizeCalculatorKind(raw);
  if (!allowed || !requested || requested === "none") return "none";
  return requested;
}

/**
 * Settings fragment written when a new examination is created or when its
 * calculator is edited. Legacy keys stay in sync so older readers and any
 * pre-M9 code path see exactly the same decision.
 */
export function calculatorSettingsPatch(kind: CalculatorKind, angleMode: "deg" | "rad" = "deg") {
  return {
    calculator: kind !== "none",
    calculator_kind: kind,
    calculator_mode: kind === "basic" ? "basic" : "scientific",
    calculator_angle_mode: angleMode,
  };
}

/** Human-readable label, used in editor summaries and evidence. */
export const CALCULATOR_KIND_LABEL: Record<CalculatorKind, string> = {
  none: "No calculator",
  basic: "Basic calculator",
  scientific: "Scientific calculator",
  graphing: "Graphing calculator (calculus)",
};
