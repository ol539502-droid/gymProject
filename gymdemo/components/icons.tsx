import type { SVGProps } from "react";

/**
 * Icon set.
 *
 * Hand-drawn on a 24px grid with a consistent 1.75 stroke so everything sits
 * on the same optical weight. No icon dependency — the whole app ships with
 * zero third-party packages.
 */

const P: Record<string, string[]> = {
  home: ["M3 10.5 12 3l9 7.5", "M5.5 9.5V20a1 1 0 0 0 1 1H10v-6h4v6h3.5a1 1 0 0 0 1-1V9.5"],
  calendar: ["M4 6.5A1.5 1.5 0 0 1 5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5z", "M4 10h16", "M8.5 3v4", "M15.5 3v4"],
  dumbbell: ["M6.5 8.5v7", "M3.5 10v4", "M17.5 8.5v7", "M20.5 10v4", "M6.5 12h11"],
  library: ["M4 5h6v6H4z", "M14 5h6v6h-6z", "M4 13h6v6H4z", "M14 13h6v6h-6z"],
  trending: ["M3 16.5 9 10l4 4 8-8", "M15 6h6v6"],
  nutrition: ["M12 8c0-2.5 2-4.5 5-4.5 0 3-1.8 5-5 5", "M12 21c-3.9 0-6.5-3.2-6.5-7.2C5.5 10.4 8.2 8 12 8s6.5 2.4 6.5 5.8c0 4-2.6 7.2-6.5 7.2z"],
  heart: ["M12 20.2S3.8 15.3 3.8 9.7A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.2 3.1c0 5.6-8.2 10.5-8.2 10.5z"],
  target: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z", "M12 13.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z"],
  trophy: ["M7 4h10v5a5 5 0 0 1-10 0z", "M7 6H4.5v1.5A3.5 3.5 0 0 0 8 11", "M17 6h2.5v1.5A3.5 3.5 0 0 1 16 11", "M12 14v3.5", "M8.5 21h7l-.7-3.5h-5.6z"],
  chat: ["M20.5 12.5c0 4-3.8 7.2-8.5 7.2a10 10 0 0 1-2.8-.4L4 21l1.4-3.7A6.9 6.9 0 0 1 3.5 12.5c0-4 3.8-7.2 8.5-7.2s8.5 3.2 8.5 7.2z"],
  user: ["M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M4.5 20.5a7.5 7.5 0 0 1 15 0"],
  settings: ["M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z", "M19.4 14.6a1.4 1.4 0 0 0 .3 1.5l.1.1a1.7 1.7 0 1 1-2.4 2.4l-.1-.1a1.4 1.4 0 0 0-2.4 1v.2a1.7 1.7 0 1 1-3.4 0v-.1a1.4 1.4 0 0 0-2.4-1l-.1.1a1.7 1.7 0 1 1-2.4-2.4l.1-.1a1.4 1.4 0 0 0-1-2.4h-.2a1.7 1.7 0 1 1 0-3.4h.1a1.4 1.4 0 0 0 1-2.4l-.1-.1a1.7 1.7 0 1 1 2.4-2.4l.1.1a1.4 1.4 0 0 0 2.4-1v-.2a1.7 1.7 0 1 1 3.4 0v.1a1.4 1.4 0 0 0 2.4 1l.1-.1a1.7 1.7 0 1 1 2.4 2.4l-.1.1a1.4 1.4 0 0 0 1 2.4h.2a1.7 1.7 0 1 1 0 3.4h-.1a1.4 1.4 0 0 0-1.3.9z"],
  play: ["M8 5.5v13l11-6.5z"],
  check: ["M4.5 12.5 9.5 17.5 19.5 7"],
  x: ["M6 6l12 12", "M18 6 6 18"],
  right: ["M9 5.5 15.5 12 9 18.5"],
  left: ["M15 5.5 8.5 12 15 18.5"],
  down: ["M5.5 9 12 15.5 18.5 9"],
  up: ["M5.5 15 12 8.5 18.5 15"],
  plus: ["M12 5v14", "M5 12h14"],
  minus: ["M5 12h14"],
  clock: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M12 7.5V12l3 2"],
  flame: ["M12 21c3.6 0 6-2.4 6-5.6 0-3.9-3.4-5.6-4.3-9.4-2 1.2-2.6 3.3-2.2 5.1-1-.5-1.6-1.6-1.7-2.8C8 10 6 12 6 15.4 6 18.6 8.4 21 12 21z"],
  droplet: ["M12 3.5s6 6.2 6 10.1A6 6 0 0 1 6 13.6C6 9.7 12 3.5 12 3.5z"],
  scale: ["M4 20.5h16", "M6 20.5V8.2a2 2 0 0 1 1.6-2l3.4-.7", "M18 20.5V8.2a2 2 0 0 0-1.6-2L13 5.5", "M12 3.5a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z", "M9 12h6"],
  ruler: ["M3.5 14.5 14.5 3.5l6 6L9.5 20.5z", "M8 9l2 2", "M11 6l2 2", "M5 12l2 2"],
  camera: ["M4 8.5h3l1.5-2h7L17 8.5h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z", "M12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"],
  search: ["M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z", "M16.2 16.2 21 21"],
  filter: ["M3.5 6h17", "M6.5 12h11", "M10 18h4"],
  sparkle: ["M12 3.5 13.7 9l5.5 1.7-5.5 1.7L12 18l-1.7-5.6L4.8 10.7 10.3 9z", "M18.5 4v3", "M20 5.5h-3"],
  bell: ["M6.5 10a5.5 5.5 0 1 1 11 0c0 4 1.5 5.5 1.5 5.5H5S6.5 14 6.5 10z", "M10 19a2.2 2.2 0 0 0 4 0"],
  pause: ["M9 5.5v13", "M15 5.5v13"],
  skip: ["M6 5.5v13l9-6.5z", "M18 5.5v13"],
  refresh: ["M20 12a8 8 0 1 1-2.6-5.9", "M20.5 4v4.5H16"],
  trash: ["M4.5 7h15", "M9.5 7V5.2A1.2 1.2 0 0 1 10.7 4h2.6a1.2 1.2 0 0 1 1.2 1.2V7", "M6.5 7l.9 12.1a1.2 1.2 0 0 0 1.2 1.1h6.8a1.2 1.2 0 0 0 1.2-1.1L17.5 7"],
  edit: ["M4 20h4.5L20 8.5a2.1 2.1 0 0 0-3-3L5.5 17z", "M14.5 5.5l4 4"],
  menu: ["M4 7h16", "M4 12h16", "M4 17h16"],
  info: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M12 11v5.5", "M12 7.6v.1"],
  alert: ["M12 4 2.8 20h18.4z", "M12 10v4.5", "M12 17.2v.1"],
  zap: ["M13.5 3 5 13.5h6L10.5 21 19 10.5h-6z"],
  moon: ["M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"],
  sun: ["M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z", "M12 2v2", "M12 20v2", "M4.2 4.2l1.4 1.4", "M18.4 18.4l1.4 1.4", "M2 12h2", "M20 12h2", "M4.2 19.8l1.4-1.4", "M18.4 5.6l1.4-1.4"],
  download: ["M12 4v11", "M7.5 11 12 15.5 16.5 11", "M4.5 19.5h15"],
  upload: ["M12 16V5", "M7.5 9.5 12 5l4.5 4.5", "M4.5 19.5h15"],
  lock: ["M6.5 10.5h11a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z", "M8.5 10.5V7.8a3.5 3.5 0 0 1 7 0v2.7"],
  eye: ["M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z", "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"],
  swap: ["M7 4.5 3.5 8 7 11.5", "M3.5 8h13a4 4 0 0 1 0 8h-1", "M17 19.5 20.5 16 17 12.5"],
  medal: ["M12 14a5 5 0 1 0 0-10 5 5 0 0 0 0 10z", "M9 13.2 7.5 21l4.5-2.5L16.5 21 15 13.2"],
  book: ["M4 5.5A1.5 1.5 0 0 1 5.5 4H19v16H5.5A1.5 1.5 0 0 1 4 18.5z", "M8 4v16"],
  chart: ["M4 20V10", "M10 20V4", "M16 20v-7", "M22 20H2"],
  steps: ["M7 4.5c1.6 0 2.5 1.2 2.5 3S8.8 12 8.8 14 8 16 6.8 16 5 15 5 13.2 6.5 9.5 6.5 7.5 5.4 4.5 7 4.5z", "M16.5 8c1.6 0 2.5 1.2 2.5 3s-.7 4.5-.7 6.5-.8 2-2 2-1.8-1-1.8-2.8 1.5-3.7 1.5-5.7S14.9 8 16.5 8z"],
  bed: ["M3 19v-8", "M3 13h18v6", "M3 11h11a3 3 0 0 1 3 3", "M21 19v-3", "M7.5 11V8h5v3"],
};

export type IconName = keyof typeof P;

export function Icon({
  name,
  size = 20,
  ...rest
}: { name: IconName; size?: number } & Omit<SVGProps<SVGSVGElement>, "name">) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {P[name].map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

/** Wordmark used in the header and the landing page. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span className="relative grid h-8 w-8 place-items-center rounded-[10px] bg-primary-dim text-primary-ink">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 12h3.5l2-5.5 3.5 11 2.5-7 1.8 3.5H21" />
        </svg>
      </span>
      <span className="display text-[19px] tracking-tight">PULSE</span>
    </span>
  );
}
