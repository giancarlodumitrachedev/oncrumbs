import { z } from "zod";
import {
  getHotelProviderEnv,
  getServerEnv,
  parseServerEnv,
  type EnvInput,
} from "@/lib/env";
import {
  createHttpClient,
  parseRetryAfterMs,
  type HttpClient,
  type HttpClientDefaults,
  type HttpRetryInfo,
  type QueryParams,
} from "@/lib/http";
import {
  getStayNights,
  GuestCountSchema,
  IsoDateSchema,
  type GuestCount,
} from "@/types/deal";

export const HOTEL_PROVIDERS = ["liteapi", "stayingapi"] as const;
export type HotelApiProvider = (typeof HOTEL_PROVIDERS)[number];

export const HOTEL_CURRENCY = "EUR" as const;

export const DEFAULT_LITEAPI_BASE_URL = "https://api.liteapi.travel/v3.0";
export const DEFAULT_STAYINGAPI_BASE_URL = "https://api.stayingapi.com";
export const DEFAULT_GUEST_NATIONALITY = "DE";
export const DEFAULT_SEARCH_RADIUS_METERS = 8_000;
export const DEFAULT_STAYINGAPI_JOB_POLL_INTERVAL_MS = 2_000;
export const DEFAULT_STAYINGAPI_MAX_JOB_POLL_INTERVAL_MS = 10_000;
export const DEFAULT_STAYINGAPI_MAX_JOB_POLLS = 15;

const MAX_STAY_NIGHTS = 30;
const STAYINGAPI_MAX_LIMIT = 40;
const LITEAPI_MAX_RATES_PER_HOTEL = 3;

export const LITEAPI_ENDPOINTS = {
  rates: "/hotels/rates",
  minRates: "/hotels/min-rates",
  hotels: "/data/hotels",
} as const;

export const STAYINGAPI_ENDPOINTS = {
  search: "/v1/search",
  price: "/v1/price",
  jobs: "/v1/jobs",
} as const;

export const STAYINGAPI_PLATFORMS = [
  "booking",
  "google",
  "airbnb",
  "vrbo",
] as const;
export type StayingApiPlatform = (typeof STAYINGAPI_PLATFORMS)[number];

export const STAYINGAPI_PROPERTY_TYPES = [
  "hotel",
  "apartment",
  "house",
  "villa",
  "cottage",
  "other",
] as const;
export type StayingApiPropertyType = (typeof STAYINGAPI_PROPERTY_TYPES)[number];

export const HOTEL_SEARCH_SORTS = [
  "recommended",
  "price_asc",
  "price_desc",
  "rating_desc",
] as const;
export type HotelSearchSort = (typeof HOTEL_SEARCH_SORTS)[number];

export type HotelProviderApiErrorCode =
  | "HOTEL_API_ERROR"
  | "HOTEL_CURRENCY_MISMATCH"
  | "HOTEL_INVALID_PARAMS"
  | "HOTEL_JOB_TIMEOUT";

/**
 * Structured error thrown when a hotel provider returns an API error envelope,
 * responds in a non-EUR currency, receives invalid caller parameters, or
 * exceeds async job polling bounds.
 */
export class HotelProviderApiError extends Error {
  readonly code: HotelProviderApiErrorCode;
  readonly provider: HotelApiProvider;
  readonly endpoint: string;
  readonly apiError?: string;
  readonly receivedCurrency?: string;
  readonly jobId?: string;
  readonly retryable: boolean;

  constructor(options: {
    code: HotelProviderApiErrorCode;
    provider: HotelApiProvider;
    endpoint: string;
    message: string;
    apiError?: string;
    receivedCurrency?: string;
    jobId?: string;
    retryable?: boolean;
    cause?: unknown;
  }) {
    super(
      options.message,
      options.cause !== undefined ? { cause: options.cause } : undefined,
    );
    this.name = "HotelProviderApiError";
    this.code = options.code;
    this.provider = options.provider;
    this.endpoint = options.endpoint;
    this.apiError = options.apiError;
    this.receivedCurrency = options.receivedCurrency;
    this.jobId = options.jobId;
    this.retryable = options.retryable ?? false;
    Object.setPrototypeOf(this, new.target.prototype);
  }

  toJSON(): {
    name: string;
    code: HotelProviderApiErrorCode;
    provider: HotelApiProvider;
    endpoint: string;
    message: string;
    apiError?: string;
    receivedCurrency?: string;
    jobId?: string;
    retryable: boolean;
  } {
    return {
      name: this.name,
      code: this.code,
      provider: this.provider,
      endpoint: this.endpoint,
      message: this.message,
      ...(this.apiError !== undefined ? { apiError: this.apiError } : {}),
      ...(this.receivedCurrency !== undefined
        ? { receivedCurrency: this.receivedCurrency }
        : {}),
      ...(this.jobId !== undefined ? { jobId: this.jobId } : {}),
      retryable: this.retryable,
    };
  }
}

export function isHotelProviderApiError(
  error: unknown,
): error is HotelProviderApiError {
  return error instanceof HotelProviderApiError;
}

// --- Country Name -> ISO-3166 Alpha-2 Lookup (EU launch scope + common aliases) ---

const EUROPEAN_COUNTRY_TO_ISO2: Readonly<Record<string, string>> = {
  albania: "AL",
  andorra: "AD",
  austria: "AT",
  belgium: "BE",
  "bosnia and herzegovina": "BA",
  bulgaria: "BG",
  croatia: "HR",
  cyprus: "CY",
  czechia: "CZ",
  "czech republic": "CZ",
  denmark: "DK",
  estonia: "EE",
  finland: "FI",
  france: "FR",
  germany: "DE",
  greece: "GR",
  hungary: "HU",
  iceland: "IS",
  ireland: "IE",
  italy: "IT",
  latvia: "LV",
  liechtenstein: "LI",
  lithuania: "LT",
  luxembourg: "LU",
  malta: "MT",
  moldova: "MD",
  monaco: "MC",
  montenegro: "ME",
  netherlands: "NL",
  "north macedonia": "MK",
  norway: "NO",
  poland: "PL",
  portugal: "PT",
  romania: "RO",
  "san marino": "SM",
  serbia: "RS",
  slovakia: "SK",
  slovenia: "SI",
  spain: "ES",
  sweden: "SE",
  switzerland: "CH",
  turkey: "TR",
  turkiye: "TR",
  uk: "GB",
  "united kingdom": "GB",
};

/**
 * Resolves either a 2-letter ISO-3166 alpha-2 code (e.g. `"PT"`, `"gb"`) or a
 * European country name (e.g. `"Portugal"`, `"Czechia"`) into uppercase ISO-2.
 */
export function resolveIsoCountryCode(
  countryOrCode: string | undefined,
): string | undefined {
  if (!countryOrCode) {
    return undefined;
  }
  const trimmed = countryOrCode.trim();
  if (!trimmed) {
    return undefined;
  }
  if (/^[a-zA-Z]{2}$/.test(trimmed)) {
    const upper = trimmed.toUpperCase();
    return upper === "UK" ? "GB" : upper;
  }
  return EUROPEAN_COUNTRY_TO_ISO2[trimmed.toLowerCase()];
}

// --- Shared Zod Helpers ---

const IsoCountryCodeSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toUpperCase() : value),
  z
    .string()
    .regex(/^[A-Z]{2}$/, "Country code must be a 2-letter ISO-3166 alpha-2 code")
    .transform((code) => (code === "UK" ? "GB" : code)),
);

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

