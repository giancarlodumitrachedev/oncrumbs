"use client";

import type { KeyboardEvent } from "react";
import { useMemo, useRef } from "react";
import {
  formatDistanceKm,
  formatEur,
  formatHotelRating,
} from "@/components/deals/deal-format";
import { calculatePerPersonHotelEur } from "@/components/search/hotel-split";
import type { GuestCount, HotelOffer, HotelTier } from "@/types/deal";
import styles from "./HotelTierSwitcher.module.css";

const TIER_ORDER: Record<HotelTier, number> = {
  budget: 0,
  value: 1,
  upgrade: 2,
};

export const HOTEL_TIER_LABELS: Record<HotelTier, string> = {
  budget: "Budget",
  value: "Value",
  upgrade: "Upgrade",
};

export function sortHotelsByTier(
  hotels: readonly HotelOffer[],
): readonly HotelOffer[] {
  return [...hotels].sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier]);
}

export interface HotelTierSwitcherProps {
  hotels: readonly HotelOffer[];
  selectedHotelId: string;
  guests: GuestCount;
  nights: number;
  /** Heading ID that names the radiogroup */
  labelledById: string;
  onSelectHotel: (hotel: HotelOffer) => void;
  className?: string;
}

export function HotelTierSwitcher({
  hotels,
  selectedHotelId,
  guests,
  nights,
  labelledById,
  onSelectHotel,
  className,
}: HotelTierSwitcherProps) {
  const radioRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const orderedHotels = useMemo(() => sortHotelsByTier(hotels), [hotels]);

  const activeIndex = Math.max(
    0,
    orderedHotels.findIndex((hotel) => hotel.id === selectedHotelId),
  );

  function handleKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    const count = orderedHotels.length;
    if (count <= 1) return;

    let nextIndex: number | null = null;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      nextIndex = (index + 1) % count;
    } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      nextIndex = (index - 1 + count) % count;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = count - 1;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    const nextHotel = orderedHotels[nextIndex];
    if (!nextHotel) return;
    onSelectHotel(nextHotel);
    radioRefs.current[nextIndex]?.focus();
  }

  const groupClasses = [styles.radioGroup, className ?? ""]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledById}
      className={groupClasses}
    >
      {orderedHotels.map((hotel, index) => {
        const isSelected = hotel.id === selectedHotelId;
        const isTabbable = index === activeIndex;
        const tierLabel = HOTEL_TIER_LABELS[hotel.tier];
        const perPersonShareEur = calculatePerPersonHotelEur(
          hotel.priceTotalEur,
          guests,
        );
        const primaryPriceLabel = formatEur(perPersonShareEur);
        const priceCaption =
          guests === 2
            ? `per person · ${formatEur(hotel.priceTotalEur)} room`
            : `${nights} nights room`;
        const visiblePerks = hotel.perks.slice(0, 2);

        return (
          <button
            key={hotel.id}
            ref={(el) => {
              radioRefs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={isSelected}
            tabIndex={isTabbable ? 0 : -1}
            data-hotel-tier={hotel.tier}
            onClick={() => onSelectHotel(hotel)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={styles.optionCard}
          >
            <div className={styles.optionTop}>
              <div className={styles.tierCluster}>
                <span className={styles.radioIndicator} aria-hidden="true">
                  <span className={styles.radioDot} />
                </span>
                <span className={styles.tierLabel}>{tierLabel}</span>
              </div>

              <div className={styles.priceCluster}>
                <data
                  value={perPersonShareEur}
                  className={styles.optionPrice}
                >
                  {primaryPriceLabel}
                </data>
                <span className={styles.priceCaption}>{priceCaption}</span>
              </div>
            </div>

            <span className={styles.hotelName}>{hotel.name}</span>

            <span className={styles.hotelMeta}>
              <span>{hotel.stars}★</span>
              <span className={styles.metaDot} aria-hidden="true">
                ·
              </span>
              <span>{formatHotelRating(hotel.rating)}</span>
              <span className={styles.metaDot} aria-hidden="true">
                ·
              </span>
              <span>{formatDistanceKm(hotel.distanceKm)} to center</span>
            </span>

            {visiblePerks.length > 0 ? (
              <div className={styles.perkRow}>
                {visiblePerks.map((perk) => (
                  <span key={perk} className={styles.perkChip}>
                    {perk}
                  </span>
                ))}
              </div>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
