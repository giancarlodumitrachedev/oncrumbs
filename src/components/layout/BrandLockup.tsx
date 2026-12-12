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
  const iconSize = isNavbar ? 42 : 36;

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
          viewBox="0 0 24 24"
          width="0.62em"
          height="0.62em"
          fill="none"
          aria-hidden="true"
          className={styles.crumbs}
        >
          <path
            d="M8.5 4.8L20.2 3.8C21.6 3.7 22.1 4.6 21.6 5.9L19.6 11.4C19.2 12.6 18.2 12.9 17.2 12.4L8.2 8.2C7.2 7.7 7.1 6.8 7.4 5.9C7.6 5.2 7.9 4.9 8.5 4.8Z"
            fill="#B8F527"
            stroke="none"
          />
          <path
            d="M3.4 12.8C3.3 11.9 4.0 11.6 4.8 11.9L6.1 12.4C6.7 12.6 7.1 13.0 7.4 13.6L10.4 18.8C11.0 19.8 10.5 20.6 9.5 20.9L5.2 21.8C4.2 22.0 3.7 21.4 3.6 20.4L3.4 12.8Z"
            fill="#B8F527"
            stroke="none"
          />
        </svg>
      </span>
    </span>
  );
}