const SafeHttpUrlSchema = z.preprocess((value) => {
  if (value === null || value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    return value;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}, z.string().optional());

const SafeJobIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .refine(
    (value) =>
      !value.includes("/") &&
      !value.includes("\\") &&
      !value.includes("..") &&
      !/[\r\n]/.test(value),
    "Invalid async job identifier",
  );

// --- Request Parameter Schemas ---

export const HotelRatesSearchParamsSchema = z
  .object({
    cityName: OptionalTrimmedStringSchema,
    country: OptionalTrimmedStringSchema,
    countryCode: IsoCountryCodeSchema.optional(),
    checkIn: IsoDateSchema,
    checkOut: IsoDateSchema,
    guests: GuestCountSchema.default(2),
    rooms: z.number().int().min(1).max(4).default(1),
    latitude: z.number().finite().min(-90).max(90).optional(),
    longitude: z.number().finite().min(-180).max(180).optional(),
    radiusMeters: z
      .number()
      .int()
      .min(500)
      .max(50_000)
      .default(DEFAULT_SEARCH_RADIUS_METERS),
    hotelIds: z
      .array(z.string().trim().min(1))
      .min(1)
      .max(100)
      .optional(),
    minRating: z.number().finite().min(0).max(10).optional(),
    minReviewCount: z.number().int().min(0).optional(),
    maxNightlyPriceEur: z.number().finite().positive().optional(),
    starRatings: z.array(z.number().int().min(1).max(5)).min(1).max(5).optional(),
    limit: z.number().int().min(1).max(100).default(30),
    guestNationality: IsoCountryCodeSchema.optional(),
    platforms: z
      .array(z.enum(STAYINGAPI_PLATFORMS))
      .min(1)
      .max(STAYINGAPI_PLATFORMS.length)
      .default(["booking"]),
    propertyTypes: z
      .array(z.enum(STAYINGAPI_PROPERTY_TYPES))
      .min(1)
      .max(STAYINGAPI_PROPERTY_TYPES.length)
      .default(["hotel"]),
    sort: z.enum(HOTEL_SEARCH_SORTS).default("recommended"),
  })
  .superRefine((params, ctx) => {
    const nights = getStayNights(params.checkIn, params.checkOut);
    if (nights <= 0) {
      ctx.addIssue({
        code: "custom",
        path: ["checkOut"],
        message: "checkOut must be after checkIn",
      });
    } else if (nights > MAX_STAY_NIGHTS) {
      ctx.addIssue({
        code: "custom",
        path: ["checkOut"],
        message: `Stay duration cannot exceed ${MAX_STAY_NIGHTS} nights`,
      });
    }

    const hasLat = params.latitude !== undefined;
    const hasLng = params.longitude !== undefined;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: "custom",
        path: [hasLat ? "longitude" : "latitude"],
        message: "latitude and longitude must be provided together",
      });
    }

    const hasCoordinates = hasLat && hasLng;
    const hasHotelIds = Boolean(params.hotelIds && params.hotelIds.length > 0);
    if (!params.cityName && !hasCoordinates && !hasHotelIds) {
      ctx.addIssue({
        code: "custom",
        path: ["cityName"],
        message:
          "Provide cityName, latitude/longitude coordinates, or hotelIds",
      });
    }
  });

export type HotelRatesSearchParams = z.input<typeof HotelRatesSearchParamsSchema>;
type ParsedHotelRatesSearchParams = z.output<typeof HotelRatesSearchParamsSchema>;

export const HotelLivePriceParamsSchema = z
  .object({
    hotelId: z.string().trim().min(1, "hotelId is required"),
    checkIn: IsoDateSchema,
    checkOut: IsoDateSchema,
    guests: GuestCountSchema.default(2),
    platform: z.enum(STAYINGAPI_PLATFORMS).default("booking"),
    country: OptionalTrimmedStringSchema,
    countryCode: IsoCountryCodeSchema.optional(),
    guestNationality: IsoCountryCodeSchema.optional(),
  })
  .superRefine((params, ctx) => {
    const nights = getStayNights(params.checkIn, params.checkOut);
    if (nights <= 0) {
      ctx.addIssue({
        code: "custom",
        path: ["checkOut"],
        message: "checkOut must be after checkIn",
      });
    } else if (nights > MAX_STAY_NIGHTS) {
      ctx.addIssue({
        code: "custom",
        path: ["checkOut"],
        message: `Stay duration cannot exceed ${MAX_STAY_NIGHTS} nights`,
      });
    }
  });

export type HotelLivePriceParams = z.input<typeof HotelLivePriceParamsSchema>;
type ParsedHotelLivePriceParams = z.output<typeof HotelLivePriceParamsSchema>;

// --- LiteAPI v3.0 Wire Response Zod Schemas ---

const LiteApiErrorEnvelopeSchema = z.object({
  error: z.object({
    code: z.union([z.number(), z.string()]).optional(),
    description: z.string().optional(),
    message: z.string().optional(),
  }),
});

const LiteApiMoneyAmountSchema = z.object({
  amount: z.number().finite().nonnegative(),
  currency: z.string().trim().min(1),
});

const LiteApiTaxOrFeeSchema = z.object({
  included: z.boolean().optional(),
  description: z.string().optional(),
  amount: z.number().finite().nonnegative().optional(),
  currency: z.string().trim().min(1).optional(),
});

const LiteApiPerkWireSchema = z.union([
  z.string().trim().min(1),
  z.object({
    name: OptionalTrimmedStringSchema,
    description: OptionalTrimmedStringSchema,
  }),
]);

export const LiteApiRateWireSchema = z.object({
  rateId: OptionalTrimmedStringSchema,
  name: OptionalTrimmedStringSchema,
  boardType: OptionalTrimmedStringSchema,
  boardName: OptionalTrimmedStringSchema,
  retailRate: z.object({
    total: z.array(LiteApiMoneyAmountSchema).min(1),
    taxesAndFees: z.array(LiteApiTaxOrFeeSchema).optional(),
  }),
  cancellationPolicies: z
    .object({
      refundableTag: OptionalTrimmedStringSchema,
    })
    .optional(),
  perks: z.array(LiteApiPerkWireSchema).optional(),
  adultCount: z.number().int().positive().optional(),
});

export const LiteApiRoomTypeWireSchema = z.object({
  offerId: OptionalTrimmedStringSchema,
  roomName: OptionalTrimmedStringSchema,
  name: OptionalTrimmedStringSchema,
  offerRetailRate: LiteApiMoneyAmountSchema.optional(),
  rates: z.array(LiteApiRateWireSchema).default([]),
});

export const LiteApiHotelRateEntryWireSchema = z.object({
  hotelId: z.string().trim().min(1),
  name: OptionalTrimmedStringSchema,
  hotelName: OptionalTrimmedStringSchema,
  roomTypes: z.array(LiteApiRoomTypeWireSchema).default([]),
});

const LiteApiFacilityWireSchema = z.union([
  z.string().trim().min(1),
  z.object({
    name: OptionalTrimmedStringSchema,
  }),
]);

export const LiteApiHotelMetadataWireSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  stars: z.number().finite().min(0).max(5).nullable().optional(),
  starRating: z.number().finite().min(0).max(5).nullable().optional(),
  rating: z.number().finite().min(0).max(10).nullable().optional(),
  reviewCount: z.number().int().nonnegative().nullable().optional(),
  reviewsCount: z.number().int().nonnegative().nullable().optional(),
  latitude: z.number().finite().min(-90).max(90).nullable().optional(),
  longitude: z.number().finite().min(-180).max(180).nullable().optional(),
  city: OptionalTrimmedStringSchema,
  country: OptionalTrimmedStringSchema,
  address: OptionalTrimmedStringSchema,
  main_photo: SafeHttpUrlSchema,
  mainPhoto: SafeHttpUrlSchema,
  facilities: z.array(LiteApiFacilityWireSchema).nullable().optional(),
  amenities: z.array(LiteApiFacilityWireSchema).nullable().optional(),
});

