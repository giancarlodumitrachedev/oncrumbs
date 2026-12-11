import Image from "next/image";
import Link from "next/link";
import { BRAND_ASSETS, SITE_CONFIG } from "@/lib/brand";
import styles from "./Footer.module.css";

const LEGAL_LINKS = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/affiliate-disclosure", label: "Affiliate disclosure" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
] as const;

const SOCIAL_LINKS = [
  {
    href: "https://www.tiktok.com/@oncrumbs",
    label: "TikTok",
    ariaLabel: "OnCrumbs on TikTok (@oncrumbs)",
    icon: "tiktok" as const,
  },
  {
    href: "https://www.instagram.com/oncrumbs",
    label: "Instagram",
    ariaLabel: "OnCrumbs on Instagram (@oncrumbs)",
    icon: "instagram" as const,
  },
];

function SocialIcon({ type }: { type: "tiktok" | "instagram" }) {
  if (type === "tiktok") {
    return (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={styles.socialIcon}
      >
        <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
      </svg>
    );
  }

  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={styles.socialIcon}
    >
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.75" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.top}>
          <div className={styles.brandCol}>
            <Link href="/" className={styles.brand} aria-label={`${SITE_CONFIG.name} home`}>
              <Image
                src={BRAND_ASSETS.roccoMark.src}
                alt=""
                width={32}
                height={32}
                unoptimized
                aria-hidden="true"
                className={styles.mark}
              />
              <span className={styles.wordmark}>{SITE_CONFIG.name}</span>
            </Link>

            <p className={styles.subline}>
              Flights + hotels, priced together. No package traps.
            </p>

            <p className={styles.disclosure}>
              OnCrumbs compares weekend flight and hotel prices and sends you to
              independent partners to book each separately. We do not sell travel
              packages or take payments. Partner links may earn us a commission
              at no extra cost to you.
            </p>
          </div>

          <div className={styles.linkGroups}>
            <nav aria-label="Footer information" className={styles.group}>
              <h2 className={styles.groupHeading}>Info</h2>
              <ul role="list" className={styles.linkList}>
                {LEGAL_LINKS.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className={styles.link}>
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            <div className={styles.group}>
              <h2 className={styles.groupHeading}>Follow @oncrumbs</h2>
              <ul role="list" className={styles.linkList}>
                {SOCIAL_LINKS.map((item) => (
                  <li key={item.href}>
                    <a
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={item.ariaLabel}
                      className={styles.link}
                    >
                      <SocialIcon type={item.icon} />
                      <span>{item.label}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className={styles.bottom}>
          <p className={styles.meta}>
            © <time dateTime="2026">2026</time> {SITE_CONFIG.name}. Live across{" "}
            <span className="tabular-nums">50+</span> European cities.
          </p>
        </div>
      </div>
    </footer>
  );
}
