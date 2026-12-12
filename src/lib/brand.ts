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
  roccoIcon: {
    src: "/brand/rocco-icon.webp",
    width: 512,
    height: 512,
    alt: "Rocco, the OnCrumbs pigeon",
  },
  favicon512: {
    src: "/brand/favicon-512.png",
    width: 512,
    height: 512,
    type: "image/png",
  },
  ogDefault: {
    src: "/brand/og-default.png",
    width: 1200,
    height: 630,
    alt: "OnCrumbs: Travel anywhere on crumbs. Flights + hotels, priced together.",
  },
} as const;
