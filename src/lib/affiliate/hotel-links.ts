import { z } from "zod";
import {
  DEFAULT_MAX_SUB_ID_LENGTH,
  sanitizeSubId,
  TRAVELPAYOUTS_REDIRECT_URL,
} from "@/lib/affiliate/flight-links";
import {
  EnvValidationError,
  getServerEnv,
  parseServerEnv,
  type EnvInput,
} from "@/lib/env";
import type { HotelAffiliateUrlContext } from "@/lib/hotels/curate";
import { resolveIsoCountryCode } from "@/lib/providers/hotels";
import {
  AffiliateUrlSchema,
  CitySlugSchema,
  getStayNights,
  IsoDateSchema,
  type HotelTier,
  type WeekendWindow,
} from "@/types/deal";

export const BOOKING_PARTNER_HOST = "https://www.booking.com";
export const TRAVELPAYOUTS_BOOKING_PROGRAM_ID = "2076";
export const HOTEL_AFFILIATE_CURRENCY = "EUR";
export const DEFAULT_HOTEL_PARTNER_NAME = "Booking.com";

const MAX_STAY_NIGHTS = 30;
const AFFILIATE_ID_PATTERN = /^[a-zA-Z0-9._-]{1,128}$/;
const MARKER_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
const TRS_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
const PROGRAM_ID_PATTERN = /^\d{1,12}$/;
const BOOKING_SLUG_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;

const BOOKING_HOSTS = new Set<string>(["booking.com", "www.booking.com"]);

const DEFAULT_ALLOWED_HOTEL_PARTNER_HOSTS = new Set<string>([
  "tp.media",
  "booking.com",
  "www.booking.com",
  "hotels.google.com",
  "www.google.com",
  "airbnb.com",
  "www.airbnb.com",
  "vrbo.com",
  "www.vrbo.com",
]);

const STRIPPED_UPSTREAM_QUERY_PARAMS = [
  "aid",
  "label",
  "sid",
  "sub_id",
  "marker",
  "trs",
  "token",
  "affiliate_id",
  "currency",
  "selected_currency",
  "checkin",
  "checkout",
  "checkin_year",
  "checkin_month",
  "checkin_monthday",
  "checkout_year",
  "checkout_month",
  "checkout_monthday",
  "group_adults",
  "no_rooms",
  "adults",
  "rooms",
] as const;

export type HotelAffiliateLinkMode = "auto" | "booking" | "redirector" | "custom";
export type ResolvedHotelAffiliateLinkMode = "booking" | "redirector" | "custom";

export interface HotelSubIdParts {
  source?: string;
  campaign?: string;
  content?: string;
  placement?: string;
  citySlug?: string;
  hotelTier?: HotelTier;
  weekendWindow?: WeekendWindow;
  custom?: string;
}

export interface BuildHotelTargetUrlParams {
  hotelName: string;
  cityName: string;
  checkInDate: string;
  checkOutDate: string;
  adults?: number;
  rooms?: number;
  /** Optional country name or ISO-2 code (used with `propertySlug`). */
  country?: string;
  /** Optional Booking.com property slug (e.g. `"ribeira-charm"` or `"pt/ribeira-charm"`). */
  propertySlug?: string;
  /** Optional upstream partner listing URL (strictly validated against allowed HTTPS partner hosts). */
  sourceUrl?: string;
  /** Optional additional trusted partner hostnames allowed for `sourceUrl`. */
  allowedSourceHosts?: readonly string[];
}

export interface BuildHotelAffiliateLinkParams extends BuildHotelTargetUrlParams {
  /** Optional provider hotel identifier (included on custom affiliate redirect URLs). */
  providerHotelId?: string;
  /** Optional display name of the independent hotel booking partner (default `"Booking.com"`). */
  partnerName?: string;
  /** Optional direct hotel affiliate ID (e.g. Booking.com `aid` or partner ID). */
  affiliateId?: string;
  /** Optional custom affiliate redirect base URL (must be `https://`). */
  affiliateBaseUrl?: string;
  /** Optional Travelpayouts partner marker (used for `tp.media/r` hotel redirector links). */
  marker?: string;
  /** Optional Travelpayouts project ID (`trs`, required for `tp.media/r` redirector mode). */
  trs?: string;
  /** Travelpayouts hotel program ID (default `"2076"` for Booking.com). */
  programId?: string;
  /** Link generation mode (default `"auto"`). */
  mode?: HotelAffiliateLinkMode;
  /** Raw `sub_id` string or structured attribution parts; always sanitized to `[a-z0-9_]`. */
  subId?: string | HotelSubIdParts;
  /** Max sanitized `sub_id` length (default 128). */
  maxSubIdLength?: number;
}

