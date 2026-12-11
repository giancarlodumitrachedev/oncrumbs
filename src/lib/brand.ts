export const SITE_CONFIG = {
  name: "OnCrumbs",
  slogan: "Travel anywhere on crumbs.",
  title: "OnCrumbs — Travel anywhere on crumbs.",
  description:
    "Flights + hotels, priced together. No package traps. Compare real weekend totals across 50+ European cities, then book flight and hotel directly with partners.",
  url: "https://oncrumbs.com",
  locale: "en_GB",
  themeColor: "#ffffff",
} as const;

export const BRAND_ASSETS = {
  roccoMark: {
    src: "/brand/rocco-mark.svg",
    width: 64,
    height: 64,
    alt: "Rocco, the OnCrumbs pigeon",
  },
  logoHorizontal: {
    src: "/brand/logo-horizontal.svg",
    width: 212,
    height: 40,
    alt: "OnCrumbs",
  },
  logoDark: {
    src: "/brand/logo-dark.svg",
    width: 212,
    height: 40,
    alt: "OnCrumbs",
  },
  iconSvg: {
    src: "/brand/icon.svg",
    type: "image/svg+xml",
  },
  faviconIco: {
    src: "/favicon.ico",
  },
  appleTouchIcon: {
    src: "/apple-touch-icon.png",
    width: 180,
    height: 180,
    type: "image/png",
  },
  ogDefault: {
    src: "/brand/og-default.png",
    width: 1200,
    height: 630,
    alt: "OnCrumbs: Travel anywhere on crumbs. Flights + hotels, priced together.",
  },
} as const;