export type LiteApiHotelMetadataWire = z.infer<
  typeof LiteApiHotelMetadataWireSchema
>;

export const LiteApiRatesResponseSchema = z.union([
  LiteApiErrorEnvelopeSchema,
  z.object({
    data: z.array(LiteApiHotelRateEntryWireSchema),
    hotels: z.array(LiteApiHotelMetadataWireSchema).optional(),
  }),
]);

// --- StayingAPI v1 Wire Response Zod Schemas ---

const StayingApiErrorObjectSchema = z.object({
  type: z.string().optional(),
  code: z.string().optional(),
  message: z.string().optional(),
  retryable: z.boolean().optional(),
});

const StayingApiErrorEnvelopeSchema = z.object({
  error: StayingApiErrorObjectSchema,
});

const StayingApiMetaSchema = z.object({
  requestId: OptionalTrimmedStringSchema,
  platforms: z.array(z.string()).optional(),
  cached: z.boolean().optional(),
  partial: z.boolean().optional(),
  creditsCharged: z.number().finite().nonnegative().optional(),
  currency: OptionalTrimmedStringSchema,
  warnings: z
    .array(z.union([z.string(), z.record(z.string(), z.unknown())]))
    .optional(),
});

const StayingApiFeesWireSchema = z
  .object({
    cleaning: z.number().finite().nonnegative().nullable().optional(),
    service: z.number().finite().nonnegative().nullable().optional(),
    taxes: z.number().finite().nonnegative().nullable().optional(),
  })
  .nullable()
  .optional();

export const StayingApiEmbeddedPriceWireSchema = z.object({
  currency: z.string().trim().min(1),
  nightlyPrice: z.number().finite().nonnegative().optional(),
  totalPrice: z.number().finite().nonnegative(),
  nights: z.number().int().positive().optional(),
  priceBasis: OptionalTrimmedStringSchema,
  fees: StayingApiFeesWireSchema,
});

export const StayingApiPriceDataWireSchema =
  StayingApiEmbeddedPriceWireSchema.extend({
    platform: z.string().trim().min(1),
    listingId: z.string().trim().min(1),
    source: OptionalTrimmedStringSchema,
    url: SafeHttpUrlSchema,
  });

export const StayingApiPropertyWireSchema = z.object({
  id: z.string().trim().min(1),
  platform: z.string().trim().min(1),
  platformListingId: z.string().trim().min(1),
  url: SafeHttpUrlSchema,
  name: z.string().trim().min(1),
  propertyType: OptionalTrimmedStringSchema,
  location: z
    .object({
      lat: z.number().finite().min(-90).max(90).nullable().optional(),
      lng: z.number().finite().min(-180).max(180).nullable().optional(),
      city: OptionalTrimmedStringSchema,
      region: OptionalTrimmedStringSchema,
      country: OptionalTrimmedStringSchema,
    })
    .nullable()
    .optional(),
  starRating: z.number().finite().min(0).max(5).nullable().optional(),
  guestRating: z.number().finite().min(0).max(10).nullable().optional(),
  ratingScale: z.number().finite().positive().nullable().optional(),
  reviewCount: z.number().int().nonnegative().nullable().optional(),
  amenities: z.array(z.string()).nullable().optional(),
  images: z.array(z.string()).nullable().optional(),
  price: StayingApiEmbeddedPriceWireSchema.nullable().optional(),
});

export type StayingApiPropertyWire = z.infer<
  typeof StayingApiPropertyWireSchema
>;

const StayingApiJobPendingDataSchema = z.object({
  jobId: SafeJobIdSchema,
  status: z.enum(["pending", "running"]),
  pollUrl: OptionalTrimmedStringSchema,
  estimatedSeconds: z.number().finite().nonnegative().optional(),
});

const StayingApiJobFailedDataSchema = z.object({
  jobId: SafeJobIdSchema,
  status: z.literal("failed"),
  error: StayingApiErrorObjectSchema,
});

export const StayingApiSearchResponseSchema = z.union([
  StayingApiErrorEnvelopeSchema,
  z.object({
    data: z.array(StayingApiPropertyWireSchema),
    meta: StayingApiMetaSchema.optional(),
  }),
  z.object({
    data: StayingApiJobPendingDataSchema,
    meta: StayingApiMetaSchema.optional(),
  }),
]);

export const StayingApiPriceResponseSchema = z.union([
  StayingApiErrorEnvelopeSchema,
  z.object({
    data: StayingApiPriceDataWireSchema,
    meta: StayingApiMetaSchema.optional(),
  }),
  z.object({
    data: StayingApiJobPendingDataSchema,
    meta: StayingApiMetaSchema.optional(),
  }),
]);

function createStayingApiJobPollResponseSchema<TResult extends z.ZodType>(
  resultSchema: TResult,
) {
  return z.union([
    StayingApiErrorEnvelopeSchema,
    z.object({
      data: z.discriminatedUnion("status", [
        z.object({
          jobId: SafeJobIdSchema,
          status: z.literal("pending"),
          pollUrl: OptionalTrimmedStringSchema,
          estimatedSeconds: z.number().finite().nonnegative().optional(),
        }),
        z.object({
          jobId: SafeJobIdSchema,
          status: z.literal("running"),
          pollUrl: OptionalTrimmedStringSchema,
          estimatedSeconds: z.number().finite().nonnegative().optional(),
        }),
        z.object({
          jobId: SafeJobIdSchema,
          status: z.literal("completed"),
          result: resultSchema,
        }),
        StayingApiJobFailedDataSchema,
      ]),
      meta: StayingApiMetaSchema.optional(),
    }),
  ]);
}

const StayingApiSearchJobPollResponseSchema =
  createStayingApiJobPollResponseSchema(z.array(StayingApiPropertyWireSchema));

const StayingApiPriceJobPollResponseSchema =
  createStayingApiJobPollResponseSchema(StayingApiPriceDataWireSchema);

// --- Clean Unified Adapter Output Types ---

export interface HotelRateRecord {
  provider: HotelApiProvider;
  providerHotelId: string;
  name: string;
  partnerName: string;
  platform?: string;
  stars?: number;
  rating?: number;
  reviewCount?: number;
  latitude?: number;
  longitude?: number;
  city?: string;
  countryCode?: string;
  address?: string;
  imageUrl?: string;
  sourceUrl?: string;
  priceTotalEur: number;
  pricePerNightEur: number;
  nights: number;
  taxesIncluded?: boolean;
  boardName?: string;
  freeCancellation?: boolean;
  amenities: readonly string[];
  roomName?: string;
  offerId?: string;
}

export interface HotelProviderCallMetadata {
  provider: HotelApiProvider;
  currency: typeof HOTEL_CURRENCY;
  endpoint: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  guests: GuestCount;
  attempts: number;
  elapsedMs: number;
  fetchedAt: string;
}

export interface HotelRatesSearchResult extends HotelProviderCallMetadata {
  hotels: HotelRateRecord[];
  partial?: boolean;
  creditsCharged?: number;
  warnings?: readonly string[];
}

export interface HotelLivePriceQuote extends HotelProviderCallMetadata {
  providerHotelId: string;
  partnerName: string;
  platform?: string;
  available: boolean;
  priceTotalEur?: number;
  pricePerNightEur?: number;
  taxesIncluded?: boolean;
  boardName?: string;
  freeCancellation?: boolean;
  sourceUrl?: string;
  offerId?: string;
}

export interface HotelProviderCallOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  maxRetries?: number;
}