export interface BuiltHotelAffiliateLink {
  url: string;
  targetHotelUrl: string;
  mode: ResolvedHotelAffiliateLinkMode;
  partnerName: string;
  affiliateId?: string;
  marker?: string;
  trs?: string;
  subId?: string;
  subIdParamName: "sub_id" | "label";
}

// --- Validation Schemas ---

const OptionalTrimmedStringSchema = z.preprocess((value) => {
  if (value === null || value === undefined) {
    return undefined;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length === 0 ? undefined : trimmed;
  }
  return value;
}, z.string().min(1).optional());

const HotelTargetBaseShape = {
  hotelName: z.string().trim().min(1, "hotelName is required").max(200),
  cityName: z.string().trim().min(1, "cityName is required").max(120),
  checkInDate: IsoDateSchema,
  checkOutDate: IsoDateSchema,
  adults: z.number().int().min(1).max(9).default(2),
  rooms: z.number().int().min(1).max(4).default(1),
  country: OptionalTrimmedStringSchema,
  propertySlug: OptionalTrimmedStringSchema,
  sourceUrl: OptionalTrimmedStringSchema,
};

function validateStayDates(
  input: { checkInDate: string; checkOutDate: string },
  ctx: z.RefinementCtx,
): void {
  const nights = getStayNights(input.checkInDate, input.checkOutDate);
  if (nights <= 0) {
    ctx.addIssue({
      code: "custom",
      path: ["checkOutDate"],
      message: "checkOutDate must be after checkInDate",
    });
  } else if (nights > MAX_STAY_NIGHTS) {
    ctx.addIssue({
      code: "custom",
      path: ["checkOutDate"],
      message: `Stay duration cannot exceed ${MAX_STAY_NIGHTS} nights`,
    });
  }
}

const HotelTargetInputSchema = z
  .object(HotelTargetBaseShape)
  .superRefine(validateStayDates);

const HotelAffiliateLinkInputSchema = z
  .object({
    ...HotelTargetBaseShape,
    providerHotelId: OptionalTrimmedStringSchema,
    partnerName: OptionalTrimmedStringSchema,
    affiliateId: z
      .string()
      .trim()
      .regex(
        AFFILIATE_ID_PATTERN,
        "affiliateId must be 1–128 alphanumeric, '.', '_' or '-' characters",
      )
      .optional(),
    affiliateBaseUrl: OptionalTrimmedStringSchema,
    marker: z
      .string()
      .trim()
      .regex(
        MARKER_PATTERN,
        "marker must be 1–64 alphanumeric, '_' or '-' characters",
      )
      .optional(),
    trs: z
      .string()
      .trim()
      .regex(
        TRS_PATTERN,
        "trs must be 1–64 alphanumeric, '_' or '-' characters",
      )
      .optional(),
    programId: z
      .string()
      .trim()
      .regex(PROGRAM_ID_PATTERN, "programId must be numeric")
      .default(TRAVELPAYOUTS_BOOKING_PROGRAM_ID),
    mode: z.enum(["auto", "booking", "redirector", "custom"]).default("auto"),
  })
  .superRefine(validateStayDates);

// --- SubID Composition ---

/**
 * Composes a deterministic, lowercase partner-safe `sub_id` from structured
 * hotel attribution metadata (UTM campaign params, UI placement, city slug,
 * hotel tier, and weekend window). Reuses `sanitizeSubId` from `flight-links.ts`
 * so flight and hotel attribution formats stay identical.
 */
