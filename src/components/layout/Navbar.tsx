import Image from "next/image";
import Link from "next/link";
import { BRAND_ASSETS, SITE_CONFIG } from "@/lib/brand";
import styles from "./Navbar.module.css";

const NAV_LINKS = [
  { href: "/", label: "Deals" },
  { href: "/how-it-works", label: "How it works" },
] as const;

export function Navbar() {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/" className={styles.brand} aria-label={`${SITE_CONFIG.name} home`}>
          <Image
            src={BRAND_ASSETS.roccoMark.src}
            alt=""
            width={36}
            height={36}
            unoptimized
            preload
            aria-hidden="true"
            className={styles.mark}
          />
          <span className={styles.wordmark}>{SITE_CONFIG.name}</span>
        </Link>

        <nav aria-label="Primary" className={styles.nav}>
          <ul role="list" className={styles.navList}>
            {NAV_LINKS.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className={styles.navLink}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
