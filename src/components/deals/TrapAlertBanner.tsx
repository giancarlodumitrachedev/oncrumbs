import { useId } from "react";
import { Badge, RoccoPose } from "@/components/ui";
import type { GuestCount, TrapAlert } from "@/types/deal";
import { getTrapAlertSummary } from "./trap-alert";
import styles from "./TrapAlertBanner.module.css";

export interface TrapAlertBannerProps {
  alert: TrapAlert;
  /** Traveler count used to match the grid's per-person vs solo math */
  guests?: GuestCount;
  className?: string;
}

export function TrapAlertBanner({
  alert,
  guests = 2,
  className,
}: TrapAlertBannerProps) {
  const labelId = useId();
  const summary = getTrapAlertSummary(alert, guests);
  const bannerClasses = [styles.banner, className ?? ""]
    .filter(Boolean)
    .join(" ");

  return (
    <aside
      aria-labelledby={labelId}
      data-trap-alert-id={alert.id}
      className={bannerClasses}
    >
      <RoccoPose
        pose="shocked"
        size="sm"
        decorative
        className={styles.roccoFrame}
      />

      <div className={styles.content}>
        <div className={styles.primaryRow}>
          <Badge variant="trap" id={labelId} className={styles.badge}>
            Rocco&apos;s Trap Alert
          </Badge>
          <p className={styles.headline}>
            <strong className={styles.cityLead}>
              Skipped: {summary.cityName}.
            </strong>{" "}
            {summary.flightPriceLabel} flight, {summary.hotelNightLabel}/night
            hotel ={" "}
            <data value={summary.primaryTotalEur} className={styles.totalValue}>
              {summary.primaryTotalLabel}.
            </data>
          </p>
        </div>

        <div className={styles.metaRow}>
          <p className={styles.subline}>{summary.detailLine}</p>
          <span className={styles.separator} aria-hidden="true">
            ·
          </span>
          <time dateTime={summary.isoDateRange} className={styles.dates}>
            {summary.dateRangeLabel}
          </time>
        </div>
      </div>
    </aside>
  );
}