export function buildHotelSubId(
  parts: HotelSubIdParts,
  maxLength: number = DEFAULT_MAX_SUB_ID_LENGTH,
): string | undefined {
  const safeCitySlug = parts.citySlug
    ? CitySlugSchema.safeParse(parts.citySlug.trim().toLowerCase()).data ??
      parts.citySlug
    : undefined;

  const rawSegments: Array<string | undefined> = [
    parts.source,
    parts.campaign,
    parts.content,
    parts.placement,
    safeCitySlug,
    parts.hotelTier,
    parts.weekendWindow,
    parts.custom,
  ];

  const sanitizedSegments = rawSegments
    .map((segment) => sanitizeSubId(segment, maxLength))
    .filter((segment): segment is string => Boolean(segment));

  if (sanitizedSegments.length === 0) {
    return undefined;
  }

  return sanitizeSubId(["oc", ...sanitizedSegments].join("_"), maxLength);
}

function resolveHotelSubIdInput(
  subId: string | HotelSubIdParts | undefined,
  maxLength: number = DEFAULT_MAX_SUB_ID_LENGTH,
): string | undefined {
  if (!subId) {
    return undefined;
  }
  if (typeof subId === "string") {
    return sanitizeSubId(subId, maxLength);
  }
  return buildHotelSubId(subId, maxLength);
}

// --- Host Allowlist & Target URL Construction ---

function normalizeAllowedHosts(
  extraHosts?: readonly string[],
): Set<string> {
  const allowed = new Set<string>(DEFAULT_ALLOWED_HOTEL_PARTNER_HOSTS);
  if (extraHosts) {
    for (const host of extraHosts) {
      const normalized = host.trim().toLowerCase();
      if (normalized && !normalized.includes("/") && !normalized.includes(" ")) {
        allowed.add(normalized);
      }
    }
  }
  return allowed;
}

function parseTrustedHttpsUrl(
  rawUrl: string,
  allowedHosts: ReadonlySet<string>,
  label: string,
): URL {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.includes("\\") || trimmed.startsWith("//")) {
    throw new Error(`${label} must be an absolute https:// URL.`);
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`${label} is not a valid URL.`);
  }

  if (parsed.protocol !== "https:") {
    throw new Error(`${label} must use https://.`);
  }

  if (parsed.username || parsed.password) {
    throw new Error(`${label} must not embed credentials.`);
  }

  const host = parsed.hostname.toLowerCase();
  if (!allowedHosts.has(host)) {
    throw new Error(`${label} host "${host}" is not an allowed hotel partner.`);
  }

  return parsed;
}

function parseHttpsBaseUrl(rawUrl: string): URL {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.includes("\\") || trimmed.startsWith("//")) {
    throw new Error("affiliateBaseUrl must be an absolute https:// URL.");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("affiliateBaseUrl is not a valid URL.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("affiliateBaseUrl must use https://.");
  }

  if (parsed.username || parsed.password) {
    throw new Error("affiliateBaseUrl must not embed credentials.");
  }

  return parsed;
}

function stripUntrustedQueryParams(url: URL): void {
  for (const param of STRIPPED_UPSTREAM_QUERY_PARAMS) {
    url.searchParams.delete(param);
  }
}

function parseBookingPropertySlug(
  rawSlug: string,
  country: string | undefined,
): { countryCode: string; slug: string } | null {
  const cleaned = rawSlug.trim().replace(/\.html$/i, "");
  if (!cleaned || cleaned.includes("..") || cleaned.includes("\\")) {
    throw new Error("propertySlug contains invalid path characters.");
  }

  if (cleaned.includes("/")) {
    const parts = cleaned.split("/");
    if (parts.length !== 2) {
      throw new Error("propertySlug must be '<slug>' or '<country>/<slug>'.");
    }
    const [rawCountry, slugPart] = parts;
    const countryCode = resolveIsoCountryCode(rawCountry);
    if (!countryCode || !BOOKING_SLUG_PATTERN.test(slugPart)) {
      throw new Error("propertySlug must use a valid ISO-2 country and property slug.");
    }
    return { countryCode: countryCode.toLowerCase(), slug: slugPart };
  }

  if (!BOOKING_SLUG_PATTERN.test(cleaned)) {
    throw new Error("propertySlug contains invalid characters.");
  }

  const countryCode = resolveIsoCountryCode(country);
  if (!countryCode) {
    return null;
  }

  return { countryCode: countryCode.toLowerCase(), slug: cleaned };
}

