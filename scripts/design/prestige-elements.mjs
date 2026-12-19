/**
 * "Olympiad Prestige" certificate composition — the draft design awaiting
 * the owner's approval. Pure data: builds the CertElement[] array consumed
 * BOTH by the live Certificate Designer (via the templates API) and by the
 * offline PDF renderer, so what is shown in the editor is what prints.
 *
 * Art direction: deep Oak green (#123524/#0C2A1B) as the institutional
 * colour, refined gold (#C9A227/#8A6D0F) for ornament, ivory (#FBF7EC)
 * paper, and a composed field of authentic mathematical watermark
 * expressions in pale green/gold tints. Only elements that render
 * identically in the HTML canvas and pdf-lib are used (rects + text +
 * images + QR — no SVG lines, which layer differently between the two).
 */

export const W = 841.89; // A4 landscape, points
export const H = 595.28;

export const PALETTE = {
  ivory: "#FBF7EC",
  green: "#123524",
  greenDeep: "#0C2A1B",
  greenMid: "#3D5A4C",
  gold: "#C9A227",
  goldDeep: "#8A6D0F",
  goldLight: "#F0D98C",
  wmGreenA: "#E9F1E7",
  wmGreenB: "#DFEBE1",
  wmGoldA: "#F5EECF",
  wmGoldB: "#F1E7C8",
  wmGhost: "#EEF4EC",
};

let seq = 0;
const nid = (p) => `${p}-${(seq++).toString(36)}`;

const rect = (id, x, y, w, h, fill, stroke = null, strokeWidth = 0) => ({
  id, type: "rect", x, y, w, h, fill, stroke, strokeWidth, radius: 0,
});

const text = (id, value, x, y, w, h, fontSize, opts = {}) => ({
  id, type: "text", x, y, w, h, text: value, fontSize,
  fontFamily: opts.fontFamily ?? "serif",
  fontWeight: opts.fontWeight ?? "regular",
  italic: opts.italic ?? false,
  color: opts.color ?? PALETTE.green,
  align: opts.align ?? "center",
  lineHeight: opts.lineHeight ?? 1.2,
  uppercase: opts.uppercase ?? false,
});

/** Authentic mathematical watermark — real notation, pale tint, background. */
const wm = (value, x, y, w, h, fontSize, color, align = "left") =>
  text(nid("wm"), value, x, y, w, h, fontSize, { color, align, lineHeight: 1.35, fontWeight: "regular" });

