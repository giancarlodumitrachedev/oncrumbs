"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  formatFreshnessLabel,
  MOCK_FRESHNESS_REFERENCE_ISO,
} from "@/components/deals/deal-sort";
import { findAirportHubByIata } from "@/components/search/origin-search";
import { EmptyState } from "@/components/states";
import { Badge, Sheet } from "@/components/ui";
import type { GuestCount, HotelOffer, WeekendDeal } from "@/types/deal";
import {
  BookingChecklistFooter,
  type BookingChecklistFooterProps,
} from "./BookingChecklistFooter";
import { getDealDrawerBreakdown } from "./drawer-format";
import {
  recordSelectedHotelSession,
  useSelectedHotelIdForDeal,
} from "./hotel-selection-session";
import { HOTEL_TIER_LABELS, HotelTierSwitcher } from "./HotelTierSwitcher";
import {
  ShareDealButton,
  type ShareDealButtonProps,
} from "./ShareDealButton";
import styles from "./DealDrawer.module.css";

const DRAWER_HERO_SIZES = "(max-width: 767px) calc(100vw - 32px), 432px";

export interface DealDrawerProps {
  /** Active weekend deal to display, or null when closed or not found */
  deal: WeekendDeal | null;
  /** Controls drawer visibility */
  open: boolean;
  /** Called when closing via Close button, Escape, backdrop click, or Back to deals */
  onClose: () => void;
  /** Optional traveler count override; recalculates per-person hotel split dynamically */
  guests?: GuestCount;
  /** Reference timestamp for deterministic cache-freshness display (SSR/CSR safe) */
  referenceNow?: Date | string;
  /** Optional controlled hotel override; defaults to deal.selectedHotel and updates live via HotelTierSwitcher */
  selectedHotel?: HotelOffer;
  /** Called whenever the user picks a Budget, Value, or Upgrade hotel tier */
  onSelectHotel?: (hotel: HotelOffer) => void;
  /** Optional fallback focus resolver on close (defaults to the matching DealCard trigger) */
  getReturnFocusElement?: () => HTMLElement | null;
  /** Optional header controls overriding the default Phase 20 Share Deal button */
  headerActions?: ReactNode;
  /** Optional callback fired after Share Deal succeeds, copies, cancels, or fails */
  onShareDeal?: ShareDealButtonProps["onShare"];
  /** Optional custom slot overriding the default HotelTierSwitcher section */
  hotelSlot?: ReactNode;
  /** Optional pinned footer override (defaults to Phase 19 BookingChecklistFooter) */
  footer?: ReactNode;
  /** Optional callback fired when the user clicks Step 1 (flight) or Step 2 (hotel) */
  onBookingStepOpened?: BookingChecklistFooterProps["onStepOpened"];
  /** Optional full custom body override */
  children?: ReactNode;
  className?: string;
}

/**
 * Locates the interactive trigger inside a rendered DealCard matching `dealId`
 * so closing a deep-linked or pointer-opened drawer restores keyboard focus cleanly.
 */
export function findDealCardTrigger(dealId: string): HTMLElement | null {
  if (typeof document === "undefined" || !dealId) {
    return null;
  }

  const cards = document.querySelectorAll<HTMLElement>("[data-deal-id]");
  for (const card of cards) {
    if (card.dataset.dealId === dealId) {
      return card.querySelector<HTMLElement>("button:not(:disabled), a[href]");
    }
  }
  return null;
}