function applyBookingStayParams(
  url: URL,
  params: {
    checkInDate: string;
    checkOutDate: string;
    adults: number;
    rooms: number;
  },
): void {
  url.searchParams.set("checkin", params.checkInDate);
  url.searchParams.set("checkout", params.checkOutDate);
  url.searchParams.set("group_adults", String(params.adults));
  url.searchParams.set("no_rooms", String(params.rooms));
  url.searchParams.set("selected_currency", HOTEL_AFFILIATE_CURRENCY);
}

/**
 * Builds the canonical EUR hotel partner target URL pre-filled with property,
 * check-in/check-out dates, adults, rooms, and EUR currency.
 * Strips untrusted third-party affiliate/auth params from upstream `sourceUrl`
 * and blocks non-HTTPS or untrusted domains.
 */
export function buildHotelTargetUrl(params: BuildHotelTargetUrlParams): string {
  const parsed = HotelTargetInputSchema.parse(params);
  const allowedHosts = normalizeAllowedHosts(params.allowedSourceHosts);

  if (parsed.sourceUrl) {
    const source = parseTrustedHttpsUrl(
      parsed.sourceUrl,
      allowedHosts,
      "sourceUrl",
    );
    const host = source.hostname.toLowerCase();
    if (host === "tp.media") {
      throw new Error("sourceUrl must be a direct hotel property URL, not a redirector.");
    }

    stripUntrustedQueryParams(source);

    if (BOOKING_HOSTS.has(host)) {
      source.hostname = "www.booking.com";
      applyBookingStayParams(source, parsed);
    } else {
      source.searchParams.set("checkin", parsed.checkInDate);
      source.searchParams.set("checkout", parsed.checkOutDate);
      source.searchParams.set("adults", String(parsed.adults));
      source.searchParams.set("rooms", String(parsed.rooms));
      source.searchParams.set("currency", HOTEL_AFFILIATE_CURRENCY);
    }

    return source.toString();
  }

  if (parsed.propertySlug) {
    const resolvedSlug = parseBookingPropertySlug(
      parsed.propertySlug,
      parsed.country,
    );
    if (resolvedSlug) {
      const propertyUrl = new URL(
        `/hotel/${resolvedSlug.countryCode}/${encodeURIComponent(resolvedSlug.slug)}.html`,
        BOOKING_PARTNER_HOST,
      );
      applyBookingStayParams(propertyUrl, parsed);
      return propertyUrl.toString();
    }
  }

  const searchUrl = new URL("/searchresults.html", BOOKING_PARTNER_HOST);
  searchUrl.searchParams.set("ss", `${parsed.hotelName}, ${parsed.cityName}`);
  applyBookingStayParams(searchUrl, parsed);
  return searchUrl.toString();
}

// --- Partner Deep-Link Builders ---

function resolveMode(params: {
  mode: HotelAffiliateLinkMode;
  affiliateBaseUrl?: URL;
  affiliateId?: string;
  marker?: string;
  trs?: string;
}): ResolvedHotelAffiliateLinkMode {
  if (params.mode !== "auto") {
    return params.mode;
  }

  if (params.affiliateBaseUrl) {
    const host = params.affiliateBaseUrl.hostname.toLowerCase();
    if (host === "tp.media") {
      return "redirector";
    }
    if (BOOKING_HOSTS.has(host)) {
      return "booking";
    }
    return "custom";
  }

  if (params.affiliateId) {
    return "booking";
  }

  if (params.marker && params.trs) {
    return "redirector";
  }

  return "booking";
}

/**
 * Builds a tracked independent hotel partner link pre-filled with property,
 * check-in/check-out dates, adults, rooms, EUR currency, partner ID/marker,
 * and sanitized `sub_id` attribution.
 */
