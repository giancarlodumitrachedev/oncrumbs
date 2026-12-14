import Link from "next/link";
import { Badge, Button, RoccoPose, type RoccoPoseSize } from "@/components/ui";
import type { RoccoPoseName } from "@/lib/rocco-poses";
import styles from "./StatePanel.module.css";

export interface ErrorStateProps {
  /** Short badge label paired with non-color warning triangle icon */
  badgeLabel?: string;
  /** Short, direct Rocco headline */
  title?: string;
  /** Plain recovery guidance (max 65ch) */
  description?: string;
  /** Optional sanitized error digest/reference code (tabular-nums) */
  digest?: string;
  /** 2D Rocco pose rendered inside a fixed 1:1 square frame */
  pose?: RoccoPoseName;
  poseSize?: RoccoPoseSize;
  /** Primary one-click retry callback */
  onRetry?: () => void;
  retryLabel?: string;
  /** Marks the retry CTA busy during an in-flight retry */
  isRetrying?: boolean;
  /** Optional secondary filter-reset callback */
  onResetFilters?: () => void;
  resetLabel?: string;
  /** Optional secondary navigation link (e.g. "/" on route error boundaries) */
  homeHref?: string;
  homeLabel?: string;
  /** Heading element or paragraph (use "p" inside DealsGrid, "h1" on route error boundary) */
  headingAs?: "h1" | "h2" | "h3" | "p";
  className?: string;
}

export function ErrorState({
  badgeLabel = "Price feed hiccup",
  title = "Rocco dropped the price board.",
  description = "Live weekend fares failed to load right now. Try again in a moment.",
  digest,
  pose = "shocked",
  poseSize = "md",
  onRetry,
  retryLabel = "Try again",
  isRetrying = false,
  onResetFilters,
  resetLabel = "Reset filters",
  homeHref,
  homeLabel = "Back to all deals",
  headingAs = "p",
  className,
}: ErrorStateProps) {
  const TitleTag = headingAs;
  const panelClasses = [styles.panel, className ?? ""].filter(Boolean).join(" ");
  const hasActions = Boolean(onRetry || onResetFilters || homeHref);

  return (
    <div
      role="alert"
      data-state="error"
      className={panelClasses}
    >
      <RoccoPose
        pose={pose}
        size={poseSize}
        decorative
        className={styles.roccoFrame}
      />

      <div className={styles.body}>
        <Badge variant="trap" className={styles.badge}>
          {badgeLabel}
        </Badge>
        <TitleTag className={styles.title}>{title}</TitleTag>
        <p className={styles.description}>{description}</p>
        {digest ? <p className={styles.detail}>Ref: {digest}</p> : null}

        {hasActions ? (
          <div className={styles.actions}>
            {onRetry ? (
              <Button
                variant="primary-plum"
                size="sm"
                loading={isRetrying}
                onClick={onRetry}
              >
                {retryLabel}
              </Button>
            ) : null}
            {onResetFilters ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={isRetrying}
                onClick={onResetFilters}
              >
                {resetLabel}
              </Button>
            ) : null}
            {homeHref ? (
              <Link href={homeHref} className={styles.secondaryLink}>
                {homeLabel}
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
