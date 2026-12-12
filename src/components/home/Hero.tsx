import { Suspense } from "react";
import { SearchBar, type SearchBarProps } from "@/components/search/SearchBar";
import { UrlSyncedSearch } from "@/components/search/UrlSyncedSearch";
import styles from "./Hero.module.css";

export interface HeroProps {
  searchBarProps?: SearchBarProps;
}

export function Hero({ searchBarProps }: HeroProps) {
  return (
    <section aria-labelledby="hero-heading" className={styles.hero}>
      <div className={styles.header}>
        <h1 id="hero-heading" className={styles.title}>
          Travel anywhere on crumbs.
        </h1>
        <p className={styles.subline}>
          Flights + hotels, priced together. No package traps.
        </p>
      </div>

      <div className={styles.searchWrap}>
        {searchBarProps ? (
          <SearchBar {...searchBarProps} />
        ) : (
          <Suspense fallback={<SearchBar />}>
            <UrlSyncedSearch />
          </Suspense>
        )}
      </div>

      <p className={styles.coverage}>
        Live across <span className="tabular-nums">50+</span> European cities,
        with more routes coming.
      </p>
    </section>
  );
}
