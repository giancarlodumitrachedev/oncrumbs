import Image from "next/image";
import { BRAND_ASSETS, SITE_CONFIG } from "@/lib/brand";
import styles from "./BrandLockup.module.css";

export interface BrandLockupProps {
  variant?: "navbar" | "footer";
  tone?: "light" | "dark";
  preload?: boolean;
}

export function BrandLockup({
  variant = "navbar",
  tone = "light",
  preload = false,
}: BrandLockupProps) {
  const isNavbar = variant === "navbar";
  const iconSize = isNavbar ? 36 : 32;

  return (
    <span
      className={[
        styles.lockup,
        isNavbar ? styles.navbar : styles.footer,
        tone === "dark" ? styles.dark : styles.light,
      ].join(" ")}
    >
      <Image
        src={BRAND_ASSETS.roccoIcon.src}
        alt=""
        width={iconSize}
        height={iconSize}
        unoptimized
        preload={preload}
        aria-hidden="true"
        className={styles.mark}
      />
      <span className={styles.wordmarkGroup}>
        <span className={styles.wordmark}>{SITE_CONFIG.name}</span>
        <svg
          width="11"
          height="11"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
          className={styles.crumbs}
        >
          <rect
            x="1.2"
            y="5.8"
            width="4.3"
            height="4.3"
            rx="1.1"
            transform="rotate(-14 3.35 7.95)"
            className={styles.crumbPrimary}
          />
          <circle cx="9.1" cy="3.9" r="1.8" className={styles.crumbSecondary} />
        </svg>
      </span>
    </span>
  );
}
