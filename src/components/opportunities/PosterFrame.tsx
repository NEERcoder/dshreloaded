import { useState } from "react";
import type { OpportunityRecord } from "../../lib/dataAccess";
import { posterCropStyle } from "../../lib/posterCrop";
import { CategoryGlyph } from "../FeatureIcon";

/**
 * The 676:451 card poster.
 *
 * `object-cover` alone would crop whatever it liked, so an admin-saved framing
 * is applied over it. The image itself is the untouched original — the crop is
 * geometry, and the detail page keeps rendering the whole poster.
 */
export default function PosterFrame({
  item,
  className = "",
  ratio = "676 / 451",
}: {
  item: Pick<OpportunityRecord, "title" | "category" | "imageUrl" | "posterCrop">;
  className?: string;
  /** CSS aspect-ratio of the frame; the default is the 676:451 card poster. */
  ratio?: string;
}) {
  const [ratioWidth, ratioHeight] = ratio.split("/").map(Number);
  const frameAspect =
    Number.isFinite(ratioWidth) && ratioWidth > 0 && Number.isFinite(ratioHeight) && ratioHeight > 0
      ? ratioWidth / ratioHeight
      : undefined;
  const imageUrl = item.imageUrl;
  const [loadedImage, setLoadedImage] = useState<{ url: string; aspect: number } | null>(null);
  const imageAspect = loadedImage?.url === imageUrl ? loadedImage.aspect : null;
  const savedAspect = item.posterCrop?.ar;
  const crop =
    savedAspect === undefined ||
    imageAspect === null ||
    Math.abs(savedAspect - imageAspect) < 0.02
      ? item.posterCrop
      : null;

  return (
    <div className={`relative w-full overflow-hidden bg-surface-soft ${className}`} style={{ aspectRatio: ratio }}>
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={`${item.title} poster`}
          loading="lazy"
          decoding="async"
          className="max-w-none"
          onLoad={(event) => {
            const image = event.currentTarget;
            if (image.naturalWidth > 0 && image.naturalHeight > 0) {
              setLoadedImage({ url: imageUrl, aspect: image.naturalWidth / image.naturalHeight });
            }
          }}
          style={posterCropStyle(crop, frameAspect)}
        />
      ) : (
        <span aria-hidden="true" className="poster-empty flex h-full w-full flex-col items-center justify-center gap-1.5">
          <CategoryGlyph category={item.category} size="large" className="h-9 w-9" />
          <span className="text-[10px] font-extrabold uppercase tracking-[0.16em]">{item.category}</span>
        </span>
      )}
    </div>
  );
}
