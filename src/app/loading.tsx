import { DealCardSkeleton } from "@/components/deals/DealCardSkeleton";
import { Skeleton } from "@/components/ui";
import styles from "./loading.module.css";

const SKELETON_CARD_SLOTS = [0, 1, 2, 3, 4, 5] as const;

export default function HomeLoading() {
  return (
    <main aria-busy="true" aria-label="Loading weekend deals">
      <section className={styles.hero} aria-hidden="true">
        <Skeleton width="62%" height={40} radius="sm" />
        <Skeleton width="48%" height={22} radius="sm" />
        <div className={styles.searchBar}>
          <Skeleton width="100%" height={78} radius="sm" />
          <Skeleton width="100%" height={78} radius="sm" />
          <Skeleton width="100%" height={78} radius="sm" />
          <Skeleton width="100%" height={78} radius="sm" />
          <Skeleton width="100%" radius="sm" className={styles.searchCta} />
        </div>
      </section>

      <section className={styles.deals} aria-hidden="true">
        <div className={styles.dealsHeader}>
          <div className={styles.headingGroup}>
            <Skeleton width={240} height={28} radius="sm" />
            <Skeleton width={180} height={22} radius="pill" />
          </div>
          <div className={styles.pillRow}>
            <Skeleton width={380} height={52} radius="md" />
          </div>
        </div>

        <div className={styles.pillRow}>
          <Skeleton width={96} height={44} radius="sm" />
          <Skeleton width={120} height={44} radius="pill" />
          <Skeleton width={104} height={44} radius="pill" />
          <Skeleton width={116} height={44} radius="pill" />
          <Skeleton width={156} height={44} radius="pill" />
        </div>

        <div className={styles.grid}>
          {SKELETON_CARD_SLOTS.map((slot) => (
            <DealCardSkeleton key={slot} />
          ))}
        </div>
      </section>
    </main>
  );
}
