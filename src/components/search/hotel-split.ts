import type { GuestCount, HotelOffer, WeekendDeal } from "@/types/deal";

function roundEur(amount: number): number {
  return Math.round(amount * 100) / 100;
}

/**
 * Calculates each traveler's share of the total hotel room cost.
 * Solo travelers pay the full room; 2 sharing split 1 room 50/50.
 */
export function calculatePerPersonHotelEur(
  hotelTotalEur: number,
  guests: GuestCount,
): number {
  return roundEur(hotelTotalEur / guests);
}

/**
 * Dynamically recalculates a WeekendDeal's per-person total, group total,
 * and SPEC Value Score when toggling between 1 Solo and 2 Sharing (or switching hotel tier).
 */
export function recalculateDealForGuests(
  deal: WeekendDeal,
  guests: GuestCount,
  selectedHotel: HotelOffer = deal.selectedHotel,
): WeekendDeal {
  const perPersonHotelEur = calculatePerPersonHotelEur(
    selectedHotel.priceTotalEur,
    guests,
  );
  const totalPerPersonEur = roundEur(deal.flight.priceEur + perPersonHotelEur);
  const totalGroupEur = roundEur(
    deal.flight.priceEur * guests + selectedHotel.priceTotalEur,
  );

  const stopPenalty = deal.flight.stops > 0 ? 45 : 0;
  const distancePenalty =
    selectedHotel.distanceKm > 3 ? (selectedHotel.distanceKm - 3) * 8 : 0;
  const ratingBonus = selectedHotel.rating >= 8.5 ? 10 : 0;
  const valueScore = roundEur(
    totalPerPersonEur + stopPenalty + distancePenalty - ratingBonus,
  );

  return {
    ...deal,
    guests,
    selectedHotel,
    totalPerPersonEur,
    totalGroupEur,
    valueScore,
  };
}
