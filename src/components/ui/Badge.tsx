import type { ComponentPropsWithRef } from "react";
import styles from "./Badge.module.css";

export type BadgeVariant = "roccos-pick" | "trap" | "neutral";

export interface BadgeProps extends ComponentPropsWithRef<"span"> {
  variant?: BadgeVariant;
  showIcon?: boolean;
}

const VARIANT_CLASS: Record<BadgeVariant, string> = {
  "roccos-pick": styles.roccosPick,
  trap: styles.trap,
  neutral: styles.neutral,
};

function BadgeIcon({ variant }: { variant: BadgeVariant }) {
  if (variant === "roccos-pick") {
    return (
      <svg
        width="12"
        height="12"
        viewBox="0 0 16 16"
        fill="currentColor"
        aria-hidden="true"
        className={styles.roccoStar}
      >
        <path d="M8 1.2 10.1 5.5 14.8 6.2 11.4 9.5 12.2 14.2 8 12 3.8 14.2 4.6 9.5 1.2 6.2 5.9 5.5 8 1.2Z" />
      </svg>
    );
  }

  if (variant === "trap") {
    return (
      <svg
        width="12"
        height="12"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={styles.trapIcon}
      >
        <path d="M8 2.2 14.2 13.2H1.8L8 2.2Z" />
        <path d="M8 6.3v3.2" />
        <circle cx="8" cy="11.4" r="0.6" fill="currentColor" stroke="none" />
      </svg>
    );
  }

  return null;
}

export function Badge({
  variant = "neutral",
  showIcon = true,
  className,
  children,
  ...props
}: BadgeProps) {
  const classes = [styles.badge, VARIANT_CLASS[variant], className ?? ""]
    .filter(Boolean)
    .join(" ");

  return (
    <span className={classes} {...props}>
      {showIcon && <BadgeIcon variant={variant} />}
      <span className={styles.text}>{children}</span>
    </span>
  );
}
