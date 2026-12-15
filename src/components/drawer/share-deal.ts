import { formatEur } from "@/components/deals/deal-format";
import { findAirportHubByIata } from "@/components/search/origin-search";
import { SITE_CONFIG } from "@/lib/brand";
import type {
  GuestCount,
  HotelOffer,
  WeekendDeal,
  WeekendWindow,
} from "@/types/deal";
import { buildDealsUrl } from "@/types/search";
import { getDealDrawerBreakdown } from "./drawer-format";

const SHARE_WINDOW_LABELS: Record<WeekendWindow, string> = {
  "fri-sun": "Fri-Sun",
  "sat-mon": "Sat-Mon",
  "fri-mon": "Fri-Mon",
};

export interface DealSharePayload {
  title: string;
  text: string;
  url: string;
  clipboardText: string;
}

export type DealShareOutcome = "shared" | "copied" | "cancelled" | "failed";

export interface DealShareResult {
  outcome: DealShareOutcome;
}

export interface BuildDealSharePayloadInput {
  deal: WeekendDeal;
  guests?: GuestCount;
  selectedHotel?: HotelOffer;
  baseUrl?: string;
}

/**
 * Formats a compact weekend window label suited for WhatsApp/iMessage DMs.
 */
export function formatShareWindow(window: WeekendWindow): string {
  return SHARE_WINDOW_LABELS[window];
}

/**
 * Builds a clean canonical deal URL preserving only non-default origin/guest
 * parameters alongside `?deal=<id>` so shared links stay short and reliable.
 */
export function buildDealShareUrl({
  deal,
  guests,
  baseUrl = SITE_CONFIG.url,
}: Pick<BuildDealSharePayloadInput, "deal" | "guests" | "baseUrl">): string {
  const targetGuests = guests ?? deal.guests;
  const relativePath = buildDealsUrl("/", {
    from: deal.originIata,
    guests: targetGuests,
    deal: deal.id,
  });
  const normalizedBase = baseUrl.replace(/\/+$/, "");
  return `${normalizedBase}${relativePath}`;
}

/**
 * Generates a WhatsApp/DM-ready share payload dynamically matching the active
 * hotel tier and traveler count (2 sharing vs 1 solo).
 */
export function buildDealSharePayload({
  deal,
  guests,
  selectedHotel,
  baseUrl = SITE_CONFIG.url,
}: BuildDealSharePayloadInput): DealSharePayload {
  const breakdown = getDealDrawerBreakdown(deal, guests, selectedHotel);
  const originCity =
    findAirportHubByIata(deal.originIata)?.city ?? deal.originIata;
  const windowLabel = formatShareWindow(deal.weekendWindow);
  const priceLabel = formatEur(breakdown.totalPerPersonEur);
  const groupPriceLabel = formatEur(breakdown.totalGroupEur);
  const totalPhrase =
    breakdown.guests === 2
      ? `${priceLabel}/person (${groupPriceLabel} for 2)`
      : `${priceLabel} solo total`;

  const url = buildDealShareUrl({
    deal,
    guests: breakdown.guests,
    baseUrl,
  });

  const title = `${originCity} to ${deal.destCity.name}: ${totalPhrase} on ${SITE_CONFIG.name}`;
  const text = `${originCity} -> ${deal.destCity.name} (${windowLabel}): ${totalPhrase} incl. ${breakdown.hotelStarsLabel} hotel`;
  const clipboardText = `${text}\n${url}`;

  return {
    title,
    text,
    url,
    clipboardText,
  };
}

function legacyCopyText(text: string): boolean {
  if (typeof document === "undefined" || !document.body) {
    return false;
  }

  const previousFocus =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.setAttribute("aria-hidden", "true");
  field.style.position = "fixed";
  field.style.insetBlockStart = "0";
  field.style.opacity = "0";
  field.style.pointerEvents = "none";
  document.body.append(field);
  field.select();

  try {
    return typeof document.execCommand === "function"
      ? document.execCommand("copy")
      : false;
  } catch {
    return false;
  } finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === "function"
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return legacyCopyText(text);
    }
  }

  return legacyCopyText(text);
}

/**
 * Invokes the native Web Share API when supported; falls back cleanly to the
 * Async Clipboard API (and legacy execCommand) on desktop or non-abort errors.
 * Treats native share-sheet dismissal (`AbortError`) as a silent cancellation.
 */
export async function shareOrCopyDeal(
  payload: DealSharePayload,
): Promise<DealShareResult> {
  if (
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function"
  ) {
    const shareData: ShareData = {
      title: payload.title,
      text: payload.text,
      url: payload.url,
    };

    const canUseWebShare =
      typeof navigator.canShare !== "function" ||
      (() => {
        try {
          return navigator.canShare(shareData);
        } catch {
          return false;
        }
      })();

    if (canUseWebShare) {
      try {
        await navigator.share(shareData);
        return { outcome: "shared" };
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          return { outcome: "cancelled" };
        }
        // Non-abort Web Share failure (e.g., NotAllowedError on desktop): fall through to clipboard
      }
    }
  }

  const copied = await copyTextToClipboard(payload.clipboardText);
  return { outcome: copied ? "copied" : "failed" };
}
