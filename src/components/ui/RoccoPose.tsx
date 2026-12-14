import Image from "next/image";
import { getRoccoPoseAsset, type RoccoPoseName } from "@/lib/rocco-poses";
import styles from "./RoccoPose.module.css";

export type RoccoPoseSize = "sm" | "md" | "lg";

const SIZE_PX: Record<RoccoPoseSize, number> = {
  sm: 48,
  md: 64,
  lg: 80,
};

const SIZE_CLASS: Record<RoccoPoseSize, string> = {
  sm: styles.sm,
  md: styles.md,
  lg: styles.lg,
};

export interface RoccoPoseProps {
  pose: RoccoPoseName;
  size?: RoccoPoseSize;
  /** Set true when surrounding copy already conveys the visual meaning */
  decorative?: boolean;
  /** Optional accessible text override when decorative is false */
  alt?: string;
  preload?: boolean;
  className?: string;
}

export function RoccoPose({
  pose,
  size = "sm",
  decorative = false,
  alt,
  preload = false,
  className,
}: RoccoPoseProps) {
  const asset = getRoccoPoseAsset(pose);
  const pxSize = SIZE_PX[size];
  const isDecorative = decorative || alt === "";
  const resolvedAlt = isDecorative ? "" : (alt ?? asset.defaultAlt);
  const frameClasses = [styles.frame, SIZE_CLASS[size], className ?? ""]
    .filter(Boolean)
    .join(" ");

  return (
    <span
      className={frameClasses}
      data-rocco-pose={pose}
      aria-hidden={isDecorative || undefined}
    >
      <Image
        src={asset.src}
        alt={resolvedAlt}
        width={pxSize}
        height={pxSize}
        unoptimized
        preload={preload}
        className={styles.image}
      />
    </span>
  );
}