export interface HotelProviderClientConfig {
  provider: HotelApiProvider;
  apiKey: string;
  baseUrl?: string;
  defaultGuestNationality?: string;
  defaultPlatforms?: readonly StayingApiPlatform[];
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  maxRetryDelayMs?: number;
  jobPollIntervalMs?: number;
  maxJobPollIntervalMs?: number;
  maxJobPolls?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  random?: () => number;
  now?: () => number;
  onRetry?: (info: HttpRetryInfo) => void;
}

export interface HotelProviderClient {
  readonly provider: HotelApiProvider;
  searchRates(
    params: HotelRatesSearchParams,
    options?: HotelProviderCallOptions,
  ): Promise<HotelRatesSearchResult>;
  getLivePrice(
    params: HotelLivePriceParams,
    options?: HotelProviderCallOptions,
  ): Promise<HotelLivePriceQuote>;
}

// --- Pure Formatting & Validation Helpers ---

function roundEur(amount: number): number {
  return Math.round(amount * 100) / 100;
}

function roundRating(value: number): number {
  return Math.round(value * 10) / 10;
}

function normalizeStars(raw: number | null | undefined): number | undefined {
  if (raw === null || raw === undefined || !Number.isFinite(raw) || raw <= 0) {
    return undefined;
  }
  return Math.min(5, Math.max(1, Math.round(raw)));
}

function normalizeGuestRating(
  rawRating: number | null | undefined,
  ratingScale?: number | null,
): number | undefined {
  if (
    rawRating === null ||
    rawRating === undefined ||
    !Number.isFinite(rawRating) ||
    rawRating <= 0
  ) {
    return undefined;
  }
  const scaled =
    ratingScale === 5 && rawRating <= 5 ? rawRating * 2 : rawRating;
  return roundRating(Math.min(10, Math.max(0, scaled)));
}

function normalizePartnerName(platform: string): string {
  switch (platform.trim().toLowerCase()) {
    case "booking":
      return "Booking.com";
    case "google":
      return "Google Hotels";
    case "airbnb":
      return "Airbnb";
    case "vrbo":
      return "Vrbo";
    default: {
      const cleaned = platform.trim();
      return cleaned
        ? `${cleaned[0].toUpperCase()}${cleaned.slice(1)}`
        : "StayingAPI";
    }
  }
}

function normalizeBoardName(
  boardName: string | undefined,
  boardType: string | undefined,
): string | undefined {
  if (boardName && boardName.trim().length > 0) {
    return boardName.trim();
  }
  if (!boardType) {
    return undefined;
  }
  switch (boardType.trim().toUpperCase()) {
    case "RO":
    case "ROOM_ONLY":
      return "Room only";
    case "BB":
    case "BI":
    case "BED_AND_BREAKFAST":
    case "BREAKFAST_INCLUDED":
      return "Breakfast included";
    case "HB":
    case "HALF_BOARD":
      return "Half board";
    case "FB":
    case "FULL_BOARD":
      return "Full board";
    case "AI":
    case "ALL_INCLUSIVE":
      return "All inclusive";
    default:
      return boardType.trim();
  }
}

function parseFreeCancellation(
  refundableTag: string | undefined,
): boolean | undefined {
  if (!refundableTag) {
    return undefined;
  }
  const normalized = refundableTag.trim().toUpperCase();
  if (
    normalized === "RFN" ||
    normalized === "REFUNDABLE" ||
    normalized === "FREE_CANCELLATION"
  ) {
    return true;
  }
  if (
    normalized === "NRFN" ||
    normalized === "NON_REFUNDABLE" ||
    normalized === "NONREFUNDABLE"
  ) {
    return false;
  }
  return undefined;
}

function assertEurCurrency(
  rawCurrency: string | undefined,
  provider: HotelApiProvider,
  endpoint: string,
): void {
  if (rawCurrency === undefined) {
    return;
  }
  const normalized = rawCurrency.trim().toUpperCase();
  if (normalized !== HOTEL_CURRENCY) {
    throw new HotelProviderApiError({
      code: "HOTEL_CURRENCY_MISMATCH",
      provider,
      endpoint,
      receivedCurrency: normalized,
      message: `${provider} ${endpoint} returned currency "${normalized}" instead of "${HOTEL_CURRENCY}".`,
    });
  }
}

function parseParamsOrThrow<TOutput>(
  schema: z.ZodType<TOutput>,
  input: unknown,
  provider: HotelApiProvider,
  endpoint: string,
): TOutput {
  const result = schema.safeParse(input);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => {
        const path =
          issue.path.length > 0 ? issue.path.map(String).join(".") : "params";
        return `${path}: ${issue.message}`;
      })
      .join("; ");
    throw new HotelProviderApiError({
      code: "HOTEL_INVALID_PARAMS",
      provider,
      endpoint,
      message: `Invalid ${provider} query parameters for ${endpoint}: ${details}`,
      cause: result.error,
    });
  }
  return result.data;
}

function extractFirstSafeHttpUrl(
  values: readonly string[] | null | undefined,
): string | undefined {
  if (!values) {
    return undefined;
  }
  for (const raw of values) {
    const parsed = SafeHttpUrlSchema.safeParse(raw);
    if (parsed.success && parsed.data) {
      return parsed.data;
    }
  }
  return undefined;
}

