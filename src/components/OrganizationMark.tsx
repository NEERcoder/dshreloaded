import { useState } from "react";
import { orgMonogram, orgTint } from "../lib/javlinListing";
import { sanitizeExternalUrl } from "../lib/urlSafety";

export default function OrganizationMark({ name, logo, className = "h-9 w-9 rounded-xl" }: {
  name: string;
  logo?: string | null;
  className?: string;
}) {
  const [failed, setFailed] = useState<string>();
  const url = sanitizeExternalUrl(logo);
  const image = url && url !== failed;
  return (
    <span aria-hidden="true" className={`org-mark ${className}`}
      style={{ backgroundColor: image ? "white" : orgTint(name) }}>
      {image ? <img src={url} alt="" loading="lazy" onError={() => setFailed(url)} /> : orgMonogram(name).slice(0, 2)}
    </span>
  );
}