export function DealDrawer({
  deal,
  open,
  onClose,
  guests,
  referenceNow = MOCK_FRESHNESS_REFERENCE_ISO,
  selectedHotel,
  onSelectHotel,
  getReturnFocusElement,
  headerActions,
  onShareDeal,
  hotelSlot,
  footer,
  onBookingStepOpened,
  children,
  className,
}: DealDrawerProps) {
  const costHeadingId = useId();
  const flightHeadingId = useId();
  const hotelHeadingId = useId();
  const hotelSectionRef = useRef<HTMLElement>(null);
  const lastDealIdRef = useRef<string | null>(deal?.id ?? null);
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const [announcementState, setAnnouncementState] = useState<{
    dealId: string | null;
    message: string;
  }>({ dealId: null, message: "" });
  const persistedHotelId = useSelectedHotelIdForDeal(deal?.id);

  useEffect(() => {
    if (deal?.id) {
      lastDealIdRef.current = deal.id;
    }
  }, [deal?.id]);

  const activeHotel = (() => {
    if (!deal) return undefined;
    if (selectedHotel) return selectedHotel;
    if (persistedHotelId) {
      return (
        deal.hotels.find((candidate) => candidate.id === persistedHotelId) ??
        deal.selectedHotel
      );
    }
    return deal.selectedHotel;
  })();

  const handleSelectHotel = useCallback(
    (hotel: HotelOffer) => {
      if (deal) {
        recordSelectedHotelSession(deal.id, hotel.id);
        const nextBreakdown = getDealDrawerBreakdown(deal, guests, hotel);
        const nextMessage =
          nextBreakdown.guests === 2
            ? `${nextBreakdown.hotel.name} selected, ${nextBreakdown.totalPerPersonLabel} per person, ${nextBreakdown.totalGroupLabel} for 2.`
            : `${nextBreakdown.hotel.name} selected, ${nextBreakdown.totalPerPersonLabel} total.`;
        setAnnouncementState({ dealId: deal.id, message: nextMessage });
      }
      onSelectHotel?.(hotel);
    },
    [deal, guests, onSelectHotel],
  );

  const handleJumpToHotels = useCallback(() => {
    const section = hotelSectionRef.current;
    if (!section) return;
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    section.scrollIntoView?.({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "start",
    });
    const checkedRadio = section.querySelector<HTMLElement>(
      '[role="radio"][aria-checked="true"], [role="radio"]',
    );
    checkedRadio?.focus({ preventScroll: true });
  }, []);

  const resolveReturnFocus = useCallback(() => {
    if (getReturnFocusElement) {
      const customTarget = getReturnFocusElement();
      if (customTarget) {
        return customTarget;
      }
    }
    const targetDealId = lastDealIdRef.current;
    return targetDealId ? findDealCardTrigger(targetDealId) : null;
  }, [getReturnFocusElement]);

  const breakdown = deal
    ? getDealDrawerBreakdown(deal, guests, activeHotel)
    : null;
  const effectiveDeal = breakdown?.deal ?? null;
  const originCity = effectiveDeal
    ? (findAirportHubByIata(effectiveDeal.originIata)?.city ??
      effectiveDeal.originIata)
    : "";

  const drawerTitle = effectiveDeal
    ? `${effectiveDeal.destCity.name}, ${effectiveDeal.destCity.country}`
    : "Deal not found";

  const drawerDescription =
    effectiveDeal && breakdown ? (
      <span className={styles.routeMeta}>
        <span>
          {originCity} ({effectiveDeal.originIata}) to{" "}
          {effectiveDeal.destCity.name} ({effectiveDeal.destCity.iata})
        </span>
        <time dateTime={effectiveDeal.departDate}>
          {breakdown.dates.windowLabel}, {breakdown.dates.rangeLabel}
        </time>
      </span>
    ) : (
      "This link does not match an active weekend deal."
    );

  const imageFailed =
    effectiveDeal !== null && failedImageUrl === effectiveDeal.destCity.imageUrl;

  const panelClasses = [styles.drawerPanel, className ?? ""]
    .filter(Boolean)
    .join(" ");

  const activeHotelAnnouncement =
    effectiveDeal && announcementState.dealId === effectiveDeal.id
      ? announcementState.message
      : "";

  const freshnessLabel = effectiveDeal
    ? formatFreshnessLabel(effectiveDeal.cachedAt, referenceNow)
    : "";

  const resolvedHeaderActions =
    effectiveDeal && breakdown
      ? (headerActions ?? (
          <ShareDealButton
            deal={effectiveDeal}
            guests={breakdown.guests}
            selectedHotel={breakdown.hotel}
            onShare={onShareDeal}
          />
        ))
      : undefined;

  const resolvedFooter =
    effectiveDeal && breakdown
      ? (footer ?? (
          <BookingChecklistFooter
            flight={effectiveDeal.flight}
            hotel={breakdown.hotel}
            guests={breakdown.guests}
            onStepOpened={onBookingStepOpened}
          />
        ))
      : undefined;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      side="right"
      title={drawerTitle}
      description={drawerDescription}
      closeLabel="Close deal details"
      headerActions={resolvedHeaderActions}
      footer={resolvedFooter}
      getReturnFocusElement={resolveReturnFocus}
      className={panelClasses}
    >
      {effectiveDeal && breakdown ? (
        children ?? (
          <div className={styles.stack} data-deal-drawer-id={effectiveDeal.id}>
            <p className="sr-only" aria-live="polite" aria-atomic="true">
              {activeHotelAnnouncement}
            </p>

            {/* City 16:10 hero photo + optional Rocco's Pick / Trap Alert badge */}
            <div className={styles.heroBlock}>
              <div className={styles.heroMedia}>
                {imageFailed ? (
                  <div className={styles.heroFallback} aria-hidden="true">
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
                    sizes={DRAWER_HERO_SIZES}
                    loading="eager"
                    onError={() =>
                      setFailedImageUrl(effectiveDeal.destCity.imageUrl)
                    }
                    className={styles.heroPhoto}
                  />
                )}

                {effectiveDeal.isRoccosPick ? (
                  <div className={styles.heroBadgeSlot}>
                    <Badge variant="roccos-pick">Rocco&apos;s Pick</Badge>
                  </div>
                ) : effectiveDeal.isTrap ? (
                  <div className={styles.heroBadgeSlot}>
                    <Badge variant="trap">Trap Alert</Badge>
                  </div>
                ) : null}
              </div>

              {effectiveDeal.isTrap && effectiveDeal.trapReason ? (
                <p className={styles.trapNote}>{effectiveDeal.trapReason}</p>
              ) : null}
            </div>

            {/* Transparent Per-Person vs. 2-Traveler Total-Cost Breakdown */}
            <section
              aria-labelledby={costHeadingId}
              className={styles.section}
            >
              <div className={styles.totalBanner}>
                <div className={styles.totalHeadingRow}>
                  <h3 id={costHeadingId} className={styles.sectionHeading}>
                    Total cost breakdown
                  </h3>
                  <span className={styles.guestModePill}>
                    <span>
                      {breakdown.guests === 2 ? "2 sharing" : "1 solo"}
                    </span>
                    <span className={styles.metaDot} aria-hidden="true">
                      ·
                    </span>
                    <time dateTime={effectiveDeal.cachedAt}>
                      {freshnessLabel}
                    </time>
                  </span>
                </div>

                <div className={styles.totalHeadline}>
                  <data
                    value={breakdown.totalPerPersonEur}
                    className={styles.totalPrice}
                  >
                    <span className={styles.totalAmount}>
                      {breakdown.totalPerPersonLabel}
                    </span>
                    <span className={styles.totalUnit}>
                      {breakdown.guests === 2 ? "/ person" : "total"}
                    </span>
                  </data>
                  <p className={styles.totalSubline}>
                    {breakdown.totalPrimarySubline}
                  </p>
                </div>

                <div
                  className={styles.tableWrap}
                  tabIndex={0}
                  role="region"
                  aria-label="Total cost breakdown table"
                >
                  <table className={styles.mathTable}>
                    <caption className="sr-only">
                      {breakdown.guests === 2
                        ? "Per-person and 2-traveler combined weekend cost breakdown"
                        : "Solo weekend cost breakdown"}
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col" className={styles.colItem}>
                          Cost item
                        </th>
                        <th scope="col" className={styles.colNum}>
                          {breakdown.guests === 2 ? "Per person" : "Solo"}
                        </th>
                        {breakdown.guests === 2 ? (
                          <th scope="col" className={styles.colNum}>
                            For 2
                          </th>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <th scope="row" className={styles.rowHeader}>
                          <span className={styles.rowHeaderInner}>
                            <span className={styles.rowTitle}>
                              Return flight
                            </span>
                            <span className={styles.rowMeta}>
                              {effectiveDeal.flight.airline} ·{" "}
                              {breakdown.stopsLabel}
                            </span>
                          </span>
                        </th>
                        <td className={styles.numCell}>
                          <data value={breakdown.flightPerPersonEur}>
                            {breakdown.flightPerPersonLabel}
                          </data>
                        </td>
                        {breakdown.guests === 2 ? (
                          <td className={styles.numCell}>
                            <data value={breakdown.flightGroupTwoEur}>
                              {breakdown.flightGroupTwoLabel}
                            </data>
                          </td>
                        ) : null}
                      </tr>
                      <tr>
                        <th scope="row" className={styles.rowHeader}>
                          <span className={styles.rowHeaderInner}>
                            <span className={styles.rowTitle}>
                              {breakdown.hotel.name}
                            </span>
                            <span className={styles.rowMeta}>
                              {breakdown.hotelStarsLabel} ·{" "}
                              {HOTEL_TIER_LABELS[breakdown.hotel.tier]} ·{" "}
                              {breakdown.dates.nights} nights ·{" "}
                              {breakdown.hotelPerNightLabel}/night
                            </span>
                          </span>
                        </th>
                        <td className={styles.numCell}>
                          <data value={breakdown.hotelShareForGuestsEur}>
                            {breakdown.hotelShareForGuestsLabel}
                          </data>
                        </td>
                        {breakdown.guests === 2 ? (
                          <td className={styles.numCell}>
                            <data value={breakdown.hotelRoomTotalEur}>
                              {breakdown.hotelRoomTotalLabel}
                            </data>
                          </td>
                        ) : null}
                      </tr>
                    </tbody>
                    <tfoot>
                      <tr>
                        <th scope="row" className={styles.rowTotalHeader}>
                          Combined total
                        </th>
                        <td className={styles.numTotalCell}>
                          <data value={breakdown.totalPerPersonEur}>
                            {breakdown.totalPerPersonLabel}
                          </data>
                        </td>
                        {breakdown.guests === 2 ? (
                          <td className={styles.numTotalCell}>
                            <data value={breakdown.totalGroupEur}>
                              {breakdown.totalGroupLabel}
                            </data>
                          </td>
                        ) : null}
                      </tr>
                    </tfoot>
                  </table>
                </div>

                <p className={styles.splitNote}>{breakdown.roomSplitNote}</p>

                {!hotelSlot && effectiveDeal.hotels.length > 1 ? (
                  <button
                    type="button"
                    onClick={handleJumpToHotels}
                    className={styles.jumpHotelButton}
                  >
                    <span>
                      Compare {effectiveDeal.hotels.length} hotel tiers
                    </span>
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M8 3.5v9" />
                      <path d="m4.5 9 3.5 3.5L11.5 9" />
                    </svg>
                  </button>
                ) : null}
              </div>
            </section>

            {/* Flight Summary: Distinct White Section Above Hairline Divider */}
            <section
              aria-labelledby={flightHeadingId}
              className={[styles.section, styles.dividedSection].join(" ")}
            >
              <div className={styles.sectionHeaderRow}>
                <h3 id={flightHeadingId} className={styles.sectionHeading}>
                  Flight summary
                </h3>
                <span className={styles.partnerTag}>
                  Priced via {effectiveDeal.flight.partnerName}
                </span>
              </div>

              <div className={styles.flightMetaRow}>
                <span className={styles.airlineName}>
                  {effectiveDeal.flight.airline}
                </span>
                <Badge
                  variant="neutral"
                  showIcon={false}
                  className={styles.stopsBadge}
                >
                  {breakdown.stopsLabel}
                </Badge>
                <span className={styles.metaDot} aria-hidden="true">
                  ·
                </span>
                <span className={styles.flightMetaText}>
                  {breakdown.durationLabel} flight
                </span>
              </div>

              <ol role="list" className={styles.legList}>
                {[breakdown.outboundLeg, breakdown.returnLeg].map((leg) => (
                  <li key={leg.direction} className={styles.legRow}>
                    <div className={styles.legMain}>
                      <div className={styles.legTopLine}>
                        <span className={styles.legDirection}>{leg.label}</span>
                        <span className={styles.metaDot} aria-hidden="true">
                          ·
                        </span>
                        <time
                          dateTime={leg.isoDateTime}
                          className={styles.legDate}
                        >
                          {leg.dateLabel}
                        </time>
                      </div>
                      <span className={styles.legRoute}>{leg.routeLabel}</span>
                    </div>

                    <div className={styles.legClock}>
                      <time
                        dateTime={leg.isoDateTime}
                        className={styles.legTime}
                      >
                        {leg.timeLabel}
                      </time>
                      <span className={styles.legClockCaption}>
                        Local departure
                      </span>
                    </div>
                  </li>
                ))}
              </ol>

              <p className={styles.fareNote}>
                Standard fare. Cabin bags and seats priced on{" "}
                {effectiveDeal.flight.partnerName}.
              </p>
            </section>

            {/* Phase 18: Top-3 Hotel Tier Switcher (Budget / Value / Upgrade) */}
            {hotelSlot ?? (
              <section
                ref={hotelSectionRef}
                aria-labelledby={hotelHeadingId}
                className={[styles.section, styles.dividedSection].join(" ")}
              >
                <div className={styles.sectionHeaderRow}>
                  <h3 id={hotelHeadingId} className={styles.sectionHeading}>
                    Hotel options
                  </h3>
                  <span className={styles.partnerTag}>
                    Priced via {breakdown.hotel.partnerName}
                  </span>
                </div>

                <HotelTierSwitcher
                  hotels={effectiveDeal.hotels}
                  selectedHotelId={breakdown.hotel.id}
                  guests={breakdown.guests}
                  nights={breakdown.dates.nights}
                  labelledById={hotelHeadingId}
                  onSelectHotel={handleSelectHotel}
                />
              </section>
            )}
          </div>
        )
      ) : (
        <EmptyState
          pose="pointing"
          poseSize="md"
          headingAs="p"
          title="This weekend deal is off the board."
          description="Return to the deals list to check current flights and hotels."
          actionLabel="Back to deals"
          onAction={onClose}
          className={styles.missingState}
        />
      )}
    </Sheet>
  );
}