export function buildHotelAffiliateLink(
  params: BuildHotelAffiliateLinkParams,
): BuiltHotelAffiliateLink {
  const parsed = HotelAffiliateLinkInputSchema.parse({
    hotelName: params.hotelName,
    cityName: params.cityName,
    checkInDate: params.checkInDate,
    checkOutDate: params.checkOutDate,
    adults: params.adults ?? 2,
    rooms: params.rooms ?? 1,
    country: params.country,
    propertySlug: params.propertySlug,
    sourceUrl: params.sourceUrl,
    providerHotelId: params.providerHotelId,
    partnerName: params.partnerName,
    affiliateId: params.affiliateId,
    affiliateBaseUrl: params.affiliateBaseUrl,
    marker: params.marker,
    trs: params.trs,
    programId: params.programId ?? TRAVELPAYOUTS_BOOKING_PROGRAM_ID,
    mode: params.mode ?? "auto",
  });

  const parsedBaseUrl = parsed.affiliateBaseUrl
    ? parseHttpsBaseUrl(parsed.affiliateBaseUrl)
    : undefined;

  const effectiveMode = resolveMode({
    mode: parsed.mode,
    affiliateBaseUrl: parsedBaseUrl,
    affiliateId: parsed.affiliateId,
    marker: parsed.marker,
    trs: parsed.trs,
  });

  const subId = resolveHotelSubIdInput(params.subId, params.maxSubIdLength);
  const partnerName = parsed.partnerName ?? DEFAULT_HOTEL_PARTNER_NAME;
  const targetHotelUrl = buildHotelTargetUrl({
    hotelName: parsed.hotelName,
    cityName: parsed.cityName,
    checkInDate: parsed.checkInDate,
    checkOutDate: parsed.checkOutDate,
    adults: parsed.adults,
    rooms: parsed.rooms,
    country: parsed.country,
    propertySlug: parsed.propertySlug,
    sourceUrl: parsed.sourceUrl,
    allowedSourceHosts: params.allowedSourceHosts,
  });

  let finalUrl: string;
  let subIdParamName: "sub_id" | "label";

  if (effectiveMode === "redirector") {
    if (!parsed.marker || !parsed.trs) {
      throw new Error(
        "marker and trs are required when building a tp.media hotel redirector link.",
      );
    }

    const redirectBase =
      parsedBaseUrl && parsedBaseUrl.hostname.toLowerCase() === "tp.media"
        ? new URL("/r", parsedBaseUrl.origin)
        : new URL(TRAVELPAYOUTS_REDIRECT_URL);

    redirectBase.searchParams.set("marker", parsed.marker);
    redirectBase.searchParams.set("trs", parsed.trs);
    redirectBase.searchParams.set("p", parsed.programId);
    redirectBase.searchParams.set("u", targetHotelUrl);
    if (subId) {
      redirectBase.searchParams.set("sub_id", subId);
    }
    finalUrl = redirectBase.toString();
    subIdParamName = "sub_id";
  } else if (effectiveMode === "custom") {
    if (!parsedBaseUrl) {
      throw new Error(
        "affiliateBaseUrl is required when mode is 'custom'.",
      );
    }

    const customUrl = new URL(parsedBaseUrl.toString());
    stripUntrustedQueryParams(customUrl);
    if (parsed.providerHotelId) {
      customUrl.searchParams.set("hotel_id", parsed.providerHotelId);
    }
    customUrl.searchParams.set("property", parsed.hotelName);
    customUrl.searchParams.set("city", parsed.cityName);
    customUrl.searchParams.set("checkin", parsed.checkInDate);
    customUrl.searchParams.set("checkout", parsed.checkOutDate);
    customUrl.searchParams.set("adults", String(parsed.adults));
    customUrl.searchParams.set("rooms", String(parsed.rooms));
    customUrl.searchParams.set("currency", HOTEL_AFFILIATE_CURRENCY);
    if (parsed.affiliateId) {
      customUrl.searchParams.set("affiliate_id", parsed.affiliateId);
    }
    if (subId) {
      customUrl.searchParams.set("sub_id", subId);
    }
    finalUrl = customUrl.toString();
    subIdParamName = "sub_id";
  } else {
    const directUrl = new URL(targetHotelUrl);
    const isBookingTarget = BOOKING_HOSTS.has(directUrl.hostname.toLowerCase());
    if (isBookingTarget) {
      if (parsed.affiliateId) {
        directUrl.searchParams.set("aid", parsed.affiliateId);
      }
      if (subId) {
        directUrl.searchParams.set("label", subId);
      }
      subIdParamName = "label";
    } else {
      if (parsed.affiliateId) {
        directUrl.searchParams.set("affiliate_id", parsed.affiliateId);
      }
      if (subId) {
        directUrl.searchParams.set("sub_id", subId);
      }
      subIdParamName = "sub_id";
    }
    finalUrl = directUrl.toString();
  }

  AffiliateUrlSchema.parse(finalUrl);

  return {
    url: finalUrl,
    targetHotelUrl,
    mode: effectiveMode,
    partnerName,
    ...(parsed.affiliateId ? { affiliateId: parsed.affiliateId } : {}),
    ...(effectiveMode === "redirector" && parsed.marker
      ? { marker: parsed.marker }
      : {}),
    ...(effectiveMode === "redirector" && parsed.trs ? { trs: parsed.trs } : {}),
    ...(subId ? { subId } : {}),
    subIdParamName,
  };
}

