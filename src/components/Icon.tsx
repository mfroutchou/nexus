import type { ReactNode } from 'react';

export type IconName =
  | 'home'
  | 'library'
  | 'download'
  | 'cloud'
  | 'platforms'
  | 'heart'
  | 'settings'
  | 'search'
  | 'sync'
  | 'play'
  | 'folder'
  | 'close'
  | 'check'
  | 'alert'
  | 'chevron'
  | 'filter'
  | 'clock'
  | 'drive'
  | 'external'
  | 'gamepad'
  | 'sparkles'
  | 'info'
  | 'plus'
  | 'star';

const paths: Record<IconName, ReactNode> = {
  home: <path d="M3 10.5 12 3l9 7.5V21H3V10.5Z" />,
  library: (
    <>
      <path d="M4 4h5v16H4zM11 4h4v16h-4z" />
      <path d="m17 5 4 1-3 14-4-1 3-14Z" />
    </>
  ),
  download: (
    <>
      <path d="M12 3v12m0 0 4-4m-4 4-4-4" />
      <path d="M4 17v3h16v-3" />
    </>
  ),
  cloud: (
    <>
      <path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18Z" />
      <path d="M12 11v5m0 0 2-2m-2 2-2-2" />
    </>
  ),
  platforms: (
    <>
      <rect x="3" y="4" width="8" height="8" rx="2" />
      <rect x="13" y="4" width="8" height="8" rx="2" />
      <rect x="3" y="14" width="8" height="6" rx="2" />
      <rect x="13" y="14" width="8" height="6" rx="2" />
    </>
  ),
  heart: <path d="M20.8 5.6a5 5 0 0 0-7.1 0L12 7.3l-1.7-1.7a5 5 0 1 0-7.1 7.1L12 21l8.8-8.3a5 5 0 0 0 0-7.1Z" />,
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1-2.2 2.2-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21h-3.1v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1L4.5 17l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3v-3.1h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8L4.5 7.1 6.7 5l.1.1a1.6 1.6 0 0 0 1.8.3 1.6 1.6 0 0 0 1-1.5V3h3.1v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1 2.2 2.2-.1.1a1.6 1.6 0 0 0-.3 1.8 1.6 1.6 0 0 0 1.5 1H21v3.1h-.1a1.6 1.6 0 0 0-1.5 1Z" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </>
  ),
  sync: (
    <>
      <path d="M20 7a8 8 0 0 0-14-2L4 7" />
      <path d="M4 3v4h4" />
      <path d="M4 17a8 8 0 0 0 14 2l2-2" />
      <path d="M20 21v-4h-4" />
    </>
  ),
  play: <path d="M7 4.5 19 12 7 19.5v-15Z" />,
  folder: <path d="M3 6h6l2 2h10v11H3V6Z" />,
  close: <path d="M5 5 19 19M19 5 5 19" />,
  check: <path d="m4 12 5 5L20 6" />,
  alert: (
    <>
      <path d="M12 3 2 20h20L12 3Z" />
      <path d="M12 9v5m0 3h.01" />
    </>
  ),
  chevron: <path d="m9 5 7 7-7 7" />,
  filter: <path d="M3 5h18l-7 8v6l-4 2v-8L3 5Z" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l4 2" />
    </>
  ),
  drive: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M7 15h.01M11 15h6" />
    </>
  ),
  external: (
    <>
      <path d="M13 4h7v7m0-7-9 9" />
      <path d="M19 14v5H5V5h5" />
    </>
  ),
  gamepad: (
    <>
      <path d="M7 8h10a5 5 0 0 1 5 5l-1 5a2 2 0 0 1-3.5 1L15 16H9l-2 3A2 2 0 0 1 3.5 18l-1-5a5 5 0 0 1 5-5Z" />
      <path d="M7 11v4m-2-2h4M16 12h.01M18 14h.01" />
    </>
  ),
  sparkles: (
    <>
      <path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />
      <path d="m19 16 .7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7L19 16Z" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5m0-8h.01" />
    </>
  ),
  plus: <path d="M12 4v16M4 12h16" />,
  star: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z" />,
};

interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
  filled?: boolean;
}

export function Icon({ name, size = 20, className = '', filled = false }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}
