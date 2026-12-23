export const AVATAR_OUTPUT_SIZE = 512;
export const AVATAR_MIN_ZOOM = 1;
export const AVATAR_MAX_ZOOM = 3;

export type AvatarCropTransform = {
  zoom: number;
  /** Degrees, snapped to quarter turns for cover maths. */
  rotation: number;
  /** Centre shift in output pixels, clamped so the photo always fills the square. */
  offsetX: number;
  offsetY: number;
};

export const DEFAULT_AVATAR_CROP: AvatarCropTransform = {
  zoom: 1,
  rotation: 0,
  offsetX: 0,
  offsetY: 0,
};

export type AvatarCropLayout = {
  quarter: number;
  scale: number;
  drawWidth: number;
  drawHeight: number;
  offsetX: number;
  offsetY: number;
};

/** Cover-fit geometry for a square crop at any zoom, quarter rotation and pan. */
export function avatarCropLayout(
  naturalWidth: number,
  naturalHeight: number,
  size: number,
  transform: AvatarCropTransform
): AvatarCropLayout {
  const safeWidth = Math.max(1, naturalWidth);
  const safeHeight = Math.max(1, naturalHeight);
  const quarter = (((Math.round(transform.rotation / 90) % 4) + 4) % 4);
  const swapped = quarter % 2 === 1;
  const boxWidth = swapped ? safeHeight : safeWidth;
  const boxHeight = swapped ? safeWidth : safeHeight;
  const cover = Math.max(size / boxWidth, size / boxHeight);
  const zoom = Math.min(AVATAR_MAX_ZOOM, Math.max(AVATAR_MIN_ZOOM, transform.zoom));
  const scale = cover * zoom;
  const drawWidth = boxWidth * scale;
  const drawHeight = boxHeight * scale;
  const maxX = Math.max(0, (drawWidth - size) / 2);
  const maxY = Math.max(0, (drawHeight - size) / 2);
  const offsetX = Math.min(maxX, Math.max(-maxX, transform.offsetX)) || 0;
  const offsetY = Math.min(maxY, Math.max(-maxY, transform.offsetY)) || 0;
  return { quarter, scale, drawWidth, drawHeight, offsetX, offsetY };
}

type DrawableImage = CanvasImageSource & { naturalWidth: number; naturalHeight: number };

export function drawAvatarCrop(
  ctx: CanvasRenderingContext2D,
  image: DrawableImage,
  size: number,
  transform: AvatarCropTransform
): AvatarCropLayout {
  const layout = avatarCropLayout(image.naturalWidth, image.naturalHeight, size, transform);
  const width = image.naturalWidth * layout.scale;
  const height = image.naturalHeight * layout.scale;
  ctx.save();
  ctx.clearRect(0, 0, size, size);
  ctx.translate(size / 2 + layout.offsetX, size / 2 + layout.offsetY);
  ctx.rotate((layout.quarter * Math.PI) / 2);
  ctx.drawImage(image, -width / 2, -height / 2, width, height);
  ctx.restore();
  return layout;
}
