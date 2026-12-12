"use client";

import Image from "next/image";
import Link from "next/link";
import { useId, useState } from "react";
import { Badge, Button } from "@/components/ui";
import type { GuestCount, WeekendDeal } from "@/types/deal";
import { getDealCardBreakdown } from "./deal-format";
import styles from "./DealCard.module.css";

const DEAL_CARD_IMAGE_SIZES =
  "(max-width: 639px) calc(100vw - 32px), (max-width: 1023px) calc(50vw - 36px), 384px";

export interface DealCardProps {
  deal: WeekendDeal;
  /** Optional traveler count override; recalculates per-person hotel split dynamically */
  guests?: GuestCount;
  /** Triggered when the card or "View Deal" CTA is activated */
  onSelect?: (deal: WeekendDeal) => void;
  /** Optional navigation href when rendering as a route link instead of a button */
  href?: string;
  /** Set true for above-the-fold LCP cards */
  preload?: boolean;
  /** Heading element level inside the card */
  headingAs?: "h2" | "h3";
  /** Marks the CTA as busy while opening or verifying */
  loading?: boolean;
  /** Disables card interaction */
  disabled?: boolean;
  className?: string;
}

export function DealCard({
  deal,
  guests,
  onSelect,
  href,
  preload = false,
  headingAs = "h3",
  loading = false,
  disabled = false,
  className,
}: DealCardProps) {
  const headingId = useId();
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);

  const breakdown = getDealCardBreakdown(deal, guests);
  const { deal: effectiveDeal } = breakdown;
  const HeadingTag = headingAs;
  const imageFailed = failedImageUrl === effectiveDeal.destCity.imageUrl;

  const ctaAriaLabel = `View Deal: ${effectiveDeal.destCity.name}, ${breakdown.totalPriceLabel}`;
  const cardClasses = [styles.card, className ?? ""].filter(Boolean).join(" ");

  return (
    <article
      aria-labelledby={headingId}
      data-deal-id={effectiveDeal.id}
      className={cardClasses}
    >
      {/* Layer 1: 16:10 photo + optional Rocco's Pick / Hotel Trap badge */}
      <div className={styles.media}>
        {imageFailed ? (
          <div className={styles.photoFallback} aria-hidden="true">
            <span className={styles.fallbackIata}>
              {effectiveDeal.destCity.iata}
            </span>
            <span className={styles.fallbackCity}>
              {effectiveDeal.destCity.name}
            </span>
          </div>
        ) : (
          <Image
            src={effectiveDeal.destCity.imageUrl}
            alt={`${effectiveDeal.destCity.name}, ${effectiveDeal.destCity.country}`}
            width={800}
            height={500}
            sizes={DEAL_CARD_IMAGE_SIZES}
            preload={preload}
            onError={() => setFailedImageUrl(effectiveDeal.destCity.imageUrl)}
            className={styles.photo}
          />
        )}

        {effectiveDeal.isRoccosPick ? (
          <div className={styles.badgeSlot}>
            <Badge variant="roccos-pick">Rocco&apos;s Pick</Badge>
          </div>
        ) : effectiveDeal.isTrap ? (
          <div className={styles.badgeSlot}>
            <Badge variant="trap">Hotel Trap</Badge>
          </div>
        ) : null}
      </div>

      {/* Layer 2: City + Weekend dates */}
      <div className={styles.header}>
        <div className={styles.headerInner}>
          <div className={styles.titleRow}>
            <HeadingTag id={headingId} className={styles.city}>
              {effectiveDeal.destCity.name}
            </HeadingTag>
            <span className={styles.country}>
              {effectiveDeal.destCity.country}
            </span>
          </div>

          <time
            dateTime={`${effectiveDeal.departDate}/${effectiveDeal.returnDate}`}
            className={styles.dates}
          >
            <span>{breakdown.dates.windowLabel}</span>
            <span className={styles.dot} aria-hidden="true">
              ·
            </span>
            <span>{breakdown.dates.rangeLabel}</span>
            <span className={styles.dot} aria-hidden="true">
              ·
            </span>
            <span>{breakdown.stopsLabel}</span>
          </time>
        </div>
      </div>

      {/* Layer 3: Transparent split math + selected hotel summary */}
      <div className={styles.math}>
        <div className={styles.mathInner}>
          <p
            className={styles.splitMath}
            aria-label={breakdown.splitMathAriaLabel}
          >
            <span>Flight {breakdown.flightPriceLabel}</span>
            <span className={styles.mathPlus} aria-hidden="true">
              {" + "}
            </span>
            <span>
              {breakdown.hotelStarsLabel} Hotel {breakdown.hotelPriceLabel}
            </span>
          </p>

          <div className={styles.hotelRow}>
            <span className={styles.hotelName}>
              {effectiveDeal.selectedHotel.name}
            </span>
            <span className={styles.hotelStats}>
              <span>{breakdown.ratingLabel}</span>
              <span className={styles.dot} aria-hidden="true">
                ·
              </span>
              <span>{breakdown.distanceLabel} to center</span>
            </span>
          </div>
        </div>
      </div>

      {/* Layer 4: Bold tabular-nums total + Deep Plum View Deal CTA */}
      <div className={styles.footer}>
        <div className={styles.footerInner}>
          <div className={styles.priceBlock}>
            <data
              value={breakdown.totalPerPersonEur}
              className={styles.totalPrice}
            >
              <span className={styles.totalAmount}>
                {breakdown.totalAmountLabel}
              </span>
              <span className={styles.totalUnit}>total</span>
            </data>
            <span className={styles.totalSubline}>{breakdown.totalSubline}</span>
          </div>

          {href && !disabled && !loading ? (
            <Link
              href={href}
              aria-label={ctaAriaLabel}
              onClick={onSelect ? () => onSelect(effectiveDeal) : undefined}
              className={[styles.ctaLink, styles.cta].join(" ")}
            >
              View Deal
            </Link>
          ) : (
            <Button
              variant="primary-plum"
              size="sm"
              loading={loading}
              disabled={disabled}
              aria-label={ctaAriaLabel}
              onClick={onSelect ? () => onSelect(effectiveDeal) : undefined}
              className={styles.cta}
            >
              View Deal
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
