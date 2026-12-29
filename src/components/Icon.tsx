import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { name: string };

const paths: Record<string, JSX.Element> = {
  banknote:<g stroke="#00673f" strokeWidth=".7" strokeLinejoin="round" fill="#09b367"><path d="M2 7l7-4 13 6v8l-7 4L2 16z"/><path d="M2 7l13 6 7-4M2 10l13 6 7-4M2 13l13 6 7-4M15 13v8"/><path fill="#00673f" d="M8 18V9l7-3 1 .5-6 3.4V19z"/><ellipse cx="12" cy="8" rx="2" ry="1.2" fill="#00673f"/></g>,
  mentor: <><path d="m3 6 7-3 7 3-7 3zM6 8v2a4 4 0 0 0 8 0V8M3 21v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1M19 9h3m-1.5-1.5v3"/></>,
  review: <><path d="M8 19H5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3h-6l-5 3z"/><path d="m12 6 1.5 3 3.4.5-2.5 2.4.6 3.4-3-1.6-3 1.6.6-3.4-2.5-2.4 3.4-.5z" fill="currentColor" stroke="none"/></>,
  checklist: <><rect width="16" height="18" x="4" y="3" rx="3"/><path d="m8 9 1.5 1.5L12 7.8M15 9h2M8 15h8"/></>,
  pause: <path d="M8 5v14m8-14v14" strokeWidth="3.5"/>,
  "compass": <><circle cx="12" cy="12" r="9.5"/><path fill="currentColor" fillOpacity=".16" d="m16.5 7.5-2.9 6.1-6.1 2.9 2.9-6.1z"/></>,
  "building": <><path d="m2 8 10-5.5L22 8v1H2zM5 12v6m4.7-6v6m4.6-6v6m4.7-6v6M3 21h18"/><circle cx="12" cy="6" r=".8" stroke="none" fill="currentColor"/></>,
  play: (
    <>
      <rect x="2.5" y="4" width="19" height="16" rx="3" />
      <path d="M10 9.5v5l4-2.5z" fill="currentColor" stroke="none" />
    </>
  ),
  star: (
    <>
      <path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z" />
    </>
  ),
  "users": <><circle cx="9" cy="8" r="3.7"/><path d="M2 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1M16 4.6a3.6 3.6 0 0 1 0 6.8m1.8 3a5.2 5.2 0 0 1 4.2 5.4"/></>,
  mic: (
    <>
      <rect x="9" y="2" width="6" height="11" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0" />
      <path d="M12 17v4M8 21h8" />
    </>
  ),
  palette: (
    <>
      <path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2 0-1.5-1-1.5-1-3 0-1 1-2 2-2h1a5 5 0 0 0 5-5c0-3.9-4-6-9-6z" />
      <circle cx="7.5" cy="11" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="9.5" cy="6.5" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="15" cy="7.5" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  "pen": <><path d="M16.2 4a2.8 2.8 0 1 1 4 4L9 19.2 3 21l1.8-6zm-2 2 4 4M14 21h7"/></>,
  "briefcase": <><rect x="2.5" y="6.5" width="19" height="14" rx="3"/><path d="M8 6V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v1M3 11.5a23 23 0 0 0 18 0M12 13.5v2"/></>,
  "trophy": <><path d="M6 3h12v6.5a6 6 0 0 1-12 0ZM6 5H2.5v2A5 5 0 0 0 7 12m11-7h3.5v2a5 5 0 0 1-4.5 5m-5 4v3m-4 2h8"/></>,
  target: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
    </>
  ),
  award: (
    <>
      <circle cx="12" cy="9" r="5" />
      <path d="m9 13-2.5 8L12 18l5.5 3-2.5-8" />
      <path d="m10 9 1.4 1.4L14 7.8" strokeWidth="1.6" />
    </>
  ),
  flask: (
    <>
      <path d="M9 3h6M10 3v6L5 19a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 19l-5-10V3" />
      <path d="M7.5 14q2-1.8 4.5 0t4.5 0" />
      <circle cx="10" cy="17" r=".95" fill="currentColor" stroke="none" />
    </>
  ),
  gift: (
    <>
      <rect x="3" y="9" width="18" height="12" rx="1" />
      <path d="M3 13h18M12 9v12" />
      <path d="M12 9S10.5 3 8 3a2.5 2.5 0 0 0 0 6M12 9s1.5-6 4-6a2.5 2.5 0 0 1 0 6" />
    </>
  ),
  youtube: (
    <>
      <rect x="2.5" y="5" width="19" height="14" rx="4" />
      <path d="M10 9.5l5 2.5-5 2.5z" fill="currentColor" stroke="none" />
    </>
  ),
  instagram: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  linkedin: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M7.5 10.5V16" />
      <circle cx="7.5" cy="7.7" r="0.9" fill="currentColor" stroke="none" />
      <path d="M11.5 16v-3.1a2.45 2.45 0 0 1 4.9 0V16" />
      <path d="M11.5 10.5V16" />
    </>
  ),
  phone: (
    <>
      <path d="M6.5 3.5h3l1.5 4-2 1.5a12 12 0 006 6l1.5-2 4 1.5v3a2 2 0 01-2.2 2A16.5 16.5 0 014.5 5.7 2 2 0 016.5 3.5z" />
    </>
  ),
  "home": <><path d="m3 10 8-6.8a1.5 1.5 0 0 1 2 0l8 6.8v9a2 2 0 0 1-2 2h-5v-7h-4v7H5a2 2 0 0 1-2-2z"/></>,
  arrow: (
    <>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </>
  ),
  "menu": <><path d="M3 6h18M3 12h13M3 18h18"/></>,
  close: (
    <>
      <path d="M6 6l12 12M18 6L6 18" />
    </>
  ),
  flag: (
    <>
      <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
    </>
  ),
  "search": <><circle cx="10.5" cy="10.5" r="7.25"/><path d="m16 16 5 5"/></>,
  "filter": <><path d="M3 7h4m5 0h9M3 17h9m5 0h4"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="14.5" cy="17" r="2.5"/></>,
  "bell": <><path d="M6 9a6 6 0 0 1 12 0v3.4c0 2.3 2 2.9 2 4.6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1c0-1.7 2-2.3 2-4.6ZM10 21a4 4 0 0 0 4 0"/></>,
  user: (
    <>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </>
  ),
  grid: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
    </>
  ),
  logout: (
    <>
      <path d="M14 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" />
      <path d="M9 8l-4 4 4 4M5 12h9" />
    </>
  ),
  "chevron-down": <path d="M6 9.5l6 6 6-6" />,
  "arrow-left": <path d="M19 12H5M11 6l-6 6 6 6" />,
  "arrow-up-right": <path d="M7 17L17 7M8 7h9v9" />,
  "arrow-up-right-thin": <path d="M7 17L17 7M10 7h7v7" />,
  "external": (
    <>
      <path d="M14 4h6v6" />
      <path d="M20 4l-9 9" />
      <path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />
    </>
  ),

  /* ---- opportunities ---- */
  book: (
    <>
      <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" />
      <path d="M4 19a2 2 0 0 1 2-2h13" />
    </>
  ),
  code: (
    <>
      <path d="M9 8l-4 4 4 4M15 8l4 4-4 4" />
    </>
  ),
  presentation: (
    <>
      <path d="M3 4h18M4 4v10h16V4" />
      <path d="M12 14v4M9 21l3-3 3 3" />
      <path d="M8 11l2.5-2.5 2 2L16 7" />
    </>
  ),
  "graduation-cap": (
    <>
      <path d="M2.5 8.5L12 4.5l9.5 4-9.5 4z" />
      <path d="M6.5 10.5V15c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5v-4.5" />
      <path d="M21.5 8.5v5" />
    </>
  ),
  heart: (
    <>
      <path d="M12 20s-7.5-4.4-7.5-9.4A4.1 4.1 0 0 1 12 8.2a4.1 4.1 0 0 1 7.5 2.4c0 5-7.5 9.4-7.5 9.4z" />
    </>
  ),
  "calendar": <><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7.5 3v4m9-4v4M3 10h18M7.5 14H9m3 0h1.5m-6 3.5H9"/></>,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3.2 2" />
    </>
  ),
  "map-pin": (
    <>
      <path d="M12 21s6.5-5.6 6.5-10a6.5 6.5 0 1 0-13 0c0 4.4 6.5 10 6.5 10z" />
      <circle cx="12" cy="11" r="2.3" />
    </>
  ),
  wallet: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="2.5" />
      <path d="M3 10h18" />
      <circle cx="16.5" cy="14.5" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  monitor: (
    <>
      <rect x="2.5" y="4" width="19" height="12.5" rx="2" />
      <path d="M9 20.5h6M12 16.5v4" />
    </>
  ),

  /* ---- social / content ---- */
  link: (
    <>
      <path d="M10.5 13.5a3.5 3.5 0 0 0 5 0l2.5-2.5a3.5 3.5 0 0 0-5-5L11.7 7.7" />
      <path d="M13.5 10.5a3.5 3.5 0 0 0-5 0L6 13a3.5 3.5 0 0 0 5 5l1.3-1.2" />
    </>
  ),
  message: (
    <>
      <path d="M20 12.5a7.5 7.5 0 0 1-7.5 7.5H4l2-2.6A7.5 7.5 0 1 1 20 12.5z" />
      <path d="M9 11h6M9 14h4" />
    </>
  ),

  /* ---- create / edit / manage ---- */
  plus: <path d="M12 5v14M5 12h14" />,
  trash: (
    <>
      <path d="M4 7h16M9.5 7V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v2" />
      <path d="M6.5 7l.9 12a2 2 0 0 0 2 1.9h5.2a2 2 0 0 0 2-1.9l.9-12" />
      <path d="M10.5 11v6M13.5 11v6" />
    </>
  ),
  "bookmark": <><path d="M5 5.2A2.2 2.2 0 0 1 7.2 3h9.6A2.2 2.2 0 0 1 19 5.2v15.3a.5.5 0 0 1-.77.42L12 17l-6.23 3.92A.5.5 0 0 1 5 20.5Z"/></>,
  share: (
    <>
      <circle cx="18" cy="5.5" r="2.5" />
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="18.5" r="2.5" />
      <path d="M8.2 10.8l7.6-4M8.2 13.2l7.6 4" />
    </>
  ),
  download: (
    <>
      <path d="M12 3.5v11M8 11l4 4 4-4" />
      <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </>
  ),
  upload: (
    <>
      <path d="M12 15V4M8 7.5l4-4 4 4" />
      <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </>
  ),
  send: (
    <>
      <path d="M21 3.5L10.5 14" />
      <path d="M21 3.5l-6.8 17-3.7-6.5-6.5-3.7z" />
    </>
  ),
  handshake: (
    <>
      <path d="M2.5 9.5l3.5-3h4l2 1.7 2-1.7h4l3.5 3" />
      <path d="M6 6.5v7.2a1.8 1.8 0 001.8 1.8h.7l1.8-1.8" />
      <path d="M18 6.5v7.2a1.8 1.8 0 01-1.8 1.8h-.7L13.7 13.7" />
      <path d="M9.5 15.5l1.6 1.6a1.2 1.2 0 001.8 0l1.6-1.6" />
    </>
  ),

  /* ---- status ---- */
  check: <path d="M5 12.5l4.5 4.5L19 7" />,
  "check-circle": (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8 12.3l2.7 2.7L16 9.7" />
    </>
  ),
  "alert-circle": (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.8v5" />
      <circle cx="12" cy="16" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  "alert-triangle": (
    <>
      <path d="M12 3.8l8.6 15.2H3.4z" />
      <path d="M12 9.5v4" />
      <circle cx="12" cy="16.3" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11.5v5" />
      <circle cx="12" cy="8" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  loader: (
    <>
      <path d="M12 3.5v3.6M12 16.9v3.6M3.5 12h3.6M16.9 12h3.6" />
      <path d="M6 6l2.5 2.5M15.5 15.5L18 18M18 6l-2.5 2.5M8.5 15.5L6 18" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
      <circle cx="8.5" cy="10" r="1.6" />
      <path d="M3.5 17l4.5-4.5 3.5 3.5 3-3 6 5.5" />
    </>
  ),

  /* ---- registration states ---- */
  lock: (
    <>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
      <path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7" />
      <path d="M12 14.5v2.5" />
    </>
  ),
  unlock: (
    <>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
      <path d="M8 10.5V7.8a4 4 0 0 1 7.7-1.4" />
    </>
  ),
  minus: <path d="M5 12h14" />,
  "chevron-up": <path d="M6 14.5l6-6 6 6" />,
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M3.8 7l8.2 6 8.2-6" />
    </>
  ),
  copy: (
    <>
      <rect x="9" y="9" width="11" height="11" rx="2.5" />
      <path d="M15 9V6.5A2.5 2.5 0 0 0 12.5 4H6.5A2.5 2.5 0 0 0 4 6.5v6A2.5 2.5 0 0 0 6.5 15H9" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11.5a8 8 0 1 0-.7 4.5" />
      <path d="M20 4.5v7h-7" />
    </>
  ),
  newspaper: (
    <>
      <path d="M4 5.5h11a1 1 0 0 1 1 1V19H6.5A2.5 2.5 0 0 1 4 16.5z" />
      <path d="M16 9h2.5A1.5 1.5 0 0 1 20 10.5V17a2 2 0 0 1-2 2h-2" />
      <path d="M7 9h5M7 12.5h5M7 16h3" />
    </>
  ),
  "settings": <><path d="M10.4 2.1 13.6 2.1 13.9 4.3 16.1 5.2 17.9 3.9 20.1 6.1 18.8 7.9 19.7 10.1 21.9 10.4 21.9 13.6 19.7 13.9 18.8 16.1 20.1 17.9 17.9 20.1 16.1 18.8 13.9 19.7 13.6 21.9 10.4 21.9 10.1 19.7 7.9 18.8 6.1 20.1 3.9 17.9 5.2 16.1 4.3 13.9 2.1 13.6 2.1 10.4 4.3 10.1 5.2 7.9 3.9 6.1 6.1 3.9 7.9 5.2 10.1 4.3Z"/><circle cx="12" cy="12" r="3.5"/></>,
  "photos": <><rect x="6.5" y="3" width="15" height="14" rx="3"/><path d="m7 14 4-4 3 3 3-3 4 4M2.5 8v10a3 3 0 0 0 3 3H17"/><circle cx="16" cy="7" r="1" stroke="none" fill="currentColor"/></>,
  "expand": <><path d="M3 9V4a1 1 0 0 1 1-1h5m6 0h5a1 1 0 0 1 1 1v5m0 6v5a1 1 0 0 1-1 1h-5m-6 0H4a1 1 0 0 1-1-1v-5"/></>,
  "chevron-left": <><path d="m14.5 6-6 6 6 6"/></>,
  "chevron-right": <><path d="m9.5 6 6 6-6 6"/></>,
  "pulse": <><path d="M2 12h5l3-9 4 18 3-9h5"/></>,
  "dashboard": <><rect x="3" y="3" width="7" height="10" rx="2"/><rect x="14" y="3" width="7" height="6" rx="2"/><rect x="3" y="17" width="7" height="4" rx="1.6"/><rect x="14" y="13" width="7" height="8" rx="2"/></>,
};

export default function Icon({ name, ...props }: IconProps) {
  return (
    <svg
      width="1em" height="1em"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {paths[name] ?? null}
    </svg>
  );
}
