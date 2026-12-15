import { z } from "zod";
import {
  getServerEnv,
  parseServerEnv,
  requireEnvKeys,
  type EnvInput,
} from "@/lib/env";
import {
  AffiliateUrlSchema,
  IataCodeSchema,
  IsoDateSchema,
  type WeekendWindow,
} from "@/types/deal";

export const AVIASALES_SEARCH_HOST = "https://www.aviasales.com";
export const TRAVELPAYOUTS_REDIRECT_URL = "https://tp.media/r";
export const AVIASALES_PROGRAM_ID = "4114";
export const TRAVELPAYOUTS_FLIGHT_CURRENCY = "EUR";

export const DEFAULT_MAX_SUB_ID_LENGTH = 128;
export const TRAVELPAYOUTS_MAX_SUB_ID_LENGTH = 4_096;

const ALLOWED_FLIGHT_PARTNER_HOSTS = new Set<string>([
  "tp.media",
  "www.aviasales.com",
  "aviasales.com",
]);

const MARKER_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
const TRS_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
const PROGRAM_ID_PATTERN = /^\d{1,12}$/;

const NormalizedIataSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toUpperCase() : value),
  IataCodeSchema,
);

const FlightLinkInputSchema = z
  .object({
    originIata: NormalizedIataSchema,
    destIata: NormalizedIataSchema,
    departDate: IsoDateSchema,
    returnDate: IsoDateSchema,
    adults: z.number().int().min(1).max(9).default(2),
    searchLinkPath: z.string().trim().min(1).optional(),
    marker: z
      .string()
      .trim()
      .regex(
        MARKER_PATTERN,
        "marker must be 1–64 alphanumeric, '_' or '-' characters",
      ),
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
      .default(AVIASALES_PROGRAM_ID),
    mode: z.enum(["auto", "redirector", "direct"]).default("auto"),
  })
  .superRefine((input, ctx) => {
    if (input.originIata === input.destIata) {
      ctx.addIssue({
        code: "custom",
        path: ["destIata"],
        message: "originIata and destIata must differ",
      });
    }
    if (input.returnDate <= input.departDate) {
      ctx.addIssue({
        code: "custom",
        path: ["returnDate"],
        message: "returnDate must be after departDate",
      });
    }
    if (input.mode === "redirector" && !input.trs) {
      ctx.addIssue({
        code: "custom",
        path: ["trs"],
        message: "trs is required when mode is 'redirector'",
      });
    }
  });

export interface FlightSubIdParts {
  source?: string;
  campaign?: string;
  content?: string;
  placement?: string;
  originIata?: string;
  destIata?: string;
  weekendWindow?: WeekendWindow;
  custom?: string;
}

export interface BuildTravelpayoutsFlightLinkParams {
  originIata: string;
  destIata: string;
  departDate: string;
  returnDate: string;
  adults?: number;
  /** Optional relative `/search/...` path returned by Travelpayouts Data API v3. */
  searchLinkPath?: string;
  marker: string;
  /** Optional Travelpayouts project ID (`trs`). When set with `mode: "auto"`, wraps via `tp.media/r`. */
  trs?: string;
  /** Travelpayouts program ID for Aviasales (default `"4114"`). */
  programId?: string;
  /**
   * Link mode:
   * - `"auto"` (default): uses `tp.media/r` when `trs` is present, otherwise direct Aviasales URL with `marker`.
   * - `"redirector"`: requires `trs` and wraps via `https://tp.media/r`.
   * - `"direct"`: builds a direct `https://www.aviasales.com/search/...` URL with `marker`.
   */
  mode?: "auto" | "redirector" | "direct";
  /** Raw `sub_id` string or structured attribution parts; always sanitized to `[a-z0-9_]`. */
  subId?: string | FlightSubIdParts;
  /** Max sanitized `sub_id` length (default 128, capped at Travelpayouts' 4096 limit). */
  maxSubIdLength?: number;
}

export interface BuiltFlightAffiliateLink {
  url: string;
  targetSearchUrl: string;
  mode: "redirector" | "direct";
  marker: string;
  trs?: string;
  subId?: string;
}

// --- SubID Sanitization & Attribution Formatting ---

/**
 * Sanitizes an arbitrary attribution string to Travelpayouts' official SubID
 * alphabet (Latin alphanumeric + underscore), normalized to lowercase.
 * Strips diacritics, control characters, URL delimiters, and unsafe symbols.
 */
export function sanitizeSubId(
  raw: string | undefined | null,
  maxLength: number = DEFAULT_MAX_SUB_ID_LENGTH,
): string | undefined {
  if (!raw) {
    return undefined;
  }

  const safeLimit = Math.min(
    TRAVELPAYOUTS_MAX_SUB_ID_LENGTH,
    Math.max(1, Math.floor(maxLength)),
  );

  const asciiNormalized = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  const cleaned = asciiNormalized
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");

  if (!cleaned) {
    return undefined;
  }

  const truncated = cleaned.slice(0, safeLimit).replace(/_+$/g, "");
  return truncated.length > 0 ? truncated : undefined;
}