function collectUniqueStrings(items: Iterable<string | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    if (!raw) {
      continue;
    }
    const trimmed = raw.trim();
    if (!trimmed) {
      continue;
    }
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

function extractLiteApiAmenities(
  metadata: LiteApiHotelMetadataWire | undefined,
  ratePerks:
    | ReadonlyArray<string | { name?: string; description?: string }>
    | undefined,
): string[] {
  const raw: Array<string | undefined> = [];

  for (const list of [metadata?.facilities, metadata?.amenities]) {
    if (!list) {
      continue;
    }
    for (const entry of list) {
      raw.push(typeof entry === "string" ? entry : entry.name);
    }
  }

  if (ratePerks) {
    for (const perk of ratePerks) {
      raw.push(typeof perk === "string" ? perk : (perk.name ?? perk.description));
    }
  }

  return collectUniqueStrings(raw);
}

interface SelectedLiteApiOffer {
  priceTotalEur: number;
  taxesIncluded?: boolean;
  boardName?: string;
  freeCancellation?: boolean;
  roomName?: string;
  offerId?: string;
  perks?: ReadonlyArray<string | { name?: string; description?: string }>;
}

function selectBestLiteApiOffer(
  roomTypes: readonly z.infer<typeof LiteApiRoomTypeWireSchema>[],
  endpoint: string,
): SelectedLiteApiOffer | null {
  let best: SelectedLiteApiOffer | null = null;

  for (const roomType of roomTypes) {
    const roomName = roomType.roomName ?? roomType.name;

    if (roomType.rates.length === 0 && roomType.offerRetailRate) {
      assertEurCurrency(roomType.offerRetailRate.currency, "liteapi", endpoint);
      const amount = roomType.offerRetailRate.amount;
      if (amount > 0 && (!best || amount < best.priceTotalEur)) {
        best = {
          priceTotalEur: roundEur(amount),
          roomName,
          offerId: roomType.offerId,
        };
      }
      continue;
    }

    for (const rate of roomType.rates) {
      const totalMoney = rate.retailRate.total[0];
      assertEurCurrency(totalMoney.currency, "liteapi", endpoint);

      const totalAmount = roundEur(totalMoney.amount);
      if (totalAmount <= 0) {
        continue;
      }

      const taxesAndFees = rate.retailRate.taxesAndFees;
      const taxesIncluded =
        taxesAndFees && taxesAndFees.length > 0
          ? taxesAndFees.every((tax) => tax.included !== false)
          : undefined;
      const boardName = normalizeBoardName(rate.boardName, rate.boardType);
      const freeCancellation = parseFreeCancellation(
        rate.cancellationPolicies?.refundableTag,
      );

      const candidate: SelectedLiteApiOffer = {
        priceTotalEur: totalAmount,
        taxesIncluded,
        boardName,
        freeCancellation,
        roomName: roomName ?? rate.name,
        offerId: roomType.offerId ?? rate.rateId,
        perks: rate.perks,
      };

      if (!best) {
        best = candidate;
        continue;
      }

      if (candidate.priceTotalEur < best.priceTotalEur) {
        best = candidate;
        continue;
      }

      if (candidate.priceTotalEur === best.priceTotalEur) {
        const candidateScore =
          (candidate.freeCancellation ? 2 : 0) +
          (candidate.boardName?.toLowerCase().includes("breakfast") ? 1 : 0);
        const bestScore =
          (best.freeCancellation ? 2 : 0) +
          (best.boardName?.toLowerCase().includes("breakfast") ? 1 : 0);
        if (candidateScore > bestScore) {
          best = candidate;
        }
      }
    }
  }

  return best;
}

function defaultSleepWithAbort(
  ms: number,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(signal.reason ?? new Error("Aborted"));
  }
  if (ms <= 0) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new Error("Aborted"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function extractWarnings(
  rawWarnings:
    | ReadonlyArray<string | Record<string, unknown>>
    | undefined,
): string[] | undefined {
  if (!rawWarnings || rawWarnings.length === 0) {
    return undefined;
  }
  const normalized = rawWarnings
    .map((warning) => {
      if (typeof warning === "string") {
        return warning.trim();
      }
      const code = typeof warning.code === "string" ? warning.code : undefined;
      const message =
        typeof warning.message === "string" ? warning.message : undefined;
      return [code, message].filter(Boolean).join(": ");
    })
    .filter((entry) => entry.length > 0);
  return normalized.length > 0 ? normalized : undefined;
}

// --- LiteAPI Adapter Implementation ---

function createLiteApiClient(
  http: HttpClient,
  options: {
    defaultGuestNationality: string;
    now: () => number;
  },
): HotelProviderClient {
  return {
    provider: "liteapi",

    async searchRates(
      rawParams: HotelRatesSearchParams,
      callOptions?: HotelProviderCallOptions,
    ): Promise<HotelRatesSearchResult> {
      const endpoint = LITEAPI_ENDPOINTS.rates;
      const params = parseParamsOrThrow(
        HotelRatesSearchParamsSchema,
        rawParams,
        "liteapi",
        endpoint,
      );

      const nights = getStayNights(params.checkIn, params.checkOut);
      const resolvedCountryCode =
        params.countryCode ?? resolveIsoCountryCode(params.country);
      const hasCoordinates =
        params.latitude !== undefined && params.longitude !== undefined;
      const hasHotelIds = Boolean(params.hotelIds && params.hotelIds.length > 0);

      if (!hasCoordinates && !hasHotelIds && !resolvedCountryCode) {
        throw new HotelProviderApiError({
          code: "HOTEL_INVALID_PARAMS",
          provider: "liteapi",
          endpoint,
          message:
            "LiteAPI cityName searches require countryCode (or a recognized country name) when latitude/longitude or hotelIds are omitted.",
        });
      }

      const occupancies = Array.from({ length: params.rooms }, () => ({
        adults: params.guests,
      }));

      const requestBody: Record<string, unknown> = {
        checkin: params.checkIn,
        checkout: params.checkOut,
        currency: HOTEL_CURRENCY,
        guestNationality:
          params.guestNationality ?? options.defaultGuestNationality,
        occupancies,
        includeHotelData: true,
        maxRatesPerHotel: LITEAPI_MAX_RATES_PER_HOTEL,
        limit: params.limit,
      };

      if (hasHotelIds) {
        requestBody.hotelIds = params.hotelIds;
      } else if (hasCoordinates) {
        requestBody.latitude = params.latitude;
        requestBody.longitude = params.longitude;
        requestBody.radius = params.radiusMeters;
      } else if (params.cityName && resolvedCountryCode) {
        requestBody.cityName = params.cityName;
        requestBody.countryCode = resolvedCountryCode;
      }

      if (params.minRating !== undefined) {
        requestBody.minRating = params.minRating;
      }
      if (params.minReviewCount !== undefined) {
        requestBody.minReviewsCount = params.minReviewCount;
      }
      if (params.starRatings !== undefined) {
        requestBody.starRating = params.starRatings;
      }

      const response = await http.postJson(endpoint, requestBody, {
        schema: LiteApiRatesResponseSchema,
        retryNonIdempotent: true,
        signal: callOptions?.signal,
        timeoutMs: callOptions?.timeoutMs,
        maxRetries: callOptions?.maxRetries,
      });

      if ("error" in response.data) {
        const apiError =
          response.data.error.description?.trim() ||
          response.data.error.message?.trim() ||
          (response.data.error.code !== undefined
            ? `Error ${response.data.error.code}`
            : "Unknown LiteAPI error");
        throw new HotelProviderApiError({
          code: "HOTEL_API_ERROR",
          provider: "liteapi",
          endpoint,
          apiError,
          message: `LiteAPI ${endpoint} returned an error: ${apiError}`,
        });
      }

      const metadataById = new Map<string, LiteApiHotelMetadataWire>();
      for (const hotelMeta of response.data.hotels ?? []) {
        metadataById.set(hotelMeta.id, hotelMeta);
      }

      const hotels: HotelRateRecord[] = [];
      for (const entry of response.data.data) {
        const selectedOffer = selectBestLiteApiOffer(entry.roomTypes, endpoint);
        if (!selectedOffer) {
          continue;
        }

        const meta = metadataById.get(entry.hotelId);
        const name = meta?.name ?? entry.name ?? entry.hotelName;
        if (!name) {
          continue;
        }

        const pricePerNightEur = roundEur(selectedOffer.priceTotalEur / nights);
        if (
          params.maxNightlyPriceEur !== undefined &&
          pricePerNightEur > params.maxNightlyPriceEur
        ) {
          continue;
        }

        const stars = normalizeStars(meta?.starRating ?? meta?.stars);
        const rating = normalizeGuestRating(meta?.rating);
        const reviewCount = meta?.reviewCount ?? meta?.reviewsCount ?? undefined;
        const countryCode =
          resolveIsoCountryCode(meta?.country) ?? resolvedCountryCode;

        hotels.push({
          provider: "liteapi",
          providerHotelId: entry.hotelId,
          name,
          partnerName: "LiteAPI",
          ...(stars !== undefined ? { stars } : {}),
          ...(rating !== undefined ? { rating } : {}),
          ...(reviewCount !== undefined ? { reviewCount } : {}),
          ...(meta?.latitude !== null && meta?.latitude !== undefined
            ? { latitude: meta.latitude }
            : {}),
          ...(meta?.longitude !== null && meta?.longitude !== undefined
            ? { longitude: meta.longitude }
            : {}),
          ...(meta?.city ? { city: meta.city } : params.cityName ? { city: params.cityName } : {}),
          ...(countryCode ? { countryCode } : {}),
          ...(meta?.address ? { address: meta.address } : {}),
          ...(meta?.main_photo ?? meta?.mainPhoto
            ? { imageUrl: meta?.main_photo ?? meta?.mainPhoto }
            : {}),
          priceTotalEur: selectedOffer.priceTotalEur,
          pricePerNightEur,
          nights,
          ...(selectedOffer.taxesIncluded !== undefined
            ? { taxesIncluded: selectedOffer.taxesIncluded }
            : {}),
          ...(selectedOffer.boardName
            ? { boardName: selectedOffer.boardName }
            : {}),
          ...(selectedOffer.freeCancellation !== undefined
            ? { freeCancellation: selectedOffer.freeCancellation }
            : {}),
          amenities: extractLiteApiAmenities(meta, selectedOffer.perks),
          ...(selectedOffer.roomName ? { roomName: selectedOffer.roomName } : {}),
          ...(selectedOffer.offerId ? { offerId: selectedOffer.offerId } : {}),
        });
      }

      return {
        provider: "liteapi",
        currency: HOTEL_CURRENCY,
        endpoint,
        checkIn: params.checkIn,
        checkOut: params.checkOut,
        nights,
        guests: params.guests,
        hotels,
        attempts: response.attempts,
        elapsedMs: response.elapsedMs,
        fetchedAt: new Date(options.now()).toISOString(),
      };
    },

    async getLivePrice(
      rawParams: HotelLivePriceParams,
      callOptions?: HotelProviderCallOptions,
    ): Promise<HotelLivePriceQuote> {
      const endpoint = LITEAPI_ENDPOINTS.rates;
      const params = parseParamsOrThrow(
        HotelLivePriceParamsSchema,
        rawParams,
        "liteapi",
        endpoint,
      );
      const nights = getStayNights(params.checkIn, params.checkOut);

      const response = await http.postJson(
        endpoint,
        {
          checkin: params.checkIn,
          checkout: params.checkOut,
          currency: HOTEL_CURRENCY,
          guestNationality:
            params.guestNationality ?? options.defaultGuestNationality,
          hotelIds: [params.hotelId],
          occupancies: [{ adults: params.guests }],
          maxRatesPerHotel: LITEAPI_MAX_RATES_PER_HOTEL,
        },
        {
          schema: LiteApiRatesResponseSchema,
          retryNonIdempotent: true,
          signal: callOptions?.signal,
          timeoutMs: callOptions?.timeoutMs,
          maxRetries: callOptions?.maxRetries,
        },
      );

      if ("error" in response.data) {
        const apiError =
          response.data.error.description?.trim() ||
          response.data.error.message?.trim() ||
          (response.data.error.code !== undefined
            ? `Error ${response.data.error.code}`
            : "Unknown LiteAPI error");
        throw new HotelProviderApiError({
          code: "HOTEL_API_ERROR",
          provider: "liteapi",
          endpoint,
          apiError,
          message: `LiteAPI ${endpoint} returned an error: ${apiError}`,
        });
      }

      const matchingHotel = response.data.data.find(
        (entry) => entry.hotelId === params.hotelId,
      );
      const selectedOffer = matchingHotel
        ? selectBestLiteApiOffer(matchingHotel.roomTypes, endpoint)
        : null;

      return {
        provider: "liteapi",
        providerHotelId: params.hotelId,
        partnerName: "LiteAPI",
        currency: HOTEL_CURRENCY,
        endpoint,
        checkIn: params.checkIn,
        checkOut: params.checkOut,
        nights,
        guests: params.guests,
        available: selectedOffer !== null,
        ...(selectedOffer
          ? {
              priceTotalEur: selectedOffer.priceTotalEur,
              pricePerNightEur: roundEur(selectedOffer.priceTotalEur / nights),
              ...(selectedOffer.taxesIncluded !== undefined
                ? { taxesIncluded: selectedOffer.taxesIncluded }
                : {}),
              ...(selectedOffer.boardName
                ? { boardName: selectedOffer.boardName }
                : {}),
              ...(selectedOffer.freeCancellation !== undefined
                ? { freeCancellation: selectedOffer.freeCancellation }
                : {}),
              ...(selectedOffer.offerId ? { offerId: selectedOffer.offerId } : {}),
            }
          : {}),
        attempts: response.attempts,
        elapsedMs: response.elapsedMs,
        fetchedAt: new Date(options.now()).toISOString(),
      };
    },
  };
}

// --- StayingAPI v1 Adapter Implementation ---

function buildStayingApiLocation(params: ParsedHotelRatesSearchParams): string {
  const city = params.cityName!.trim();
  if (params.country) {
    return `${city}, ${params.country}`;
  }
  if (params.countryCode) {
    return `${city}, ${params.countryCode}`;
  }
  return city;
}

function mapStayingApiProperty(
  property: StayingApiPropertyWire,
  nights: number,
  endpoint: string,
): HotelRateRecord | null {
  if (!property.price) {
    return null;
  }

  assertEurCurrency(property.price.currency, "stayingapi", endpoint);

  const totalPrice = roundEur(property.price.totalPrice);
  if (totalPrice <= 0) {
    return null;
  }

  const effectiveNights = property.price.nights ?? nights;
  const pricePerNightEur =
    property.price.nightlyPrice !== undefined && property.price.nightlyPrice > 0
      ? roundEur(property.price.nightlyPrice)
      : roundEur(totalPrice / effectiveNights);

  const stars = normalizeStars(property.starRating);
  const rating = normalizeGuestRating(
    property.guestRating,
    property.ratingScale,
  );
  const reviewCount = property.reviewCount ?? undefined;
  const countryCode = resolveIsoCountryCode(property.location?.country);
  const imageUrl = extractFirstSafeHttpUrl(property.images);
  const platform = property.platform.trim().toLowerCase();

  return {
    provider: "stayingapi",
    providerHotelId: property.platformListingId,
    name: property.name,
    partnerName: normalizePartnerName(platform),
    platform,
    ...(stars !== undefined ? { stars } : {}),
    ...(rating !== undefined ? { rating } : {}),
    ...(reviewCount !== undefined ? { reviewCount } : {}),
    ...(property.location?.lat !== null && property.location?.lat !== undefined
      ? { latitude: property.location.lat }
      : {}),
    ...(property.location?.lng !== null && property.location?.lng !== undefined
      ? { longitude: property.location.lng }
      : {}),
    ...(property.location?.city ? { city: property.location.city } : {}),
    ...(countryCode ? { countryCode } : {}),
    ...(imageUrl ? { imageUrl } : {}),
    ...(property.url ? { sourceUrl: property.url } : {}),
    priceTotalEur: totalPrice,
    pricePerNightEur,
    nights: effectiveNights,
    amenities: collectUniqueStrings(property.amenities ?? []),
  };
}

interface StayingApiPollConfig {
  pollIntervalMs: number;
  maxPollIntervalMs: number;
  maxPolls: number;
  sleep: (ms: number, signal?: AbortSignal) => Promise<void>;
  now: () => number;
}

async function pollStayingApiJob<TResult>(
  http: HttpClient,
  jobId: string,
  endpoint: string,
  pollSchema: ReturnType<
    typeof createStayingApiJobPollResponseSchema<z.ZodType<TResult>>
  >,
  pollConfig: StayingApiPollConfig,
  initialRetryAfterMs: number | undefined,
  callOptions?: HotelProviderCallOptions,
): Promise<{
  result: TResult;
  meta?: z.infer<typeof StayingApiMetaSchema>;
  polls: number;
  elapsedMs: number;
}> {
  const pollPath = `${STAYINGAPI_ENDPOINTS.jobs}/${encodeURIComponent(jobId)}`;
  let totalAttempts = 0;
  let totalElapsedMs = 0;
  let nextDelayMs = initialRetryAfterMs ?? pollConfig.pollIntervalMs;

  for (let poll = 1; poll <= pollConfig.maxPolls; poll += 1) {
    const clampedDelay = Math.min(
      pollConfig.maxPollIntervalMs,
      Math.max(0, nextDelayMs),
    );
    await pollConfig.sleep(clampedDelay, callOptions?.signal);

    const response = await http.getJson(pollPath, {
      schema: pollSchema,
      signal: callOptions?.signal,
      timeoutMs: callOptions?.timeoutMs,
      maxRetries: callOptions?.maxRetries,
    });
    totalAttempts += response.attempts;
    totalElapsedMs += response.elapsedMs;

    if ("error" in response.data) {
      const apiError =
        response.data.error.message?.trim() ||
        response.data.error.code?.trim() ||
        "StayingAPI job polling error";
      throw new HotelProviderApiError({
        code: "HOTEL_API_ERROR",
        provider: "stayingapi",
        endpoint: pollPath,
        jobId,
        apiError,
        retryable: Boolean(response.data.error.retryable),
        message: `StayingAPI job ${jobId} failed: ${apiError}`,
      });
    }

    const jobData = response.data.data;
    if (jobData.status === "completed") {
      return {
        result: jobData.result,
        meta: response.data.meta,
        polls: totalAttempts,
        elapsedMs: totalElapsedMs,
      };
    }

    if (jobData.status === "failed") {
      const apiError =
        jobData.error.message?.trim() ||
        jobData.error.code?.trim() ||
        "StayingAPI async job failed";
      throw new HotelProviderApiError({
        code: "HOTEL_API_ERROR",
        provider: "stayingapi",
        endpoint,
        jobId,
        apiError,
        retryable: Boolean(jobData.error.retryable),
        message: `StayingAPI async job ${jobId} failed for ${endpoint}: ${apiError}`,
      });
    }

    const headerRetryAfterMs = parseRetryAfterMs(
      response.headers.get("retry-after"),
      pollConfig.now(),
    );
    nextDelayMs = headerRetryAfterMs ?? pollConfig.pollIntervalMs;
  }

  throw new HotelProviderApiError({
    code: "HOTEL_JOB_TIMEOUT",
    provider: "stayingapi",
    endpoint,
    jobId,
    retryable: true,
    message: `StayingAPI async job ${jobId} did not finish within ${pollConfig.maxPolls} polls.`,
  });
}

function createStayingApiClient(
  http: HttpClient,
  options: {
    defaultPlatforms?: readonly StayingApiPlatform[];
    pollConfig: StayingApiPollConfig;
    now: () => number;
  },
): HotelProviderClient {
  return {
    provider: "stayingapi",

    async searchRates(
      rawParams: HotelRatesSearchParams,
      callOptions?: HotelProviderCallOptions,
    ): Promise<HotelRatesSearchResult> {
      const endpoint = STAYINGAPI_ENDPOINTS.search;
      const params = parseParamsOrThrow(
        HotelRatesSearchParamsSchema,
        rawParams,
        "stayingapi",
        endpoint,
      );

      if (!params.cityName) {
        throw new HotelProviderApiError({
          code: "HOTEL_INVALID_PARAMS",
          provider: "stayingapi",
          endpoint,
          message:
            "StayingAPI /v1/search requires cityName (bare coordinates are not accepted by StayingAPI).",
        });
      }

      const nights = getStayNights(params.checkIn, params.checkOut);
      const platforms =
        rawParams.platforms !== undefined
          ? params.platforms
          : (options.defaultPlatforms ?? params.platforms);

      const query: QueryParams = {
        location: buildStayingApiLocation(params),
        checkIn: params.checkIn,
        checkOut: params.checkOut,
        adults: params.guests,
        rooms: params.rooms,
        currency: HOTEL_CURRENCY,
        limit: Math.min(params.limit, STAYINGAPI_MAX_LIMIT),
        sort: params.sort,
        minGuestRating: params.minRating,
        priceMax: params.maxNightlyPriceEur,
        ...(platforms.length === 1
          ? { platform: platforms[0] }
          : { platforms: platforms.join(",") }),
        ...(params.propertyTypes.length > 0
          ? { propertyType: params.propertyTypes.join(",") }
          : {}),
      };

      const response = await http.getJson(endpoint, {
        query,
        schema: StayingApiSearchResponseSchema,
        signal: callOptions?.signal,
        timeoutMs: callOptions?.timeoutMs,
        maxRetries: callOptions?.maxRetries,
      });

      if ("error" in response.data) {
        const apiError =
          response.data.error.message?.trim() ||
          response.data.error.code?.trim() ||
          "Unknown StayingAPI error";
        throw new HotelProviderApiError({
          code: "HOTEL_API_ERROR",
          provider: "stayingapi",
          endpoint,
          apiError,
          retryable: Boolean(response.data.error.retryable),
          message: `StayingAPI ${endpoint} returned an error: ${apiError}`,
        });
      }

      let rawProperties: StayingApiPropertyWire[];
      let meta = response.data.meta;
      let attempts = response.attempts;
      let elapsedMs = response.elapsedMs;

      if (Array.isArray(response.data.data)) {
        rawProperties = response.data.data;
      } else {
        const retryAfterMs = parseRetryAfterMs(
          response.headers.get("retry-after"),
          options.now(),
        );
        const completed = await pollStayingApiJob(
          http,
          response.data.data.jobId,
          endpoint,
          StayingApiSearchJobPollResponseSchema,
          options.pollConfig,
          retryAfterMs,
          callOptions,
        );
        rawProperties = completed.result;
        meta = completed.meta ?? meta;
        attempts += completed.polls;
        elapsedMs += completed.elapsedMs;
      }

      assertEurCurrency(meta?.currency, "stayingapi", endpoint);

      const hotels: HotelRateRecord[] = [];
      for (const property of rawProperties) {
        const mapped = mapStayingApiProperty(property, nights, endpoint);
        if (mapped) {
          hotels.push(mapped);
        }
      }

      const warnings = extractWarnings(meta?.warnings);

      return {
        provider: "stayingapi",
        currency: HOTEL_CURRENCY,
        endpoint,
        checkIn: params.checkIn,
        checkOut: params.checkOut,
        nights,
        guests: params.guests,
        hotels,
        attempts,
        elapsedMs,
        fetchedAt: new Date(options.now()).toISOString(),
        ...(meta?.partial !== undefined ? { partial: meta.partial } : {}),
        ...(meta?.creditsCharged !== undefined
          ? { creditsCharged: meta.creditsCharged }
          : {}),
        ...(warnings ? { warnings } : {}),
      };
    },

    async getLivePrice(
      rawParams: HotelLivePriceParams,
      callOptions?: HotelProviderCallOptions,
    ): Promise<HotelLivePriceQuote> {
      const endpoint = STAYINGAPI_ENDPOINTS.price;
      const params: ParsedHotelLivePriceParams = parseParamsOrThrow(
        HotelLivePriceParamsSchema,
        rawParams,
        "stayingapi",
        endpoint,
      );

      const nights = getStayNights(params.checkIn, params.checkOut);
      const resolvedCountryCode =
        params.countryCode ?? resolveIsoCountryCode(params.country);
      const hasEmbeddedBookingCountry =
        params.hotelId.includes("/") || /^https?:\/\//i.test(params.hotelId);

      if (
        params.platform === "booking" &&
        !resolvedCountryCode &&
        !hasEmbeddedBookingCountry
      ) {
        throw new HotelProviderApiError({
          code: "HOTEL_INVALID_PARAMS",
          provider: "stayingapi",
          endpoint,
          message:
            "StayingAPI Booking.com /v1/price requires countryCode (or a '{country}/{slug}' hotelId).",
        });
      }

      const query: QueryParams = {
        platform: params.platform,
        listingId: params.hotelId,
        country: resolvedCountryCode?.toLowerCase(),
        checkIn: params.checkIn,
        checkOut: params.checkOut,
        adults: params.guests,
        currency: HOTEL_CURRENCY,
      };

      const response = await http.getJson(endpoint, {
        query,
        schema: StayingApiPriceResponseSchema,
        signal: callOptions?.signal,
        timeoutMs: callOptions?.timeoutMs,
        maxRetries: callOptions?.maxRetries,
      });

      if ("error" in response.data) {
        const apiError =
          response.data.error.message?.trim() ||
          response.data.error.code?.trim() ||
          "Unknown StayingAPI error";
        throw new HotelProviderApiError({
          code: "HOTEL_API_ERROR",
          provider: "stayingapi",
          endpoint,
          apiError,
          retryable: Boolean(response.data.error.retryable),
          message: `StayingAPI ${endpoint} returned an error: ${apiError}`,
        });
      }

      let priceData: z.infer<typeof StayingApiPriceDataWireSchema>;
      let meta = response.data.meta;
      let attempts = response.attempts;
      let elapsedMs = response.elapsedMs;

      if ("jobId" in response.data.data) {
        const retryAfterMs = parseRetryAfterMs(
          response.headers.get("retry-after"),
          options.now(),
        );
        const completed = await pollStayingApiJob(
          http,
          response.data.data.jobId,
          endpoint,
          StayingApiPriceJobPollResponseSchema,
          options.pollConfig,
          retryAfterMs,
          callOptions,
        );
        priceData = completed.result;
        meta = completed.meta ?? meta;
        attempts += completed.polls;
        elapsedMs += completed.elapsedMs;
      } else {
        priceData = response.data.data;
      }

      assertEurCurrency(meta?.currency, "stayingapi", endpoint);
      assertEurCurrency(priceData.currency, "stayingapi", endpoint);

      const effectiveNights = priceData.nights ?? nights;
      const totalPrice = roundEur(priceData.totalPrice);
      const available = totalPrice > 0;
      const pricePerNightEur = available
        ? priceData.nightlyPrice !== undefined && priceData.nightlyPrice > 0
          ? roundEur(priceData.nightlyPrice)
          : roundEur(totalPrice / effectiveNights)
        : undefined;
      const platform = priceData.platform.trim().toLowerCase();

      return {
        provider: "stayingapi",
        providerHotelId: priceData.listingId,
        partnerName: normalizePartnerName(platform),
        platform,
        currency: HOTEL_CURRENCY,
        endpoint,
        checkIn: params.checkIn,
        checkOut: params.checkOut,
        nights: effectiveNights,
        guests: params.guests,
        available,
        ...(available
          ? {
              priceTotalEur: totalPrice,
              pricePerNightEur,
            }
          : {}),
        ...(priceData.url ? { sourceUrl: priceData.url } : {}),
        attempts,
        elapsedMs,
        fetchedAt: new Date(options.now()).toISOString(),
      };
    },
  };
}

// --- Public Client Factories ---

/**
 * Creates a unified hotel provider client for either LiteAPI v3.0
 * (`X-API-Key` header auth) or StayingAPI v1 (`Authorization: Bearer` auth)
 * with forced EUR pricing, resilient retries/timeouts, and strict Zod parsing.
 */
export function createHotelProviderClient(
  config: HotelProviderClientConfig,
): HotelProviderClient {
  const provider = config.provider;
  const apiKey = config.apiKey.trim();
  const initialEndpoint =
    provider === "liteapi"
      ? LITEAPI_ENDPOINTS.rates
      : STAYINGAPI_ENDPOINTS.search;

  if (!apiKey) {
    throw new HotelProviderApiError({
      code: "HOTEL_INVALID_PARAMS",
      provider,
      endpoint: initialEndpoint,
      message: "Hotel provider API key must not be empty.",
    });
  }

  const defaultGuestNationality =
    config.defaultGuestNationality !== undefined
      ? parseParamsOrThrow(
          IsoCountryCodeSchema,
          config.defaultGuestNationality,
          provider,
          initialEndpoint,
        )
      : DEFAULT_GUEST_NATIONALITY;

  const now = config.now ?? (() => Date.now());
  const sleep = config.sleep ?? defaultSleepWithAbort;

  const baseUrl =
    config.baseUrl ??
    (provider === "liteapi"
      ? DEFAULT_LITEAPI_BASE_URL
      : DEFAULT_STAYINGAPI_BASE_URL);

  const authHeaders: HeadersInit =
    provider === "liteapi"
      ? { "X-API-Key": apiKey }
      : { Authorization: `Bearer ${apiKey}` };

  const httpDefaults: HttpClientDefaults = {
    baseUrl,
    headers: authHeaders,
    timeoutMs: config.timeoutMs,
    maxRetries: config.maxRetries,
    baseDelayMs: config.baseDelayMs,
    maxRetryDelayMs: config.maxRetryDelayMs,
    fetchImpl: config.fetchImpl,
    sleep,
    random: config.random,
    now,
    onRetry: config.onRetry,
  };

  const http = createHttpClient(httpDefaults);

  if (provider === "liteapi") {
    return createLiteApiClient(http, {
      defaultGuestNationality,
      now,
    });
  }

  const pollIntervalMs =
    config.jobPollIntervalMs ?? DEFAULT_STAYINGAPI_JOB_POLL_INTERVAL_MS;
  const maxPollIntervalMs =
    config.maxJobPollIntervalMs ?? DEFAULT_STAYINGAPI_MAX_JOB_POLL_INTERVAL_MS;
  const maxPolls = config.maxJobPolls ?? DEFAULT_STAYINGAPI_MAX_JOB_POLLS;

  if (!Number.isFinite(pollIntervalMs) || pollIntervalMs < 0) {
    throw new HotelProviderApiError({
      code: "HOTEL_INVALID_PARAMS",
      provider,
      endpoint: initialEndpoint,
      message: "jobPollIntervalMs must be a finite non-negative number.",
    });
  }
  if (!Number.isInteger(maxPolls) || maxPolls < 1) {
    throw new HotelProviderApiError({
      code: "HOTEL_INVALID_PARAMS",
      provider,
      endpoint: initialEndpoint,
      message: "maxJobPolls must be a positive integer.",
    });
  }

  return createStayingApiClient(http, {
    defaultPlatforms: config.defaultPlatforms,
    pollConfig: {
      pollIntervalMs,
      maxPollIntervalMs: Math.max(pollIntervalMs, maxPollIntervalMs),
      maxPolls,
      sleep,
      now,
    },
    now,
  });
}

/**
 * Instantiates the configured hotel provider client from validated server
 * environment variables (`HOTEL_API_PROVIDER`, `HOTEL_API_KEY`,
 * `HOTEL_API_BASE_URL`, `UPSTREAM_HTTP_TIMEOUT_MS`, `UPSTREAM_HTTP_MAX_RETRIES`).
 */
export function createHotelProviderClientFromEnv(
  rawEnv?: EnvInput,
  overrides?: Omit<Partial<HotelProviderClientConfig>, "apiKey">,
): HotelProviderClient {
  const env = rawEnv ? parseServerEnv(rawEnv) : getServerEnv();
  const hotelEnv = getHotelProviderEnv(rawEnv);

  return createHotelProviderClient({
    provider: overrides?.provider ?? hotelEnv.provider,
    apiKey: hotelEnv.apiKey,
    baseUrl: overrides?.baseUrl ?? hotelEnv.baseUrl,
    timeoutMs: overrides?.timeoutMs ?? env.UPSTREAM_HTTP_TIMEOUT_MS,
    maxRetries: overrides?.maxRetries ?? env.UPSTREAM_HTTP_MAX_RETRIES,
    defaultGuestNationality: overrides?.defaultGuestNationality,
    defaultPlatforms: overrides?.defaultPlatforms,
    baseDelayMs: overrides?.baseDelayMs,
    maxRetryDelayMs: overrides?.maxRetryDelayMs,
    jobPollIntervalMs: overrides?.jobPollIntervalMs,
    maxJobPollIntervalMs: overrides?.maxJobPollIntervalMs,
    maxJobPolls: overrides?.maxJobPolls,
    fetchImpl: overrides?.fetchImpl,
    sleep: overrides?.sleep,
    random: overrides?.random,
    now: overrides?.now,
    onRetry: overrides?.onRetry,
  });
}
