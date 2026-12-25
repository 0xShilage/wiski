/** Small re-drawn UI icons (design §5: the Figma vectors couldn't be fetched). Decorative. */
type P = { className?: string };
const base = {
  xmlns: 'http://www.w3.org/2000/svg',
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  focusable: 'false' as const,
};

export const IconPlay = ({ className }: P) => (
  <svg {...base} className={className} fill="currentColor" stroke="none">
    <path d="M7 4.5v15l12-7.5z" />
  </svg>
);
export const IconChevronLeft = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M15 5l-7 7 7 7" />
  </svg>
);
export const IconChevronRight = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M9 5l7 7-7 7" />
  </svg>
);
export const IconChevronDown = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M6 9.5l6 6 6-6" />
  </svg>
);
export const IconClose = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
export const IconCheck = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);
/** The finish line (2026-12-12): replaces the 🏁 emoji on the marathon trail. */
export const IconFlag = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M6 21V4" />
    <path d="M6 4.5h11l-2.5 4 2.5 4H6" />
  </svg>
);
/** A padlock (2026-12-12): the payment line under "Gerar Pix". */
export const IconLock = ({ className }: P) => (
  <svg {...base} className={className}>
    <rect x="5" y="10.5" width="14" height="10" rx="2" />
    <path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3" />
  </svg>
);
export const IconFilm = ({ className }: P) => (
  <svg {...base} className={className}>
    <rect x="3.5" y="4" width="17" height="16" rx="2" />
    <path d="M7.5 4v16M16.5 4v16M3.5 9h4M3.5 15h4M16.5 9h4M16.5 15h4" />
  </svg>
);
export const IconTv = ({ className }: P) => (
  <svg {...base} className={className}>
    <rect x="3" y="7" width="18" height="12" rx="2" />
    <path d="M8.5 3l3.5 4 3.5-4" />
  </svg>
);
export const IconLayers = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 4l9 5-9 5-9-5z" />
    <path d="M3 14l9 5 9-5" />
  </svg>
);
/** Animes (2026-11-09): a sparkle. */
export const IconSparkles = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
    <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
  </svg>
);
/** Jogos (2026-11-09): a gamepad. */
export const IconGamepad = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M7 8h10a4 4 0 0 1 4 4v2.5a2.5 2.5 0 0 1-4.6 1.4L15 14H9l-1.4 1.9A2.5 2.5 0 0 1 3 14.5V12a4 4 0 0 1 4-4z" />
    <path d="M7.5 11v2M6.5 12h2M15.5 11.5h.01M17.5 12.5h.01" />
  </svg>
);
/** Fila (2026-11-09): a numbered list. */
export const IconQueue = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M9 6h11M9 12h11M9 18h11" />
    <path d="M4 5.5l1-.5v3M4 11.5h2l-2 2h2M4 17h1.5a.75.75 0 0 1 0 1.5H4.5h1a.75.75 0 0 1 0 1.5H4" />
  </svg>
);
export const IconCalendar = ({ className }: P) => (
  <svg {...base} className={className}>
    <rect x="3.5" y="5" width="17" height="15" rx="2" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </svg>
);
export const IconStar = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 3.5l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.8l6-.7z" />
  </svg>
);
export const IconSun = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" />
  </svg>
);
export const IconMoon = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z" />
  </svg>
);
export const IconUser = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="12" cy="8.5" r="4" />
    <path d="M4.5 20c1.4-3.6 4.2-5.5 7.5-5.5s6.1 1.9 7.5 5.5" />
  </svg>
);
export const IconPlus = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
/** Phase 6: Links (two chain links), Sugestões (a light bulb), Mais (three dots). */
export const IconLink = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2" />
    <path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2" />
  </svg>
);
export const IconBulb = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M9 18h6M10 21h4" />
    <path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2v.5h5v-.5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z" />
  </svg>
);
export const IconWheel = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="12" cy="13" r="8" />
    <path d="M12 5v16M4 13h16M6.3 7.3l11.4 11.4M17.7 7.3L6.3 18.7" />
    <path d="M10 2.5h4L12 5z" fill="currentColor" />
  </svg>
);
/** Emblemas (2026-11-12): a medal on a ribbon */
export const IconMedal = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M8 3h3l1 5M16 3h-3l-1 5" />
    <circle cx="12" cy="15" r="6" />
    <path d="M12 12l.9 1.9 2.1.3-1.5 1.4.4 2.1-1.9-1-1.9 1 .4-2.1-1.5-1.4 2.1-.3z" />
  </svg>
);
export const IconHeart = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
  </svg>
);
export const IconSparkle = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 3c.6 4.6 2.4 6.4 7 7-4.6.6-6.4 2.4-7 7-.6-4.6-2.4-6.4-7-7 4.6-.6 6.4-2.4 7-7z" />
  </svg>
);
/** Aniversários (2026-12-18): a layered cake with one candle */
export const IconCake = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 3.5c.9.8 1.3 1.6 1.3 2.3a1.3 1.3 0 0 1-2.6 0c0-.7.4-1.5 1.3-2.3zM12 8.5v2.5" />
    <path d="M5 11h14v4H5zM4 15h16v5H4z" />
    <path d="M5 13c1.2 1 2.3 1 3.5 0s2.3-1 3.5 0 2.3 1 3.5 0 2.3-1 3.5 0" />
  </svg>
);
export const IconTrophy = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M8 4h8v5a4 4 0 0 1-8 0V4zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4" />
  </svg>
);
/** Bingo (2026-11-16): a 3×3 card with a stamped diagonal */
export const IconBingo = ({ className }: P) => (
  <svg {...base} className={className}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
    <path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17" />
    <circle cx="6.35" cy="6.35" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="17.65" cy="17.65" r="1.4" fill="currentColor" stroke="none" />
  </svg>
);
export const IconMore = ({ className }: P) => (
  <svg {...base} className={className} fill="currentColor" stroke="none">
    <circle cx="5.5" cy="12" r="1.9" />
    <circle cx="12" cy="12" r="1.9" />
    <circle cx="18.5" cy="12" r="1.9" />
  </svg>
);
/** Assistidos (2026-11-01): an eye. */
export const IconEye = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
export const IconSearch = ({ className }: P) => (
  <svg {...base} className={className} strokeWidth={2.2}>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="M15.5 15.5L20.5 20.5" />
  </svg>
);
/** The home page's formats (2026-12-21): the carousel (one poster in front) and the grid. */
export const IconCarousel = ({ className }: P) => (
  <svg {...base} className={className}>
    <rect x="8" y="4" width="8" height="16" rx="2" />
    <path d="M4.5 7H4a1.5 1.5 0 0 0-1.5 1.5v7A1.5 1.5 0 0 0 4 17h.5M19.5 7h.5a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 20 17h-.5" />
  </svg>
);
export const IconGrid = ({ className }: P) => (
  <svg {...base} className={className}>
    <rect x="4" y="4" width="6.5" height="6.5" rx="1.6" />
    <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" />
    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6" />
  </svg>
);
/* the panel's side menu (2026-12-24) */
export const IconHome = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M4 11l8-7 8 7M6 10v9h12v-9" />
  </svg>
);
export const IconBroadcast = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="12" cy="12" r="2.2" />
    <path d="M8 8a5.7 5.7 0 0 0 0 8M16 8a5.7 5.7 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14" />
  </svg>
);
export const IconCard = ({ className }: P) => (
  <svg {...base} className={className}>
    <rect x="3" y="5.5" width="18" height="13" rx="2" />
    <path d="M3 10h18M7 14.5h3" />
  </svg>
);
export const IconPeople = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="9" cy="8.5" r="3.5" />
    <path d="M2.5 19.5a6.5 6.5 0 0 1 13 0M16 5.300a3.5 3.5 0 0 1 0 6.400M18 14.200a6.5 6.5 0 0 1 3.5 5.300" />
  </svg>
);
export const IconWindow = ({ className }: P) => (
  <svg {...base} className={className}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M3 9h18" />
  </svg>
);
export const IconMenu = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </svg>
);
export const IconWallet = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17v3M4 7.5V17a2 2 0 0 0 2 2h14V8H4.5M16 13.5h.01" />
  </svg>
);
export const IconRepeat = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M4 11V9a3 3 0 0 1 3-3h12M16 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H5M8 21l-3-3 3-3" />
  </svg>
);
export const IconPen = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19 4 20zM13.5 7l3.5 3.5" />
  </svg>
);
export const IconTrend = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M3.5 17l6-6 4 4 7-8M15.5 7h5v5" />
  </svg>
);
export const IconNews = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7.5 9h6M7.5 12.5h6M7.5 16h3.5" />
  </svg>
);
export const IconShare = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M8.6 10.7l6.8-3.4M8.6 13.3l6.8 3.4" />
    <circle cx="6" cy="12" r="2.8" />
    <circle cx="18" cy="6" r="2.8" />
    <circle cx="18" cy="18" r="2.8" />
  </svg>
);
export const IconMinus = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M5 12h14" />
  </svg>
);
export const IconArrowUp = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </svg>
);
export const IconArrowDown = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 5v14M6 13l6 6 6-6" />
  </svg>
);
