import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import Icon from "../Icon";
import {
  AVATAR_MAX_ZOOM,
  AVATAR_MIN_ZOOM,
  AVATAR_OUTPUT_SIZE,
  DEFAULT_AVATAR_CROP,
  avatarCropLayout,
  drawAvatarCrop,
  type AvatarCropTransform,
} from "../../lib/avatarCrop";

type Props = {
  file: File;
  saving: boolean;
  error: string | null;
  onCancel: () => void;
  onPickAnother: () => void;
  onConfirm: (cropped: File) => void;
};

const PREVIEW_BACKING_SIZE = 640;

export default function AvatarCropDialog({ file, saving, error, onCancel, onPickAnother, onConfirm }: Props) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [transform, setTransform] = useState<AvatarCropTransform>(DEFAULT_AVATAR_CROP);
  const [loadError, setLoadError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ pointerId: number; x: number; y: number; originX: number; originY: number } | null>(null);
  const titleId = useId();
  const hintId = useId();
  const zoomId = useId();

  useEffect(() => {
    let cancelled = false;
    const url = URL.createObjectURL(file);
    const img = new Image();
    setImage(null);
    setLoadError(null);
    setTransform(DEFAULT_AVATAR_CROP);
    img.onload = () => {
      if (cancelled) return;
      setImage(img);
    };
    img.onerror = () => {
      if (cancelled) return;
      setLoadError("That image couldn't be opened. Try another PNG, JPG or WebP.");
    };
    img.src = url;
    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  useEffect(() => {
    if (!image) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    drawAvatarCrop(ctx, image, canvas.width, transform);
  }, [image, transform]);

  useEffect(() => {
    dialogRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !saving) {
        event.preventDefault();
        onCancel();
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onCancel, saving]);

  function applyPatch(patch: Partial<AvatarCropTransform>) {
    setTransform((current) => {
      const merged = { ...current, ...patch };
      if (typeof patch.rotation === "number" && patch.rotation !== current.rotation) {
        merged.offsetX = 0;
        merged.offsetY = 0;
      }
      if (!image) return merged;
      const layout = avatarCropLayout(image.naturalWidth, image.naturalHeight, AVATAR_OUTPUT_SIZE, merged);
      merged.offsetX = layout.offsetX;
      merged.offsetY = layout.offsetY;
      return merged;
    });
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!image || saving) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      originX: transform.offsetX,
      originY: transform.offsetY,
    };
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !image) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = AVATAR_OUTPUT_SIZE / Math.max(1, rect.width);
    applyPatch({
      offsetX: drag.originX + (event.clientX - drag.x) * ratio,
      offsetY: drag.originY + (event.clientY - drag.y) * ratio,
    });
  }

  function handlePointerEnd(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    }
  }

  function confirmCrop() {
    if (!image || saving) return;
    const stage = document.createElement("canvas");
    stage.width = AVATAR_OUTPUT_SIZE;
    stage.height = AVATAR_OUTPUT_SIZE;
    const out = document.createElement("canvas");
    out.width = AVATAR_OUTPUT_SIZE;
    out.height = AVATAR_OUTPUT_SIZE;
    const stageCtx = stage.getContext("2d");
    const outCtx = out.getContext("2d");
    if (!stageCtx || !outCtx) {
      setLoadError("Your browser couldn't prepare this photo. Try another one.");
      return;
    }
    drawAvatarCrop(stageCtx, image, AVATAR_OUTPUT_SIZE, transform);
    outCtx.fillStyle = "#ffffff";
    outCtx.fillRect(0, 0, AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE);
    outCtx.drawImage(stage, 0, 0);
    out.toBlob(
      (blob) => {
        if (!blob) {
          setLoadError("We couldn't prepare that photo. Try another one.");
          return;
        }
        const base = file.name.replace(/\.[^.]+$/, "") || "avatar";
        onConfirm(new File([blob], `${base}-cropped.jpg`, { type: "image/jpeg", lastModified: Date.now() }));
      },
      "image/jpeg",
      0.9
    );
  }

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="dash-crop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onCancel();
      }}
    >
      <div
        className="dash-crop__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={hintId}
        tabIndex={-1}
        ref={dialogRef}
      >
        <div className="dash-crop__head">
          <div>
            <h2 id={titleId}>Adjust your photo</h2>
            <p id={hintId}>Drag to reposition, zoom to resize, rotate if needed.</p>
          </div>
          <button
            type="button"
            className="dash-crop__close"
            aria-label="Close photo editor"
            onClick={onCancel}
            disabled={saving}
          >
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>

        <div className="dash-crop__stage">
          {loadError ? (
            <div className="dash-crop__fallback" role="alert">
              <Icon name="image" className="h-6 w-6" />
              <p>{loadError}</p>
            </div>
          ) : !image ? (
            <div className="dash-crop__fallback" role="status">
              <span className="dash-boot__spinner" aria-hidden="true" />
              <p>Opening photo…</p>
            </div>
          ) : (
            <>
              <canvas
                ref={canvasRef}
                width={PREVIEW_BACKING_SIZE}
                height={PREVIEW_BACKING_SIZE}
                className="dash-crop__canvas"
                aria-label="Photo preview. Drag to reposition the crop."
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerEnd}
                onPointerCancel={handlePointerEnd}
              />
              <span className="dash-crop__mask" aria-hidden="true" />
            </>
          )}
        </div>

        <div className="dash-crop__controls">
          <div className="dash-crop__zoom-row">
            <button
              type="button"
              className="dash-crop__icon-btn"
              aria-label="Zoom out"
              onClick={() => applyPatch({ zoom: transform.zoom - 0.15 })}
              disabled={!image || saving || transform.zoom <= AVATAR_MIN_ZOOM}
            >
              <Icon name="minus" className="h-4 w-4" />
            </button>
            <label className="dash-crop__zoom-label" htmlFor={zoomId}>
              <span className="sr-only">Zoom</span>
              <input
                id={zoomId}
                className="dash-crop__slider"
                type="range"
                min={AVATAR_MIN_ZOOM}
                max={AVATAR_MAX_ZOOM}
                step={0.01}
                value={transform.zoom}
                onChange={(event) => applyPatch({ zoom: Number(event.target.value) })}
                disabled={!image || saving}
              />
            </label>
            <button
              type="button"
              className="dash-crop__icon-btn"
              aria-label="Zoom in"
              onClick={() => applyPatch({ zoom: transform.zoom + 0.15 })}
              disabled={!image || saving || transform.zoom >= AVATAR_MAX_ZOOM}
            >
              <Icon name="plus" className="h-4 w-4" />
            </button>
          </div>
          <div className="dash-crop__tools">
            <button
              type="button"
              className="dash-crop__tool"
              onClick={() => applyPatch({ rotation: transform.rotation + 90 })}
              disabled={!image || saving}
            >
              <Icon name="refresh" className="h-4 w-4" /> Rotate
            </button>
            <button
              type="button"
              className="dash-crop__tool"
              onClick={() => applyPatch({ zoom: 1, rotation: 0, offsetX: 0, offsetY: 0 })}
              disabled={!image || saving}
            >
              Reset
            </button>
            <button type="button" className="dash-crop__tool" onClick={onPickAnother} disabled={saving}>
              <Icon name="upload" className="h-4 w-4" /> Change
            </button>
          </div>
        </div>

        {error ? (
          <p className="dash-crop__error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="dash-crop__actions">
          <button type="button" className="dash-btn dash-btn--secondary" onClick={onCancel} disabled={saving}>
            Cancel
          </button>
          <button
            type="button"
            className="dash-btn dash-btn--primary"
            onClick={confirmCrop}
            disabled={!image || saving || Boolean(loadError)}
          >
            {saving ? (
              <>
                <Icon name="loader" className="h-4 w-4 animate-spin" /> Saving…
              </>
            ) : (
              <>
                <Icon name="check" className="h-4 w-4" /> Use this photo
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