export function buildPrestigeElements() {
  seq = 0;
  const cx = W / 2;
  const els = [];

  // ── Paper ──────────────────────────────────────────────────────────────
  els.push(rect("paper-ivory", 0, 0, W, H, PALETTE.ivory));

  // ── Composed mathematical watermark field ─────────────────────────────
  // Ghost centrepiece, felt but never loud, behind the student name.
  els.push(wm("∑", cx - 85, 168, 170, 175, 150, PALETTE.wmGhost, "center"));
  els.push(wm("∫", 150, 300, 100, 140, 118, PALETTE.wmGoldA, "center"));
  els.push(wm("π", 640, 306, 110, 130, 110, PALETTE.wmGreenA, "center"));

  // Symbol columns — the classical alphabet of the competition.
  els.push(wm("∑\n∫\n√\n∞\nΔ\nθ\n≡\n≈\n∂\n∇\nπ", 40, 168, 24, 268, 15, PALETTE.wmGreenB, "center"));
  els.push(wm("φ\nλ\nσ\nμ\nα\nβ\nΓ\nΩ\nΣ\nΠ\n∈", 782, 168, 24, 268, 15, PALETTE.wmGoldA, "center"));

  // Expressions, arranged as an artistic perimeter ring.
  els.push(wm("a² + b² = c²", 62, 66, 170, 18, 13, PALETTE.wmGreenA));
  els.push(wm("e^(iπ) + 1 = 0", 62, 86, 170, 18, 12, PALETTE.wmGoldB));
  els.push(wm("∑ 1/k² = π²/6", 612, 66, 170, 18, 13, PALETTE.wmGreenA, "right"));
  els.push(wm("sin²θ + cos²θ = 1", 592, 86, 190, 18, 12, PALETTE.wmGoldB, "right"));
  // Left column clear of the symbol stack (x ≥ 72), right column clear of
  // the φλσμ stack (x + w ≤ 770), bottom rows sit in the gap between the
  // signature blocks (x 255–555) so nothing collides with signatures/QR.
  els.push(wm("∫ e^(-x²) dx = √π / 2", 72, 168, 210, 18, 12, PALETTE.wmGreenB));
  els.push(wm("x = (-b ± √(b² - 4ac)) / 2a", 72, 344, 215, 18, 12, PALETTE.wmGoldB));
  els.push(wm("θ = arctan(y / x)", 72, 372, 180, 17, 11, PALETTE.wmGreenA));
  els.push(wm("π ≈ 3.14159", 72, 400, 150, 17, 11, PALETTE.wmGoldA));
  els.push(wm("∇ · F = ∂F/∂x + ∂F/∂y", 612, 168, 158, 18, 12, PALETTE.wmGreenB, "right"));
  els.push(wm("φ = (1 + √5) / 2", 622, 344, 148, 18, 12, PALETTE.wmGoldB, "right"));
  els.push(wm("det(A − λI) = 0", 632, 372, 138, 17, 11, PALETTE.wmGreenA, "right"));
  els.push(wm("a ≡ b (mod n)", 642, 400, 128, 17, 11, PALETTE.wmGoldA, "right"));
  els.push(wm("lim(n→∞) (1 + 1/n)ⁿ = e", 72, 432, 215, 18, 12, PALETTE.wmGreenB));
  els.push(wm("∑ k = n(n + 1) / 2", 592, 432, 178, 18, 12, PALETTE.wmGoldB, "right"));
  els.push(wm("∀ε > 0  ∃δ > 0", 255, 460, 170, 17, 11, PALETTE.wmGoldA));
  els.push(wm("C(n,k) = n! / (k!(n−k)!)", 568, 460, 204, 17, 11, PALETTE.wmGreenA, "right"));
  els.push(wm("z = x + iy", 255, 488, 130, 17, 11, PALETTE.wmGreenA));
  els.push(wm("∂²u/∂t² = c² ∇²u", 618, 488, 152, 17, 11, PALETTE.wmGoldB, "right"));
  els.push(wm("x ∈ (−∞, ∞)", 420, 488, 130, 17, 11, PALETTE.wmGreenB));
  els.push(wm("Γ(n) = (n − 1)!", 445, 460, 110, 17, 11, PALETTE.wmGreenB, "right"));

  // ── Engraved frame: deep green rule, gold rule, gold hairline ─────────
  els.push(rect("frame-green", 18, 18, W - 36, H - 36, null, PALETTE.green, 3));
  els.push(rect("frame-gold", 28, 28, W - 56, H - 56, null, PALETTE.gold, 1.5));
  els.push(rect("frame-hair", 33, 33, W - 66, H - 66, null, PALETTE.gold, 0.5));

  // Corner brackets (thin filled rects — identical in canvas and PDF).
  const B = 64, T = 1.4, off = 44;
  els.push(rect("corner-tl-h", off, off, B, T, PALETTE.green));
  els.push(rect("corner-tl-v", off, off, T, B, PALETTE.green));
  els.push(rect("corner-tr-h", W - off - B, off, B, T, PALETTE.green));
  els.push(rect("corner-tr-v", W - off - T, off, T, B, PALETTE.green));
  els.push(rect("corner-bl-h", off, H - off - T, B, T, PALETTE.green));
  els.push(rect("corner-bl-v", off, H - off - B, T, B, PALETTE.green));
  els.push(rect("corner-br-h", W - off - B, H - off - T, B, T, PALETTE.green));
  els.push(rect("corner-br-v", W - off - T, H - off - B, T, B, PALETTE.green));

  // Gold diamonds on the hairline crossings.
  els.push(text("dia-tl", "◆", 24, 24, 18, 18, 15, { color: PALETTE.gold }));
  els.push(text("dia-tr", "◆", W - 42, 24, 18, 18, 15, { color: PALETTE.gold }));
  els.push(text("dia-bl", "◆", 24, H - 42, 18, 18, 15, { color: PALETTE.gold }));
  els.push(text("dia-br", "◆", W - 42, H - 42, 18, 18, 15, { color: PALETTE.gold }));

  // ── Identity ───────────────────────────────────────────────────────────
  els.push({
    id: "logo", type: "image", x: cx - 66, y: 40, w: 132, h: 64,
    source: "logo", customUrl: null, fit: "contain", radius: 0, opacity: 1, frame: false,
  });
  els.push(text("org-name", "{{organization}}", cx - 300, 112, 600, 18, 13, {
    fontWeight: "bold", uppercase: true, color: PALETTE.green,
  }));
  els.push(rect("org-rule", cx - 70, 136, 140, 1.6, PALETTE.gold));

  // ── Title block ────────────────────────────────────────────────────────
  els.push(text("title", "Certificate of Achievement", cx - 300, 150, 600, 42, 30, {
    fontWeight: "bold", color: PALETTE.greenDeep,
  }));
  els.push(text("title-dia-l", "◆", 150, 162, 18, 18, 12, { color: PALETTE.gold }));
  els.push(text("title-dia-r", "◆", W - 168, 162, 18, 18, 12, { color: PALETTE.gold }));
  els.push(rect("title-rule-a", cx - 110, 198, 220, 1.4, PALETTE.gold));
  els.push(rect("title-rule-b", cx - 55, 203.5, 110, 0.8, PALETTE.green));

  // ── The student — central visual focus ────────────────────────────────
  els.push(text("certify", "This is to certify that", cx - 300, 214, 600, 20, 14, {
    italic: true, color: PALETTE.greenMid,
  }));
  els.push(text("student", "{{student_name}}", cx - 320, 240, 640, 56, 46, {
    fontWeight: "bold", color: PALETTE.greenDeep, lineHeight: 1.15,
  }));
  els.push(rect("name-rule", cx - 210, 300, 420, 0.8, PALETTE.green));
  els.push(text("awarded", "has been awarded the distinction of", cx - 300, 308, 600, 18, 13, {
    italic: true, color: PALETTE.greenMid,
  }));

  // ── Distinction & context — strong, but below the name in scale ───────
  els.push(text("distinction", "{{distinction}}", cx - 300, 330, 600, 38, 30, {
    fontWeight: "bold", color: PALETTE.goldDeep,
  }));
  els.push(text("competition", "at {{competition}}", cx - 300, 372, 600, 22, 15, {
    color: PALETTE.green,
  }));
  els.push(text("meta", "{{phase}}  ·  {{season}}  ·  {{class}}", cx - 300, 396, 600, 18, 12, {
    color: PALETTE.greenMid,
  }));

  // ── Score & rank medallion badges ──────────────────────────────────────
  els.push(rect("badge-score", cx - 175, 420, 150, 32, PALETTE.green));
  els.push(text("badge-score-t", "SCORE   {{score}}", cx - 175, 427, 150, 20, 13, {
    fontFamily: "sans", fontWeight: "bold", color: PALETTE.goldLight,
  }));
  els.push(rect("badge-rank", cx + 25, 420, 150, 32, PALETTE.green));
  els.push(text("badge-rank-t", "RANK   {{rank}}", cx + 25, 427, 150, 20, 13, {
    fontFamily: "sans", fontWeight: "bold", color: PALETTE.goldLight,
  }));

  // ── Optional student photo (dashed frame until a photo is attached) ────
  els.push({
    id: "photo", type: "image", x: 700, y: 246, w: 74, h: 98,
    source: "photo", customUrl: null, fit: "cover", radius: 4, opacity: 1, frame: true,
  });

  // ── Signature areas — one shared layout for both signatories ──────────
  // [ clean signature space ] → [ clearly visible signature line ]
  // → [ name ] → [ official title ]. The ivory backing keeps the space
  // free of watermark text; both lines share one weight so the hierarchy
  // reads identically on the left and right.
  els.push(rect("sig-director-back", 70, 462, 170, 46, PALETTE.ivory));
  els.push({
    id: "sig-director", type: "image", x: 70, y: 462, w: 170, h: 46,
    source: "director_signature", customUrl: null, fit: "contain", radius: 0, opacity: 1, frame: false,
  });
  els.push(rect("rule-director", 70, 514, 170, 1.4, PALETTE.green));
  els.push(text("director", "{{director}}", 70, 518, 170, 16, 12, { fontWeight: "bold" }));
  els.push(text("director-title", "{{director_title}}", 70, 534, 170, 14, 9.5, { color: PALETTE.greenMid }));

  // 190pt keeps "Mr. Moukoddim SADIKOU" on one line in DejaVu Serif Bold
  // while still clearing the QR (ends x≈750, QR starts x=758).
  els.push(rect("sig-head-back", W - 282, 462, 190, 46, PALETTE.ivory));
  els.push({
    id: "sig-head", type: "image", x: W - 282, y: 462, w: 190, h: 46,
    source: "head_signature", customUrl: null, fit: "contain", radius: 0, opacity: 1, frame: false,
  });
  els.push(rect("rule-head", W - 282, 514, 190, 1.4, PALETTE.green));
  els.push(text("head", "{{head}}", W - 282, 518, 190, 16, 12, { fontWeight: "bold" }));
  els.push(text("head-title", "{{head_title}}", W - 282, 534, 190, 14, 9.5, { color: PALETTE.greenMid }));

  // ── Footer: number, issuer, QR verification ───────────────────────────
  els.push(text("number", "{{certificate_number}}", 54, 550, 280, 14, 9, {
    fontFamily: "sans", align: "left", color: PALETTE.greenMid,
  }));
  els.push(text("footer", "Issued by {{organization}}  ·  {{date}}", cx - 170, 550, 340, 14, 9.5, {
    color: PALETTE.greenMid,
  }));
  els.push({ id: "qr", type: "qr", x: 758, y: 506, w: 40, h: 40, color: PALETTE.green });

  return els;
}
