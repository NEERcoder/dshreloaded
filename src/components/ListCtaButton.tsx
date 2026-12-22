import { useLocation } from "../lib/router";
import { listCtaLabel } from "../lib/listCta";
import { EXTERNAL_LINK_PROPS, ORGANIZER_FORM_URL } from "../lib/organizerCta";

export default function ListCtaButton({ className = "" }: { className?: string }) {
  const { path } = useLocation();
  return (
    <a
      href={ORGANIZER_FORM_URL}
      {...EXTERNAL_LINK_PROPS}
      className={`list-cta-btn ${className}`.trim()}
    >
      {listCtaLabel(path)}
    </a>
  );
}
