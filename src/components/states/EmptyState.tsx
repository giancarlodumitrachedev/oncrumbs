import Link from "next/link";
import { Button, RoccoPose, type RoccoPoseSize } from "@/components/ui";
import type { RoccoPoseName } from "@/lib/rocco-poses";
import styles from "./StatePanel.module.css";

export interface EmptyStateProps {
  /** Short, direct Rocco headline */
  title?: string;
  /** Plain recovery guidance (max 65ch) */
  description?: string;
  /** 2D Rocco pose rendered inside a fixed 1:1 square frame */
  pose?: RoccoPoseName;
  poseSize?: RoccoPoseSize;
  /** Primary one-click recovery callback (e.g. Reset filters) */
  onAction?: () => void;
  actionLabel?: string;
  /** Optional secondary navigation link */
  secondaryHref?: string;
  secondaryLabel?: string;
  /** Heading element or paragraph (use "p" inside DealsGrid to preserve h1->h2->h3 card outline) */
  headingAs?: "h1" | "h2" | "h3" | "p";
  className?: string;
}

export function EmptyState({
  title = "Even Rocco can't stretch crumbs this far.",
  description = "Reset filters to see all available weekend deals.",
  pose = "hustling",
  poseSize = "md",
  onAction,
  actionLabel = "Reset filters",
  secondaryHref,
  secondaryLabel,
  headingAs = "p",
  className,
}: EmptyStateProps) {
  const TitleTag = headingAs;
  const panelClasses = [styles.panel, className ?? ""].filter(Boolean).join(" ");
  const hasActions = Boolean(onAction || (secondaryHref && secondaryLabel));

  return (
    <div
      role="status"
      data-state="empty"
      className={panelClasses}
    >
      <RoccoPose
        pose={pose}
        size={poseSize}
        decorative
        className={styles.roccoFrame}
      />

      <div className={styles.body}>
        <TitleTag className={styles.title}>{title}</TitleTag>
        <p className={styles.description}>{description}</p>

        {hasActions ? (
          <div className={styles.actions}>
            {onAction ? (
              <Button variant="primary-plum" size="sm" onClick={onAction}>
                {actionLabel}
              </Button>
            ) : null}
            {secondaryHref && secondaryLabel ? (
              <Link href={secondaryHref} className={styles.secondaryLink}>
                {secondaryLabel}
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
