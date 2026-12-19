"use client";

/**
 * The certificate designer canvas — a genuine visual editor on a true-A4
 * surface (1 unit = 1 PDF point). Elements can be selected, dragged, resized
 * and edited through the inspector; every control mutates real template state
 * that the renderer consumes, so nothing here is decorative.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from "react";
import QRCode from "qrcode";
import {
  A4,
  resolveTokens,
  type CertElement,
  type CertificateData,
  type Orientation,
} from "@/lib/certificates/types";

export interface CanvasProps {
  orientation: Orientation;
  elements: CertElement[];
  selectedId: string | null;
  previewData: CertificateData;
  assetUrls: Record<string, string | null>;
  photoEnabled: boolean;
  onSelect: (id: string | null) => void;
  onUpdate: (id: string, patch: Partial<CertElement>) => void;
  /** Overlay mode shows the variable-data layer only (what the overlay prints). */
  layer?: "complete" | "overlay" | "preprint";
}

const SERIF_STACK = "var(--font-display, Georgia, 'Times New Roman', serif)";
const SANS_STACK = "var(--font-body, system-ui, -apple-system, 'Segoe UI', sans-serif)";

function useQrSvg(payload: string): string | null {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    QRCode.toString(payload, { type: "svg", margin: 0, errorCorrectionLevel: "M", width: 240 })
      .then((result) => {
        if (!cancelled) setSvg(result);
      })
      .catch(() => {
        if (!cancelled) setSvg(null);
      });
    return () => {
      cancelled = true;
    };
  }, [payload]);
  return svg;
}

