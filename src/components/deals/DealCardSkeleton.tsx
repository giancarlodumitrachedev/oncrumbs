import { Skeleton } from "@/components/ui";
import styles from "./DealCardSkeleton.module.css";

export function DealCardSkeleton() {
  return (
    <article aria-hidden="true" className={styles.card}>
      <div className={styles.media}>
        <Skeleton width="100%" height="100%" radius="sm" className={styles.mediaBlock} />
      </div>

      <div className={styles.header}>
        <div className={styles.headerInner}>
          <div className={styles.titleRow}>
            <Skeleton width="54%" height={24} radius="sm" />
            <Skeleton width="22%" height={14} radius="sm" />
          </div>
          <Skeleton width="72%" height={18} radius="sm" />
        </div>
      </div>

      <div className={styles.math}>
        <div className={styles.mathInner}>
          <Skeleton width="78%" height={18} radius="sm" />
          <Skeleton width="64%" height={14} radius="sm" />
          <Skeleton width="46%" height={14} radius="sm" />
        </div>
      </div>

      <div className={styles.footer}>
        <div className={styles.footerInner}>
          <div className={styles.priceBlock}>
            <Skeleton width={96} height={28} radius="sm" />
            <Skeleton width={116} height={14} radius="sm" />
          </div>
          <Skeleton width={104} height={44} radius="md" className={styles.ctaSkeleton} />
        </div>
      </div>
    </article>
  );
}
