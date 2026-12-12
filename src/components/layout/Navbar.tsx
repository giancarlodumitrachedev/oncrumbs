import Link from "next/link";
import { SITE_CONFIG } from "@/lib/brand";
import { BrandLockup } from "./BrandLockup";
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
          <BrandLockup variant="navbar" preload />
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