function QrBox({ payload }: { payload: string }) {
  const svg = useQrSvg(payload);
  // Fill the element box exactly (the parent carries el.w × el.h × scale)
  // and clip the injected SVG — qrcode's markup ships its own intrinsic
  // size, which otherwise paints past the A4 frame.
  if (!svg) {
    return (
      <div
        className="flex h-full w-full items-center justify-center border border-dashed border-neutral-400 text-[9px] text-neutral-500"
      >
        QR
      </div>
    );
  }
  return (
    <div
      className="h-full w-full overflow-hidden bg-white [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

export function CertificateCanvas({
  orientation,
  elements,
  selectedId,
  previewData,
  assetUrls,
  photoEnabled,
  onSelect,
  onUpdate,
  layer = "complete",
}: CanvasProps) {
  const dims = A4[orientation];
  const wrapRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  // Fit the A4 surface to the available width (capped at 1.15x for readability).
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      const width = el.clientWidth - 32;
      const next = Math.min(1.15, Math.max(0.4, width / dims.w));
      setScale(next);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [dims.w]);

  const dragRef = useRef<{
    id: string;
    mode: "move" | "resize";
    startX: number;
    startY: number;
    orig: CertElement;
  } | null>(null);

  const beginDrag = (event: RPointerEvent, element: CertElement, mode: "move" | "resize") => {
    event.stopPropagation();
    event.preventDefault();
    onSelect(element.id);
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
    dragRef.current = {
      id: element.id,
      mode,
      startX: event.clientX,
      startY: event.clientY,
      orig: { ...element },
    };
  };

  const onDragMove = (event: RPointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = (event.clientX - drag.startX) / scale;
    const dy = (event.clientY - drag.startY) / scale;
    const snap = (v: number) => Math.round(v * 2) / 2; // 0.5pt grid

    if (drag.mode === "move") {
      const orig = drag.orig as CertElement & { x: number; y: number };
      onUpdate(drag.id, { x: snap(Math.max(0, Math.min(dims.w - 20, orig.x + dx))), y: snap(Math.max(0, Math.min(dims.h - 10, orig.y + dy))) } as Partial<CertElement>);
      return;
    }

    const orig = drag.orig as CertElement & { w: number; h: number };
    const nextW = Math.max(20, snap(orig.w + dx));
    const nextH = Math.max(10, snap(orig.h + dy));
    if (drag.orig.type === "text") {
      // Resizing a text box scales the type with it.
      const ratio = Math.max(0.4, nextW / Math.max(1, orig.w));
      const fontSize = Math.max(6, Math.min(200, Math.round(((drag.orig as { fontSize: number }).fontSize ?? 14) * ratio * 10) / 10));
      onUpdate(drag.id, { w: nextW, h: nextH, fontSize } as Partial<CertElement>);
    } else {
      onUpdate(drag.id, { w: nextW, h: nextH } as Partial<CertElement>);
    }
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const visible = elements.filter((el) => {
    if (el.type === "image" && el.source === "photo" && !photoEnabled) return false;
    if (layer === "overlay") {
      if (el.type === "text") return /\{\{(student_name|score|date)\}\}/.test(el.text);
      if (el.type === "image") return el.source === "photo" || el.source === "director_signature" || el.source === "head_signature";
      return false;
    }
    if (layer === "preprint") {
      if (el.type === "text") return !/\{\{(student_name|score|date)\}\}/.test(el.text);
      if (el.type === "image") return el.source !== "photo" && el.source !== "director_signature" && el.source !== "head_signature";
      return true;
    }
    return true;
  });

  const qrPayload = useMemo(
    () => `https://evalora-edu.online/verify-certificate?n=${previewData.certificate_number || "EVAL-ORG-2027-COMP-000001"}`,
    [previewData.certificate_number],
  );

  return (
    <div ref={wrapRef} className="w-full overflow-auto p-4">
        <div
          data-testid="cert-a4-surface"
          className="relative mx-auto bg-white shadow-[0_10px_40px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/10"
          style={{ width: dims.w * scale, height: dims.h * scale }}
        onPointerDown={() => onSelect(null)}
        onPointerMove={onDragMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
      >
        <div
          className="absolute left-0 top-0 origin-top-left"
          style={{ width: dims.w, height: dims.h, transform: `scale(${scale})` }}
        >
          {/* Lines */}
          <svg className="pointer-events-none absolute inset-0" width={dims.w} height={dims.h}>
            {visible
              .filter((el) => el.type === "line")
              .map((el) => (
                <line
                  key={el.id}
                  x1={el.x}
                  y1={el.y}
                  x2={el.x + el.w}
                  y2={el.y + el.h}
                  stroke={el.color}
                  strokeWidth={el.strokeWidth}
                  className="pointer-events-auto cursor-move"
                  onPointerDown={(event) => beginDrag(event, el, "move")}
                />
              ))}
          </svg>

          {visible.map((el) => {
            const selected = el.id === selectedId;
            const outline = selected ? "1px solid #2563eb" : "1px solid transparent";
            const common: CSSProperties = {
              position: "absolute",
              left: el.x,
              top: el.y,
              width: el.w,
              height: el.h,
              outline,
              cursor: "move",
            };

            if (el.type === "text") {
              // Resolve tokens first, then apply `uppercase` (see render.ts).
              const resolved = resolveTokens(el.text, previewData);
              const text = el.uppercase ? resolved.toUpperCase() : resolved;
              return (
                <div
                  key={el.id}
                  style={{
                    ...common,
                    fontFamily: el.fontFamily === "sans" ? SANS_STACK : SERIF_STACK,
                    fontSize: el.fontSize,
                    fontWeight: el.fontWeight === "bold" ? 700 : 400,
                    fontStyle: el.italic ? "italic" : "normal",
                    color: el.color,
                    textAlign: el.align,
                    lineHeight: el.lineHeight,
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-word",
                    overflow: "hidden",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                  }}
                  onPointerDown={(event) => beginDrag(event, el, "move")}
                >
                  <span style={{ width: "100%" }}>{text || <span className="text-neutral-300">Empty text</span>}</span>
                  {selected && <ResizeHandle onPointerDown={(event) => beginDrag(event, el, "resize")} />}
                </div>
              );
            }

            if (el.type === "rect") {
              return (
                <div
                  key={el.id}
                  style={{
                    ...common,
                    background: el.fill ?? "transparent",
                    border: el.stroke ? `${el.strokeWidth}px solid ${el.stroke}` : "none",
                    boxSizing: "border-box",
                  }}
                  onPointerDown={(event) => beginDrag(event, el, "move")}
                >
                  {selected && <ResizeHandle onPointerDown={(event) => beginDrag(event, el, "resize")} />}
                </div>
              );
            }

            if (el.type === "qr") {
              return (
                <div
                  key={el.id}
                  style={common}
                  onPointerDown={(event) => beginDrag(event, el, "move")}
                >
                  <QrBox payload={qrPayload} />
                  {selected && <ResizeHandle onPointerDown={(event) => beginDrag(event, el, "resize")} />}
                </div>
              );
            }

            if (el.type === "line") return null;
            // images
            const assetKey =
              el.source === "custom"
                ? `custom:${el.customUrl ?? ""}`
                : el.source === "photo"
                  ? "photo"
                  : el.source;
            const src = assetUrls[assetKey] ?? null;
            const showPhotoPlaceholder = el.source === "photo" && !src;

            return (
              <div
                key={el.id}
                style={{
                  ...common,
                  border: showPhotoPlaceholder ? "1.5px dashed #64748b" : outline,
                  borderRadius: el.radius || 0,
                  overflow: "hidden",
                  background: showPhotoPlaceholder ? "#f8fafc" : "transparent",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: el.opacity,
                }}
                onPointerDown={(event) => beginDrag(event, el, "move")}
              >
                {showPhotoPlaceholder ? (
                  <span className="text-[11px] font-medium text-slate-500">📷 Photo area</span>
                ) : src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={src}
                    alt=""
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: el.fit === "cover" ? "cover" : el.fit === "stretch" ? "fill" : "contain",
                    }}
                    draggable={false}
                  />
                ) : (
                  <span className="text-[10px] text-slate-400">{el.source}</span>
                )}
                {selected && <ResizeHandle onPointerDown={(event) => beginDrag(event, el, "resize")} />}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function ResizeHandle({ onPointerDown }: { onPointerDown: (event: RPointerEvent) => void }) {
  return (
    <span
      className="absolute -bottom-1.5 -right-1.5 h-3 w-3 cursor-nwse-resize rounded-sm border border-white bg-blue-600 shadow"
      onPointerDown={onPointerDown}
      onClick={(event) => event.stopPropagation()}
    />
  );
}
