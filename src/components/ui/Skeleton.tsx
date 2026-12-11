import type { ComponentPropsWithRef, CSSProperties } from "react";
import styles from "./Skeleton.module.css";

export type SkeletonRadius = "sm" | "md" | "pill";

export interface SkeletonProps extends ComponentPropsWithRef<"span"> {
  width?: string | number;
  height?: string | number;
  radius?: SkeletonRadius;
}

const RADIUS_CLASS: Record<SkeletonRadius, string> = {
  sm: styles.radiusSm,
  md: styles.radiusMd,
  pill: styles.radiusPill,
};

function toCssSize(value: string | number | undefined): string | undefined {
  if (typeof value === "number") {
    return `${value}px`;
  }
  return value;
}

export function Skeleton({
  width,
  height,
  radius = "sm",
  className,
  style,
  ...props
}: SkeletonProps) {
  const inlineStyle: CSSProperties = {
    ...style,
    ...(width !== undefined ? { width: toCssSize(width) } : {}),
    ...(height !== undefined ? { height: toCssSize(height) } : {}),
  };

  const classes = [styles.skeleton, RADIUS_CLASS[radius], className ?? ""]
    .filter(Boolean)
    .join(" ");

  return (
    <span
      aria-hidden="true"
      className={classes}
      style={inlineStyle}
      {...props}
    />
  );
}