/**
 * Convenience wrapper reading `HOTEL_AFFILIATE_ID`, `HOTEL_AFFILIATE_BASE_URL`,
 * `TRAVELPAYOUTS_MARKER`, and `TRAVELPAYOUTS_TRS` from validated server env.
 * Requires at least one affiliate configuration (`HOTEL_AFFILIATE_ID`,
 * `HOTEL_AFFILIATE_BASE_URL`, or `TRAVELPAYOUTS_MARKER` + `TRAVELPAYOUTS_TRS`).
 */
export function buildHotelAffiliateLinkFromEnv(
  params: Omit<
    BuildHotelAffiliateLinkParams,
    "affiliateId" | "affiliateBaseUrl" | "marker" | "trs"
  >,
  rawEnv?: EnvInput,
): BuiltHotelAffiliateLink {
  const env = rawEnv ? parseServerEnv(rawEnv) : getServerEnv();
  const hasDirectOrCustom = Boolean(
    env.HOTEL_AFFILIATE_ID || env.HOTEL_AFFILIATE_BASE_URL,
  );
  const hasRedirector = Boolean(
    env.TRAVELPAYOUTS_MARKER && env.TRAVELPAYOUTS_TRS,
  );

  if (!hasDirectOrCustom && !hasRedirector) {
    throw new EnvValidationError(
      [
        {
          key: "HOTEL_AFFILIATE_ID",
          message:
            "must be set (or configure HOTEL_AFFILIATE_BASE_URL or TRAVELPAYOUTS_MARKER + TRAVELPAYOUTS_TRS)",
        },
      ],
      ["HOTEL_AFFILIATE_ID"],
    );
  }

  return buildHotelAffiliateLink({
    ...params,
    affiliateId: env.HOTEL_AFFILIATE_ID,
    affiliateBaseUrl: env.HOTEL_AFFILIATE_BASE_URL,
    marker: env.TRAVELPAYOUTS_MARKER,
    trs: env.TRAVELPAYOUTS_TRS,
  });
}

/**
 * Creates a `buildAffiliateUrl` callback ready to pass directly into
 * `curateWeekendHotels` (Phase 32) and `/api/cron/sync-hotels` (Phase 34).
 */
