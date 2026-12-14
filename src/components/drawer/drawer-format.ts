import {
  formatDealDates,
  formatDistanceKm,
  formatEur,
  formatFlightStops,
  formatHotelRating,
  type DealDateSummary,
} from "@/components/deals/deal-format";
import {
  calculatePerPersonHotelEur,
  recalculateDealForGuests,
} from "@/components/search/hotel-split";
import type { GuestCount, HotelOffer, WeekendDeal } from "@/types/deal";

const WEEKDAYS_SHORT = [
  "Sun",
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
] as const;

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function roundEur(amount: number): number {
  return Math.round(amount * 100) / 100;
}

export interface FormattedFlightLeg {
  direction: "outbound" | "return";
  label: "Outbound" | "Return";
  fromIata: string;
  toIata: string;
  routeLabel: string;
  dateLabel: string;
  timeLabel: string;
  isoDateTime: string;
}

/**
 * Parses an ISO-8601 timestamp with offset without converting to the host
 * runtime's local timezone, keeping airport wall-clock times identical across
 * SSR and CSR.
 */
export function formatAirportLocalDateTime(isoDateTime: string): {
  dateLabel: string;
  timeLabel: string;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(isoDateTime);
  if (!match) {
    return { dateLabel: isoDateTime.slice(0, 10), timeLabel: "--:--" };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = match[4];
  const minute = match[5];

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  const weekday = WEEKDAYS_SHORT[utcDate.getUTCDay()];
  const monthName = MONTHS_SHORT[month - 1] ?? "";

  return {
    dateLabel: `${weekday}, ${day} ${monthName}`,
    timeLabel: `${hour}:${minute}`,
  };
}

/**
 * Formats flight duration minutes into concise tabular text ("2h 35m", "2h", "45m").
 */
export function formatFlightDuration(durationMin: number): string {
  const safeMinutes = Math.max(0, Math.round(durationMin));
  const hours = Math.floor(safeMinutes / 60);
  const minutes = safeMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

export interface DealDrawerBreakdown {
  deal: WeekendDeal;
  guests: GuestCount;
  dates: DealDateSummary;
  hotel: HotelOffer;
  flightPerPersonEur: number;
  flightGroupTwoEur: number;
  hotelRoomTotalEur: number;
  hotelPerNightEur: number;
  hotelShareForGuestsEur: number;
  hotelShareForTwoEur: number;
  totalPerPersonEur: number;
  totalGroupEur: number;
  sharingPerPersonEur: number;
  sharingGroupTwoEur: number;
  flightPerPersonLabel: string;
  flightGroupTwoLabel: string;
  hotelRoomTotalLabel: string;
  hotelPerNightLabel: string;
  hotelShareForGuestsLabel: string;
  hotelShareForTwoLabel: string;
  totalPerPersonLabel: string;
  totalGroupLabel: string;
  sharingPerPersonLabel: string;
  sharingGroupTwoLabel: string;
  totalPrimarySubline: string;
  roomSplitNote: string;
  stopsLabel: string;
  isDirectFlight: boolean;
  durationLabel: string;
  hotelStarsLabel: string;
  hotelRatingLabel: string;
  hotelDistanceLabel: string;
  outboundLeg: FormattedFlightLeg;
  returnLeg: FormattedFlightLeg;
}

/**
 * Computes exact per-person and 2-traveler group math alongside deterministic
 * outbound/return flight leg summaries for DealDrawer.
 */
export function getDealDrawerBreakdown(
  deal: WeekendDeal,
  guestsOverride?: GuestCount,
  selectedHotelOverride?: HotelOffer,
): DealDrawerBreakdown {
  const activeHotel = selectedHotelOverride ?? deal.selectedHotel;
  const dealWithHotel: WeekendDeal =
    activeHotel.id === deal.selectedHotel.id
      ? deal
      : {
          ...deal,
          selectedHotel: activeHotel,
        };

  const targetGuests = guestsOverride ?? dealWithHotel.guests;
  const effectiveDeal = recalculateDealForGuests(dealWithHotel, targetGuests);
  const dates = formatDealDates(effectiveDeal);

  const flightPerPersonEur = roundEur(effectiveDeal.flight.priceEur);
  const flightGroupTwoEur = roundEur(flightPerPersonEur * 2);
  const hotelRoomTotalEur = roundEur(activeHotel.priceTotalEur);
  const hotelPerNightEur = roundEur(activeHotel.pricePerNightEur);
  const hotelShareForGuestsEur = calculatePerPersonHotelEur(
    hotelRoomTotalEur,
    targetGuests,
  );
  const hotelShareForTwoEur = calculatePerPersonHotelEur(hotelRoomTotalEur, 2);

  const totalPerPersonEur = effectiveDeal.totalPerPersonEur;
  const totalGroupEur = effectiveDeal.totalGroupEur;
  const sharingPerPersonEur = roundEur(flightPerPersonEur + hotelShareForTwoEur);
  const sharingGroupTwoEur = roundEur(flightGroupTwoEur + hotelRoomTotalEur);

  const flightPerPersonLabel = formatEur(flightPerPersonEur);
  const flightGroupTwoLabel = formatEur(flightGroupTwoEur);
  const hotelRoomTotalLabel = formatEur(hotelRoomTotalEur);
  const hotelPerNightLabel = formatEur(hotelPerNightEur);
  const hotelShareForGuestsLabel = formatEur(hotelShareForGuestsEur);
  const hotelShareForTwoLabel = formatEur(hotelShareForTwoEur);
  const totalPerPersonLabel = formatEur(totalPerPersonEur);
  const totalGroupLabel = formatEur(totalGroupEur);
  const sharingPerPersonLabel = formatEur(sharingPerPersonEur);
  const sharingGroupTwoLabel = formatEur(sharingGroupTwoEur);

  const totalPrimarySubline =
    targetGuests === 2
      ? `${totalGroupLabel} for 2 · ${dates.nights} nights`
      : `1 traveler · ${dates.nights} nights`;

  const roomSplitNote =
    targetGuests === 2
      ? `Splits 1 double room (${hotelRoomTotalLabel}) between 2 travelers.`
      : `Sharing 1 room with 2 travelers drops this to ${sharingPerPersonLabel} per person (${sharingGroupTwoLabel} for 2).`;

  const outboundTime = formatAirportLocalDateTime(effectiveDeal.flight.departAt);
  const returnTime = formatAirportLocalDateTime(effectiveDeal.flight.returnAt);

  return {
    deal: effectiveDeal,
    guests: targetGuests,
    dates,
    hotel: activeHotel,
    flightPerPersonEur,
    flightGroupTwoEur,
    hotelRoomTotalEur,
    hotelPerNightEur,
    hotelShareForGuestsEur,
    hotelShareForTwoEur,
    totalPerPersonEur,
    totalGroupEur,
    sharingPerPersonEur,
    sharingGroupTwoEur,
    flightPerPersonLabel,
    flightGroupTwoLabel,
    hotelRoomTotalLabel,
    hotelPerNightLabel,
    hotelShareForGuestsLabel,
    hotelShareForTwoLabel,
    totalPerPersonLabel,
    totalGroupLabel,
    sharingPerPersonLabel,
    sharingGroupTwoLabel,
    totalPrimarySubline,
    roomSplitNote,
    stopsLabel: formatFlightStops(effectiveDeal.flight.stops),
    isDirectFlight: effectiveDeal.flight.stops === 0,
    durationLabel: formatFlightDuration(effectiveDeal.flight.durationMin),
    hotelStarsLabel: `${activeHotel.stars}★`,
    hotelRatingLabel: formatHotelRating(activeHotel.rating),
    hotelDistanceLabel: formatDistanceKm(activeHotel.distanceKm),
    outboundLeg: {
      direction: "outbound",
      label: "Outbound",
      fromIata: effectiveDeal.flight.originIata,
      toIata: effectiveDeal.flight.destIata,
      routeLabel: `${effectiveDeal.flight.originIata} to ${effectiveDeal.flight.destIata}`,
      dateLabel: outboundTime.dateLabel,
      timeLabel: outboundTime.timeLabel,
      isoDateTime: effectiveDeal.flight.departAt,
    },
    returnLeg: {
      direction: "return",
      label: "Return",
      fromIata: effectiveDeal.flight.destIata,
      toIata: effectiveDeal.flight.originIata,
      routeLabel: `${effectiveDeal.flight.destIata} to ${effectiveDeal.flight.originIata}`,
      dateLabel: returnTime.dateLabel,
      timeLabel: returnTime.timeLabel,
      isoDateTime: effectiveDeal.flight.returnAt,
    },
  };
}
