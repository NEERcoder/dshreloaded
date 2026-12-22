import * as React from 'react';

import type { IconName } from '../../lib/iconNames';
export type { IconName };

/** Static, trusted markup authored in this pack. Do not build these strings from user input. */
const ICONS: Record<IconName, { outline: string; filled: string }> = {
  "settings": { outline: "<circle cx=\"12\" cy=\"12\" r=\"6.3\"/><circle cx=\"12\" cy=\"12\" r=\"2.4\"/><path d=\"M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M5.5 18.5l2.1-2.1M16.4 7.6l2.1-2.1\"/>", filled: "<path d=\"M12 5.2a6.8 6.8 0 1 0 0 13.6 6.8 6.8 0 0 0 0-13.6zm0 4.2a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2z\" fill-rule=\"evenodd\" clip-rule=\"evenodd\"/><path d=\"M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M5.5 18.5l2.1-2.1M16.4 7.6l2.1-2.1\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>" },
  "resume": { outline: "<rect x=\"4.5\" y=\"3\" width=\"15\" height=\"18\" rx=\"3\"/><circle cx=\"12\" cy=\"8.6\" r=\"2.1\"/><path d=\"M8.5 14h7M8.5 17.2h4.5\"/>", filled: "<path d=\"M7.5 2.5h9A3 3 0 0 1 19.5 5.5v13a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3v-13a3 3 0 0 1 3-3zM12 6a2.6 2.6 0 1 0 0 5.2A2.6 2.6 0 0 0 12 6zM8.3 13.2h7.4v1.7H8.3zM8.3 16.4h4.8v1.7H8.3z\" fill-rule=\"evenodd\" clip-rule=\"evenodd\"/>" },
  "applications": { outline: "<rect x=\"5\" y=\"4.5\" width=\"14\" height=\"17\" rx=\"3\"/><path d=\"M9.5 4.5V4a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 4v.5\"/><path d=\"m9 13.5 2.2 2.2 4.2-4.4\"/>", filled: "<path d=\"M8 4.5h8A3 3 0 0 1 19 7.5v11a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-11a3 3 0 0 1 3-3zM8 13.6l1.3-1.3 1.9 1.9 4.1-4.2 1.3 1.3-5.4 5.5z\" fill-rule=\"evenodd\" clip-rule=\"evenodd\"/><path d=\"M9 4.3A1.8 1.8 0 0 1 10.8 2.5h2.4A1.8 1.8 0 0 1 15 4.3V5.5H9z\"/>" },
  "notifications": { outline: "<path d=\"M6 16.5V11a6 6 0 0 1 12 0v5.5l1.7 2.3H4.3z\"/><path d=\"M10 21.3h4\"/>", filled: "<path d=\"M12 2.7a6.3 6.3 0 0 0-6.3 6.3v5.7L3.8 17.3a1 1 0 0 0 .8 1.6h14.8a1 1 0 0 0 .8-1.6l-1.9-2.6V9A6.3 6.3 0 0 0 12 2.7z\"/><path d=\"M9.6 20h4.8a2.4 2.4 0 0 1-4.8 0z\"/>" },
  "search": { outline: "<circle cx=\"10.5\" cy=\"10.5\" r=\"6.5\"/><path d=\"m15.4 15.4 5.1 5.1\"/>", filled: "<circle cx=\"10.5\" cy=\"10.5\" r=\"6.2\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3\"/><path d=\"m15.6 15.6 4.9 4.9\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>" },
  "internships": { outline: "<rect x=\"3\" y=\"7.5\" width=\"18\" height=\"13\" rx=\"3\"/><path d=\"M8.7 7.5V6.5a2 2 0 0 1 2-2h2.6a2 2 0 0 1 2 2v1\"/><path d=\"M3 13h18\"/>", filled: "<path d=\"M6 7h12a3 3 0 0 1 3 3v7.5a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V10a3 3 0 0 1 3-3zM8.6 12.4h6.8a.9.9 0 0 1 0 1.8H8.6a.9.9 0 0 1 0-1.8z\" fill-rule=\"evenodd\" clip-rule=\"evenodd\"/><path d=\"M8.7 7.2V6.5a2 2 0 0 1 2-2h2.6a2 2 0 0 1 2 2v.7\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>" },
  "certifications": { outline: "<circle cx=\"12\" cy=\"9\" r=\"5.8\"/><path d=\"M8.4 13.8 7 21l5-2.8 5 2.8-1.4-7.2\"/><path d=\"m9.7 9.1 1.7 1.7 3-3.2\"/>", filled: "<path d=\"M12 2.6a6.4 6.4 0 1 0 0 12.8 6.4 6.4 0 0 0 0-12.8zM9 9.6l1.2-1.2 1.4 1.4 2.6-2.7 1.2 1.2-3.8 3.9z\" fill-rule=\"evenodd\" clip-rule=\"evenodd\"/><path d=\"M8.1 14.2 6.7 21.3 12 18.6l5.3 2.7-1.4-7.1z\"/>" },
  "competitions": { outline: "<path d=\"M7.5 3.5h9v5.2a4.5 4.5 0 0 1-9 0z\"/><path d=\"M7.5 5.5H5v1.8a2.7 2.7 0 0 0 2.7 2.7M16.5 5.5H19v1.8a2.7 2.7 0 0 1-2.7 2.7\"/><path d=\"M12 13.2V17M8.5 20.5h7M9.7 17h4.6\"/>", filled: "<path d=\"M7 3h10v5.7a5 5 0 0 1-10 0z\"/><path d=\"M7.2 5.5H4.8v1.8a2.9 2.9 0 0 0 2.9 2.9M16.8 5.5h2.4v1.8a2.9 2.9 0 0 1-2.9 2.9\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M10.8 13.4h2.4v3.4h-2.4z\"/><path d=\"M8.4 17.8h7.2a1 1 0 0 1 1 1V21H7.4v-2.2a1 1 0 0 1 1-1z\"/>" },
  "research": { outline: "<path d=\"M9.5 3h5\"/><path d=\"M10.5 3v5.6L5.5 18a2.2 2.2 0 0 0 1.9 3.2h9.2a2.2 2.2 0 0 0 1.9-3.2l-5-9.4V3\"/><path d=\"M7.9 15h8.2\"/>", filled: "<path d=\"M9.4 2.2h5.2a.9.9 0 0 1 0 1.8h-.6v4.6l4.9 9.2a2.6 2.6 0 0 1-2.3 3.8H7.4a2.6 2.6 0 0 1-2.3-3.8L10 8.6V4h-.6a.9.9 0 0 1 0-1.8zM8.3 14.6h7.4l1 1.9H7.3z\" fill-rule=\"evenodd\" clip-rule=\"evenodd\"/>" },
  "events": { outline: "<rect x=\"3.5\" y=\"5\" width=\"17\" height=\"15.5\" rx=\"3.2\"/><path d=\"M3.5 10h17M8 3v4M16 3v4\"/>", filled: "<path d=\"M6.7 5h10.6a3.2 3.2 0 0 1 3.2 3.2v9.1a3.2 3.2 0 0 1-3.2 3.2H6.7a3.2 3.2 0 0 1-3.2-3.2V8.2A3.2 3.2 0 0 1 6.7 5zM6 9.4h12v1.5H6zM7.8 13h2.2v2.2H7.8zM11 13h2.2v2.2H11zM14.2 13h2.2v2.2h-2.2z\" fill-rule=\"evenodd\" clip-rule=\"evenodd\"/><path d=\"M8 3v4M16 3v4\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>" },
  "circle": { outline: "<circle cx=\"9\" cy=\"8.5\" r=\"3.3\"/><path d=\"M2.8 20a6.2 6.2 0 0 1 12.4 0\"/><circle cx=\"17.3\" cy=\"9.5\" r=\"2.4\"/><path d=\"M17.6 14.6a5 5 0 0 1 3.9 4.9\"/>", filled: "<circle cx=\"9\" cy=\"8.5\" r=\"3.8\"/><path d=\"M2.2 20.6c0-3.6 2.9-6.2 6.8-6.2s6.8 2.6 6.8 6.2z\"/><circle cx=\"17.3\" cy=\"9.5\" r=\"2.8\"/><path d=\"M17.4 14.2c2.7 0 4.6 2 4.6 4.7v1.7h-4.2c.1-2.2-.3-4.4-1.6-5.9.3-.4.8-.5 1.2-.5z\"/>" },
  "pulse": { outline: "<path d=\"M2.5 12h4.6l2.4-6.5 4.2 13 2.5-6.5h5.3\"/>", filled: "<path d=\"M2.5 12h4.6l2.4-6.5 4.2 13 2.5-6.5h5.3\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>" },
  "dashboard": { outline: "<rect x=\"3\" y=\"3\" width=\"8\" height=\"10\" rx=\"2.4\"/><rect x=\"13\" y=\"3\" width=\"8\" height=\"6\" rx=\"2.4\"/><rect x=\"13\" y=\"11\" width=\"8\" height=\"10\" rx=\"2.4\"/><rect x=\"3\" y=\"15\" width=\"8\" height=\"6\" rx=\"2.4\"/>", filled: "<rect x=\"3\" y=\"3\" width=\"8\" height=\"10\" rx=\"2.4\"/><rect x=\"13\" y=\"3\" width=\"8\" height=\"6\" rx=\"2.4\"/><rect x=\"13\" y=\"11\" width=\"8\" height=\"10\" rx=\"2.4\"/><rect x=\"3\" y=\"15\" width=\"8\" height=\"6\" rx=\"2.4\"/>" },
  "profile": { outline: "<circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4.5 20.5a7.5 7.5 0 0 1 15 0\"/>", filled: "<circle cx=\"12\" cy=\"8\" r=\"4.6\"/><path d=\"M3.8 21.2c0-4.6 3.6-7.4 8.2-7.4s8.2 2.8 8.2 7.4z\"/>" },
  "college": { outline: "<path d=\"M2.5 9.5 12 5l9.5 4.5L12 14z\"/><path d=\"M6.5 11.8v4.2c0 1.3 2.5 2.9 5.5 2.9s5.5-1.6 5.5-2.9v-4.2\"/><path d=\"M21.5 9.5v5\"/>", filled: "<path d=\"M12 4.2 1.8 9.3a.5.5 0 0 0 0 .9L12 15.3l10.2-5.1a.5.5 0 0 0 0-.9z\"/><path d=\"M5.8 12.6l6.2 3.1 6.2-3.1v3.6c0 1.6-2.7 3.4-6.2 3.4s-6.2-1.8-6.2-3.4z\"/><path d=\"M21.7 10v4.8\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>" },
  "ranking": { outline: "<rect x=\"3\" y=\"13\" width=\"5.5\" height=\"7.5\" rx=\"1.4\"/><rect x=\"9.25\" y=\"7\" width=\"5.5\" height=\"13.5\" rx=\"1.4\"/><rect x=\"15.5\" y=\"10\" width=\"5.5\" height=\"10.5\" rx=\"1.4\"/>", filled: "<rect x=\"3\" y=\"13\" width=\"5.5\" height=\"7.5\" rx=\"1.4\"/><rect x=\"9.25\" y=\"7\" width=\"5.5\" height=\"13.5\" rx=\"1.4\"/><rect x=\"15.5\" y=\"10\" width=\"5.5\" height=\"10.5\" rx=\"1.4\"/>" },
  "skills": { outline: "<path d=\"M13.2 2.6 5.4 13.3h5.9l-.9 8.1 8.2-11.3h-6z\"/>", filled: "<path d=\"M13.2 2.6 5.4 13.3h5.9l-.9 8.1 8.2-11.3h-6z\"/>" },
  "experience": { outline: "<path d=\"m12 3.5-8.5 4.6L12 12.7l8.5-4.6z\"/><path d=\"m3.5 12.4 8.5 4.6 8.5-4.6\"/><path d=\"m3.5 16.4 8.5 4.6 8.5-4.6\"/>", filled: "<path d=\"M12 2.9 2.9 7.8a.6.6 0 0 0 0 1L12 13.7l9.1-4.9a.6.6 0 0 0 0-1z\"/><path d=\"m3.5 12.4 8.5 4.6 8.5-4.6\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"m3.5 16.4 8.5 4.6 8.5-4.6\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>" },
  "achievements": { outline: "<path d=\"m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.2l-5.6 3 1.1-6.2L3 9.6l6.2-.9z\"/>", filled: "<path d=\"m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.2l-5.6 3 1.1-6.2L3 9.6l6.2-.9z\"/>" }
};

export interface IconProps extends Omit<React.SVGProps<SVGSVGElement>, 'name'> {
  name: IconName;
  /** false = outline (idle). true = filled (active / selected). */
  filled?: boolean;
  /** pixel size; use 16, 20 or 24. */
  size?: number;
  /** Provide only when the icon stands alone without a visible text label. */
  title?: string;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function Icon({ name, filled = false, size = 24, title, ...rest }: IconProps) {
  const markup = (title ? `<title>${esc(title)}</title>` : '') + (filled ? ICONS[name].filled : ICONS[name].outline);
  const base = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    focusable: false as const,
    role: title ? ('img' as const) : undefined,
    'aria-hidden': title ? undefined : (true as const),
  };
  return filled ? (
    <svg {...base} fill="currentColor" stroke="none" {...rest} dangerouslySetInnerHTML={{ __html: markup }} />
  ) : (
    <svg {...base} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...rest} dangerouslySetInnerHTML={{ __html: markup }} />
  );
}

export default Icon;