export function createHotelAffiliateUrlBuilder(
  config: Pick<
    BuildHotelAffiliateLinkParams,
    | "affiliateId"
    | "affiliateBaseUrl"
    | "marker"
    | "trs"
    | "programId"
    | "mode"
    | "allowedSourceHosts"
  > & {
    defaultSubIdParts?: Omit<HotelSubIdParts, "citySlug" | "hotelTier">;
  },
): (context: HotelAffiliateUrlContext) => string {
  return (context: HotelAffiliateUrlContext) => {
    const built = buildHotelAffiliateLink({
      hotelName: context.rate.name,
      cityName: context.city.name,
      country: context.rate.countryCode ?? context.city.country,
      checkInDate: context.checkInDate,
      checkOutDate: context.checkOutDate,
      adults: context.guests,
      providerHotelId: context.rate.providerHotelId,
      propertySlug:
        context.rate.provider === "stayingapi" &&
        context.rate.platform === "booking"
          ? context.rate.providerHotelId
          : undefined,
      sourceUrl: context.rate.sourceUrl,
      partnerName: context.rate.partnerName,
      affiliateId: config.affiliateId,
      affiliateBaseUrl: config.affiliateBaseUrl,
      marker: config.marker,
      trs: config.trs,
      programId: config.programId,
      mode: config.mode,
      allowedSourceHosts: config.allowedSourceHosts,
      subId: {
        ...config.defaultSubIdParts,
        citySlug: context.city.slug,
        hotelTier: context.tier,
      },
    });
    return built.url;
  };
}

/**
 * Safely attaches or replaces a sanitized `sub_id` (or Booking.com `label`)
 * on an existing stored hotel affiliate URL for click-time attribution in
 * `/api/out/hotel` (Phase 42). Rejects non-HTTPS and untrusted hosts.
 */
export function injectSubIdIntoHotelLink(
  existingAffiliateUrl: string,
  subIdInput: string | HotelSubIdParts | undefined,
  options?: {
    maxSubIdLength?: number;
    allowedHosts?: readonly string[];
  },
): { url: string; subId?: string; subIdParamName: "sub_id" | "label" } {
  const allowedHosts = normalizeAllowedHosts(options?.allowedHosts);
  const parsed = parseTrustedHttpsUrl(
    existingAffiliateUrl,
    allowedHosts,
    "Hotel affiliate URL",
  );

  const host = parsed.hostname.toLowerCase();
  const subId = resolveHotelSubIdInput(subIdInput, options?.maxSubIdLength);
  let subIdParamName: "sub_id" | "label" = "sub_id";

  if (host === "tp.media") {
    if (parsed.pathname !== "/r") {
      throw new Error("Travelpayouts redirector URL must target '/r'.");
    }
    const nestedTarget = parsed.searchParams.get("u");
    if (nestedTarget) {
      const targetUrl = parseTrustedHttpsUrl(
        nestedTarget,
        allowedHosts,
        "Travelpayouts redirector 'u' target",
      );
      if (targetUrl.hostname.toLowerCase() === "tp.media") {
        throw new Error(
          "Travelpayouts redirector 'u' target must not nest tp.media.",
        );
      }
    }
    if (subId) {
      parsed.searchParams.set("sub_id", subId);
    }
  } else if (BOOKING_HOSTS.has(host)) {
    subIdParamName = "label";
    if (subId) {
      parsed.searchParams.set("label", subId);
    }
  } else if (subId) {
    parsed.searchParams.set("sub_id", subId);
  }

  const finalUrl = parsed.toString();
  AffiliateUrlSchema.parse(finalUrl);
  return subId
    ? { url: finalUrl, subId, subIdParamName }
    : { url: finalUrl, subIdParamName };
}

/**
 * Click-time helper that automatically trusts the hostname configured in
 * `HOTEL_AFFILIATE_BASE_URL` (when set) in addition to built-in hotel partners.
 */
export function injectSubIdIntoHotelLinkFromEnv(
  existingAffiliateUrl: string,
  subIdInput: string | HotelSubIdParts | undefined,
  rawEnv?: EnvInput,
  maxSubIdLength?: number,
): { url: string; subId?: string; subIdParamName: "sub_id" | "label" } {
  const env = rawEnv ? parseServerEnv(rawEnv) : getServerEnv();
  const extraHosts: string[] = [];
  if (env.HOTEL_AFFILIATE_BASE_URL) {
    extraHosts.push(parseHttpsBaseUrl(env.HOTEL_AFFILIATE_BASE_URL).hostname);
  }
  return injectSubIdIntoHotelLink(existingAffiliateUrl, subIdInput, {
    maxSubIdLength,
    allowedHosts: extraHosts,
  });
}

export { sanitizeSubId };
