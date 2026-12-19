"use client";

/**
 * Client-side photo crop for certificate portraits: pan + zoom inside the
 * print aspect ratio, then export a cropped JPEG/PNG — no server round trip
 * for the edit itself. Used by Option B (ceremony photos) and the registry's
 * attach-photo action.
 */
import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";

export interface PhotoCropModalProps {
  file: File;
  /** Width / height of the print area (e.g. 112/140 ≈ 0.8). */
  aspect?: number;
  onCancel: () => void;
  onCropped: (file: File) => void;
}

export function PhotoCropModal({ file, aspect = 0.8, onCancel, onCropped }: PhotoCropModalProps) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => setImg(image);
    image.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const frameW = 280;
  const frameH = Math.round(frameW / aspect);

  const onPointerDown = (event: RPointerEvent) => {
    dragRef.current = { x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y };
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = (event: RPointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    setOffset({ x: drag.ox + (event.clientX - drag.x), y: drag.oy + (event.clientY - drag.y) });
  };
  const onPointerUp = () => {
    dragRef.current = null;
  };

  const crop = useCallback(() => {
    if (!img) return;
    setBusy(true);
    try {
      // Cover-fit the image into the frame at zoom 1, then apply pan/zoom.
      const base = Math.max(frameW / img.width, frameH / img.height);
      const scale = base * zoom;
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const dx = (frameW - drawW) / 2 + offset.x;
      const dy = (frameH - drawH) / 2 + offset.y;

      const canvas = document.createElement("canvas");
      canvas.width = frameW * 2; // 2x for print sharpness
      canvas.height = frameH * 2;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas unavailable");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, dx * 2, dy * 2, drawW * 2, drawH * 2);

      canvas.toBlob(
        (blob) => {
          setBusy(false);
          if (!blob) {
            onCancel();
            return;
          }
          const ext = blob.type === "image/png" ? "png" : "jpg";
          const cropped = new File([blob], `photo-crop.${ext}`, { type: blob.type });
          onCropped(cropped);
        },
        "image/jpeg",
        0.92,
      );
    } catch {
      setBusy(false);
      onCancel();
    }
  }, [img, zoom, offset, frameW, frameH, onCropped, onCancel]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" onClick={onCancel}>
      <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-sm font-semibold text-slate-900">Crop the photo</h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Drag to reposition, zoom until the face sits inside the frame. This is exactly what prints.
        </p>

        <div
          ref={frameRef}
          className="relative mx-auto mt-4 overflow-hidden rounded-lg border-2 border-emerald-600 bg-slate-100"
          style={{ width: frameW, height: frameH, cursor: "grab", touchAction: "none" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerUp}
        >
          {img && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={img.src}
              alt=""
              className="pointer-events-none absolute left-1/2 top-1/2 max-w-none select-none"
              style={{
                width: Math.max(frameW, img.width * Math.max(frameW / img.width, frameH / img.height) * zoom),
                transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
              }}
              draggable={false}
            />
          )}
          <div className="pointer-events-none absolute inset-0 border border-dashed border-white/60" />
        </div>

        <label className="mt-3 block text-xs font-medium text-slate-600">
          Zoom
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="mt-1 w-full accent-emerald-700"
          />
        </label>

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={crop}
            disabled={busy || !img}
            className="rounded-md bg-emerald-700 px-4 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {busy ? "Cropping…" : "Use this crop"}
          </button>
        </div>
      </div>
    </div>
  );
}
