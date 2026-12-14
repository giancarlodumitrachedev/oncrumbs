"use client";

import type { ReactNode } from "react";
import { useCallback, useEffect, useId, useRef } from "react";
import { getDealCardBreakdown } from "@/components/deals/deal-format";
import { findAirportHubByIata } from "@/components/search/origin-search";
import { EmptyState } from "@/components/states";
import { Badge, Sheet } from "@/components/ui";
import type { GuestCount, WeekendDeal } from "@/types/deal";
import styles from "./DealDrawer.module.css";

export interface DealDrawerProps {
  /** Active weekend deal to display, or null when closed or not found */
  deal: WeekendDeal | null;
  /** Controls drawer visibility */
  open: boolean;
  /** Called when closing via Close button, Escape, backdrop click, or Back to deals */
  onClose: () => void;
  /** Optional traveler count override; recalculates per-person hotel split dynamically */
  guests?: GuestCount;
  /** Optional fallback focus resolver on close (defaults to the matching DealCard trigger) */
  getReturnFocusElement?: () => HTMLElement | null;
  /** Optional header controls placed next to the close button (Phase 20 Share Deal) */
  headerActions?: ReactNode;
  /** Optional pinned footer slot (Phase 19 2-step independent booking panel) */
  footer?: ReactNode;
  /** Optional custom body slot (Phases 17-18 breakdown & hotel switcher) */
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
  getReturnFocusElement,
  headerActions,
  footer,
  children,
  className,
}: DealDrawerProps) {
  const summaryHeadingId = useId();
  const partsHeadingId = useId();
  const lastDealIdRef = useRef<string | null>(deal?.id ?? null);

  useEffect(() => {
    if (deal?.id) {
      lastDealIdRef.current = deal.id;
    }
  }, [deal?.id]);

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

  const breakdown = deal ? getDealCardBreakdown(deal, guests) : null;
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
        <span className={styles.metaSep} aria-hidden="true">
          ·
        </span>
        <time
          dateTime={`${effectiveDeal.departDate}/${effectiveDeal.returnDate}`}
        >
          {breakdown.dates.windowLabel}, {breakdown.dates.rangeLabel}
        </time>
      </span>
    ) : (
      "This link does not match an active weekend deal."
    );

  const panelClasses = [styles.drawerPanel, className ?? ""]
    .filter(Boolean)
    .join(" ");

  return (
    <Sheet
      open={open}
      onClose={onClose}
      side="right"
      title={drawerTitle}
      description={drawerDescription}
      closeLabel="Close deal details"
      headerActions={effectiveDeal ? headerActions : undefined}
      footer={effectiveDeal ? footer : undefined}
      getReturnFocusElement={resolveReturnFocus}
      className={panelClasses}
    >
      {effectiveDeal && breakdown ? (
        children ?? (
          <div className={styles.stack} data-deal-drawer-id={effectiveDeal.id}>
            <section
              aria-labelledby={summaryHeadingId}
              className={styles.summaryCard}
            >
              <div className={styles.summaryTop}>
                <h3 id={summaryHeadingId} className={styles.eyebrowHeading}>
                  Weekend total estimate
                </h3>
                {effectiveDeal.isRoccosPick ? (
                  <Badge variant="roccos-pick">Rocco&apos;s Pick</Badge>
                ) : effectiveDeal.isTrap ? (
                  <Badge variant="trap">Hotel Trap</Badge>
                ) : null}
              </div>

              <div className={styles.totalRow}>
                <data
                  value={breakdown.totalPerPersonEur}
                  className={styles.totalPrice}
                >
                  <span className={styles.totalAmount}>
                    {breakdown.totalAmountLabel}
                  </span>
                  <span className={styles.totalUnit}>total</span>
                </data>
                <p className={styles.totalSubline}>{breakdown.totalSubline}</p>
              </div>

              <p
                className={styles.splitMath}
                aria-label={breakdown.splitMathAriaLabel}
              >
                {breakdown.splitMathText}
              </p>
            </section>

            <section
              aria-labelledby={partsHeadingId}
              className={styles.partsSection}
            >
              <h3 id={partsHeadingId} className={styles.sectionHeading}>
                Two separate bookings
              </h3>

              <ul role="list" className={styles.ledgerList}>
                <li className={styles.ledgerRow}>
                  <div className={styles.ledgerMain}>
                    <span className={styles.ledgerLabel}>Flight</span>
                    <span className={styles.ledgerPrimary}>
                      {effectiveDeal.originIata} to {effectiveDeal.destCity.iata}
                    </span>
                    <span className={styles.ledgerMeta}>
                      {breakdown.stopsLabel} · {breakdown.dates.windowLabel}
                    </span>
                  </div>
                  <data
                    value={breakdown.flightEur}
                    className={styles.ledgerPrice}
                  >
                    {breakdown.flightPriceLabel}
                  </data>
                </li>

                <li className={styles.ledgerRow}>
                  <div className={styles.ledgerMain}>
                    <span className={styles.ledgerLabel}>
                      Hotel · {breakdown.dates.nights} nights
                    </span>
                    <span className={styles.hotelName}>
                      {effectiveDeal.selectedHotel.name}
                    </span>
                    <span className={styles.ledgerMeta}>
                      {breakdown.hotelStarsLabel} · {breakdown.ratingLabel} ·{" "}
                      {breakdown.distanceLabel} to center
                    </span>
                  </div>
                  <data
                    value={breakdown.hotelShareEur}
                    className={styles.ledgerPrice}
                  >
                    {breakdown.hotelPriceLabel}
                  </data>
                </li>
              </ul>
            </section>

            <p className={styles.independentNote}>
              You book flight and hotel separately with each partner. OnCrumbs
              compares prices and does not sell packages.
            </p>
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