/**
 * Composes a deterministic, lowercase Travelpayouts-safe `sub_id` from
 * structured attribution metadata (UTM campaign params, UI placement, route,
 * and weekend window).
 */
export function buildFlightSubId(
  parts: FlightSubIdParts,
  maxLength: number = DEFAULT_MAX_SUB_ID_LENGTH,
): string | undefined {
  const rawSegments: Array<string | undefined> = [
    parts.source,
    parts.campaign,
    parts.content,
    parts.placement,
    parts.originIata && parts.destIata
      ? `${parts.originIata}_${parts.destIata}`
      : (parts.originIata ?? parts.destIata),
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

function resolveSubIdInput(
  subId: string | FlightSubIdParts | undefined,
  maxLength: number = DEFAULT_MAX_SUB_ID_LENGTH,
): string | undefined {
  if (!subId) {
    return undefined;
  }
  if (typeof subId === "string") {
    return sanitizeSubId(subId, maxLength);
  }
  return buildFlightSubId(subId, maxLength);
}

// --- Aviasales Search URL Construction ---

/**
 * Formats an ISO-8601 date (`YYYY-MM-DD`) into Aviasales' `DDMM` route token
 * (e.g. `"2027-01-15"` -> `"1501"`).
 */
export function formatAviasalesDateToken(isoDate: string): string {
  const valid = IsoDateSchema.parse(isoDate);
  const month = valid.slice(5, 7);
  const day = valid.slice(8, 10);
  return `${day}${month}`;
}

function sanitizeRelativeSearchPath(rawPath: string): string {
  const trimmed = rawPath.trim();
  if (
    !trimmed ||
    trimmed.includes("\\") ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) ||
    trimmed.startsWith("//")
  ) {
    throw new Error(
      "searchLinkPath must be a safe relative Aviasales '/search/...' path.",
    );
  }

  const normalized = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  const resolved = new URL(normalized, AVIASALES_SEARCH_HOST);
  if (resolved.origin !== AVIASALES_SEARCH_HOST) {
    throw new Error("searchLinkPath resolved outside aviasales.com.");
  }
  if (!resolved.pathname.startsWith("/search/")) {
    throw new Error("searchLinkPath must target an Aviasales '/search/' route.");
  }

  // Strip any pre-existing auth/affiliate params before applying our own.
  resolved.searchParams.delete("token");
  resolved.searchParams.delete("marker");
  resolved.searchParams.delete("sub_id");
  resolved.searchParams.set("currency", TRAVELPAYOUTS_FLIGHT_CURRENCY);

  return resolved.toString();
}

/**
 * Builds the canonical EUR Aviasales round-trip flight search URL using either
 * a validated upstream `searchLinkPath` or deterministic `ORIGIN+DDMM+DEST+DDMM+ADULTS`
 * route encoding.
 */
export function buildAviasalesSearchUrl(params: {
  originIata: string;
  destIata: string;
  departDate: string;
  returnDate: string;
  adults?: number;
  searchLinkPath?: string;
}): string {
  const originIata = NormalizedIataSchema.parse(params.originIata);
  const destIata = NormalizedIataSchema.parse(params.destIata);
  if (originIata === destIata) {
    throw new Error("originIata and destIata must differ.");
  }

  const departDate = IsoDateSchema.parse(params.departDate);
  const returnDate = IsoDateSchema.parse(params.returnDate);
  if (returnDate <= departDate) {
    throw new Error("returnDate must be after departDate.");
  }

  const adults = z.number().int().min(1).max(9).parse(params.adults ?? 2);

  if (params.searchLinkPath) {
    return sanitizeRelativeSearchPath(params.searchLinkPath);
  }

  const depToken = formatAviasalesDateToken(departDate);
  const retToken = formatAviasalesDateToken(returnDate);
  const searchCode = `${originIata}${depToken}${destIata}${retToken}${adults}`;

  const url = new URL(`/search/${searchCode}`, AVIASALES_SEARCH_HOST);
  url.searchParams.set("currency", TRAVELPAYOUTS_FLIGHT_CURRENCY);
  return url.toString();
}

// --- Partner Deep-Link Builders ---

/**
 * Builds a compliant Travelpayouts partner flight redirect URL with route,
 * dates, EUR currency, partner marker, optional project `trs`, and sanitized
 * `sub_id` attribution tracking.
 */
export function buildTravelpayoutsFlightLink(
  params: BuildTravelpayoutsFlightLinkParams,
): BuiltFlightAffiliateLink {
  const parsed = FlightLinkInputSchema.parse({
    originIata: params.originIata,
    destIata: params.destIata,
    departDate: params.departDate,
    returnDate: params.returnDate,
    adults: params.adults ?? 2,
    searchLinkPath: params.searchLinkPath,
    marker: params.marker,
    trs: params.trs,
    programId: params.programId ?? AVIASALES_PROGRAM_ID,
    mode: params.mode ?? "auto",
  });

  const subId = resolveSubIdInput(params.subId, params.maxSubIdLength);
  const targetSearchUrl = buildAviasalesSearchUrl({
    originIata: parsed.originIata,
    destIata: parsed.destIata,
    departDate: parsed.departDate,
    returnDate: parsed.returnDate,
    adults: parsed.adults,
    searchLinkPath: parsed.searchLinkPath,
  });

  const effectiveMode: "redirector" | "direct" =
    parsed.mode === "redirector" || (parsed.mode === "auto" && Boolean(parsed.trs))
      ? "redirector"
      : "direct";

  let finalUrl: string;

  if (effectiveMode === "redirector") {
    const redirectUrl = new URL(TRAVELPAYOUTS_REDIRECT_URL);
    redirectUrl.searchParams.set("marker", parsed.marker);
    redirectUrl.searchParams.set("trs", parsed.trs as string);
    redirectUrl.searchParams.set("p", parsed.programId);
    redirectUrl.searchParams.set("u", targetSearchUrl);
    if (subId) {
      redirectUrl.searchParams.set("sub_id", subId);
    }
    finalUrl = redirectUrl.toString();
  } else {
    const directUrl = new URL(targetSearchUrl);
    const markerValue = subId ? `${parsed.marker}.${subId}` : parsed.marker;
    directUrl.searchParams.set("marker", markerValue);
    finalUrl = directUrl.toString();
  }

  AffiliateUrlSchema.parse(finalUrl);

  return {
    url: finalUrl,
    targetSearchUrl,
    mode: effectiveMode,
    marker: parsed.marker,
    ...(parsed.trs ? { trs: parsed.trs } : {}),
    ...(subId ? { subId } : {}),
  };
}

/**
 * Convenience wrapper reading `TRAVELPAYOUTS_MARKER` (required) and
 * `TRAVELPAYOUTS_TRS` (optional) from validated server environment variables.
 */
export function buildTravelpayoutsFlightLinkFromEnv(
  params: Omit<BuildTravelpayoutsFlightLinkParams, "marker" | "trs">,
  rawEnv?: EnvInput,
): BuiltFlightAffiliateLink {
  const env = rawEnv ? parseServerEnv(rawEnv) : getServerEnv();
  const { TRAVELPAYOUTS_MARKER } = requireEnvKeys(
    ["TRAVELPAYOUTS_MARKER"],
    rawEnv,
  );

  return buildTravelpayoutsFlightLink({
    ...params,
    marker: TRAVELPAYOUTS_MARKER,
    trs: env.TRAVELPAYOUTS_TRS,
  });
}

/**
 * Safely attaches or replaces a sanitized `sub_id` on an existing stored
 * Travelpayouts (`tp.media/r`) or Aviasales (`aviasales.com`) affiliate URL
 * for click-time attribution in `/api/out/flight`. Rejects non-partner hosts.
 */
export function injectSubIdIntoFlightLink(
  existingAffiliateUrl: string,
  subIdInput: string | FlightSubIdParts | undefined,
  maxSubIdLength: number = DEFAULT_MAX_SUB_ID_LENGTH,
): { url: string; subId?: string } {
  let parsed: URL;
  try {
    parsed = new URL(existingAffiliateUrl.trim());
  } catch {
    throw new Error("Invalid flight affiliate URL.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("Flight affiliate URL must use https://.");
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_FLIGHT_PARTNER_HOSTS.has(host)) {
    throw new Error(
      `Refused to attach sub_id to untrusted flight host "${host}".`,
    );
  }

  const subId = resolveSubIdInput(subIdInput, maxSubIdLength);

  if (host === "tp.media") {
    if (parsed.pathname !== "/r") {
      throw new Error("Travelpayouts redirector URL must target '/r'.");
    }
    const nestedTarget = parsed.searchParams.get("u");
    if (nestedTarget) {
      let targetUrl: URL;
      try {
        targetUrl = new URL(nestedTarget);
      } catch {
        throw new Error("Travelpayouts redirector 'u' target URL is invalid.");
      }
      if (
        targetUrl.protocol !== "https:" ||
        !ALLOWED_FLIGHT_PARTNER_HOSTS.has(targetUrl.hostname.toLowerCase())
      ) {
        throw new Error(
          `Refused to redirect through tp.media to untrusted host "${targetUrl.hostname}".`,
        );
      }
    }
    if (subId) {
      parsed.searchParams.set("sub_id", subId);
    }
  } else if (subId) {
    const existingMarker = parsed.searchParams.get("marker")?.trim();
    if (existingMarker) {
      const baseMarker = existingMarker.split(".")[0] ?? existingMarker;
      if (!MARKER_PATTERN.test(baseMarker)) {
        throw new Error("Existing Aviasales marker parameter is invalid.");
      }
      parsed.searchParams.set("marker", `${baseMarker}.${subId}`);
    } else {
      parsed.searchParams.set("sub_id", subId);
    }
  }

  const finalUrl = parsed.toString();
  AffiliateUrlSchema.parse(finalUrl);
  return subId ? { url: finalUrl, subId } : { url: finalUrl };
}
