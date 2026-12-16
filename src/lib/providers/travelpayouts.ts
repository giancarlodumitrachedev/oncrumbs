import { z } from "zod";
import {
  DEFAULT_TRAVELPAYOUTS_API_BASE_URL,
  getServerEnv,
  parseServerEnv,
  requireEnvKeys,
  type EnvInput,
} from "@/lib/env";
import {
  createHttpClient,
  type HttpClient,
  type HttpClientDefaults,
  type HttpRetryInfo,
  type QueryParams,
} from "@/lib/http";
import { IataCodeSchema, IsoDateSchema, IsoDateTimeSchema } from "@/types/deal";

export const TRAVELPAYOUTS_CURRENCY = "eur" as const;

export const TRAVELPAYOUTS_ENDPOINTS = {
  pricesForDates: "/aviasales/v3/prices_for_dates",
  groupedPrices: "/aviasales/v3/grouped_prices",
  latestPrices: "/aviasales/v3/get_latest_prices",
} as const;

export type TravelpayoutsEndpoint =
  (typeof TRAVELPAYOUTS_ENDPOINTS)[keyof typeof TRAVELPAYOUTS_ENDPOINTS];

export type TravelpayoutsApiErrorCode =
  | "TRAVELPAYOUTS_API_ERROR"
  | "TRAVELPAYOUTS_CURRENCY_MISMATCH"
  | "TRAVELPAYOUTS_INVALID_PARAMS";

/**
 * Structured error thrown when Travelpayouts returns `success: false`,
 * responds in an unexpected currency instead of EUR, or receives invalid
 * caller query parameters.
 */
export class TravelpayoutsApiError extends Error {
  readonly code: TravelpayoutsApiErrorCode;
  readonly endpoint: string;
  readonly apiError?: string;
  readonly receivedCurrency?: string;
  readonly retryable = false as const;

  constructor(options: {
    code: TravelpayoutsApiErrorCode;
    message: string;
    endpoint: string;
    apiError?: string;
    receivedCurrency?: string;
    cause?: unknown;
  }) {
    super(
      options.message,
      options.cause !== undefined ? { cause: options.cause } : undefined,
    );
    this.name = "TravelpayoutsApiError";
    this.code = options.code;
    this.endpoint = options.endpoint;
    this.apiError = options.apiError;
    this.receivedCurrency = options.receivedCurrency;
    Object.setPrototypeOf(this, new.target.prototype);
  }

  toJSON(): {
    name: string;
    code: TravelpayoutsApiErrorCode;
    message: string;
    endpoint: string;
    apiError?: string;
    receivedCurrency?: string;
    retryable: false;
  } {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      endpoint: this.endpoint,
      ...(this.apiError !== undefined ? { apiError: this.apiError } : {}),
      ...(this.receivedCurrency !== undefined
        ? { receivedCurrency: this.receivedCurrency }
        : {}),
      retryable: this.retryable,
    };
  }
}

export function isTravelpayoutsApiError(
  error: unknown,
): error is TravelpayoutsApiError {
  return error instanceof TravelpayoutsApiError;
}

// --- Shared Request & Response Zod Schemas ---

const NormalizedIataSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toUpperCase() : value),
  IataCodeSchema,
);

const IsoYearMonthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Expected YYYY-MM year-month");

const TravelpayoutsDateOrMonthSchema = z.union([
  IsoDateSchema,
  IsoYearMonthSchema,
]);

const TravelpayoutsMarketSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toLowerCase() : value),
  z
    .string()
    .regex(/^[a-z]{2}$/, "Market must be a 2-letter lowercase ISO country code"),
);

const OptionalEmptyStringToUndefined = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => {
    if (value === null || value === undefined) {
      return undefined;
    }
    if (typeof value === "string" && value.trim().length === 0) {
      return undefined;
    }
    return value;
  }, schema.optional());

const AirlineCodeSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toUpperCase() : value),
  z
    .string()
    .regex(/^[A-Z0-9]{2,3}$/, "Airline code must be 2–3 uppercase alphanumeric characters"),
);

const FlightNumberSchema = z.union([
  z.string().trim().min(1),
  z.number().int().nonnegative().transform(String),
]);

const RelativeSearchLinkSchema = z
  .string()
  .trim()
  .min(1)
  .refine(
    (value) => value.startsWith("/"),
    "Travelpayouts fare link must be a relative path starting with '/'",
  );

const OptionalBooleanFlagSchema = z.preprocess((value) => {
  if (value === 1) return true;
  if (value === 0) return false;
  return value;
}, z.boolean().optional());

// --- Request Parameter Schemas ---

export const PricesForDatesParamsSchema = z
  .object({
    origin: NormalizedIataSchema.optional(),
    destination: NormalizedIataSchema.optional(),
    departureAt: TravelpayoutsDateOrMonthSchema.optional(),
    returnAt: TravelpayoutsDateOrMonthSchema.optional(),
    oneWay: z.boolean().default(false),
    direct: z.boolean().default(false),
    sorting: z.enum(["price", "route"]).default("price"),
    limit: z.number().int().min(1).max(1_000).default(100),
    page: z.number().int().min(1).default(1),
    unique: z.boolean().default(false),
    market: TravelpayoutsMarketSchema.optional(),
  })
  .superRefine((params, ctx) => {
    if (!params.origin && !params.destination) {
      ctx.addIssue({
        code: "custom",
        path: ["origin"],
        message: "Either origin or destination IATA code is required",
      });
    }
    if (params.origin && params.destination && params.origin === params.destination) {
      ctx.addIssue({
        code: "custom",
        path: ["destination"],
        message: "Origin and destination IATA codes must differ",
      });
    }
    if (params.oneWay && params.returnAt) {
      ctx.addIssue({
        code: "custom",
        path: ["returnAt"],
        message: "returnAt cannot be specified when oneWay is true",
      });
    }
    if (
      params.departureAt &&
      params.returnAt &&
      params.departureAt.length === 10 &&
      params.returnAt.length === 10 &&
      params.returnAt < params.departureAt
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["returnAt"],
        message: "returnAt must be on or after departureAt",
      });
    }
  });

export type PricesForDatesParams = z.input<typeof PricesForDatesParamsSchema>;

export const GroupedPricesParamsSchema = z
  .object({
    origin: NormalizedIataSchema,
    destination: NormalizedIataSchema,
    groupBy: z.enum(["departure_at", "month"]).default("departure_at"),
    departureAt: TravelpayoutsDateOrMonthSchema.optional(),
    returnAt: TravelpayoutsDateOrMonthSchema.optional(),
    direct: z.boolean().default(false),
    minTripDuration: z.number().int().min(1).max(30).optional(),
    maxTripDuration: z.number().int().min(1).max(30).optional(),
    market: TravelpayoutsMarketSchema.optional(),
  })
  .superRefine((params, ctx) => {
    if (params.origin === params.destination) {
      ctx.addIssue({
        code: "custom",
        path: ["destination"],
        message: "Origin and destination IATA codes must differ",
      });
    }
    if (
      params.minTripDuration !== undefined &&
      params.maxTripDuration !== undefined &&
      params.maxTripDuration < params.minTripDuration
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["maxTripDuration"],
        message: "maxTripDuration must be >= minTripDuration",
      });
    }
    if (
      params.departureAt &&
      params.returnAt &&
      params.departureAt.length === 10 &&
      params.returnAt.length === 10 &&
      params.returnAt < params.departureAt
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["returnAt"],
        message: "returnAt must be on or after departureAt",
      });
    }
  });

export type GroupedPricesParams = z.input<typeof GroupedPricesParamsSchema>;

export const LatestPricesParamsSchema = z
  .object({
    origin: NormalizedIataSchema.optional(),
    destination: NormalizedIataSchema.optional(),
    beginningOfPeriod: IsoDateSchema.optional(),
    periodType: z.enum(["year", "month", "day"]).optional(),
    groupBy: z.enum(["dates", "directions"]).default("dates"),
    oneWay: z.boolean().default(false),
    page: z.number().int().min(1).default(1),
    limit: z.number().int().min(1).max(1_000).default(100),
    sorting: z
      .enum(["price", "route", "distance_unit_price"])
      .default("price"),
    tripDuration: z.number().int().min(1).max(30).optional(),
    tripClass: z.union([z.literal(0), z.literal(1), z.literal(2)]).default(0),
    showToAffiliates: z.boolean().default(true),
    market: TravelpayoutsMarketSchema.optional(),
  })
  .superRefine((params, ctx) => {
    if (!params.origin && !params.destination) {
      ctx.addIssue({
        code: "custom",
        path: ["origin"],
        message: "Either origin or destination IATA code is required",
      });
    }
    if (params.origin && params.destination && params.origin === params.destination) {
      ctx.addIssue({
        code: "custom",
        path: ["destination"],
        message: "Origin and destination IATA codes must differ",
      });
    }
  });

export type LatestPricesParams = z.input<typeof LatestPricesParamsSchema>;

// --- Wire Response Zod Schemas ---

const TravelpayoutsFailureEnvelopeSchema = z.object({
  success: z.literal(false),
  error: z.string().nullable().optional(),
  message: z.string().nullable().optional(),
});

export const TravelpayoutsFareItemWireSchema = z.object({
  origin: NormalizedIataSchema,
  destination: NormalizedIataSchema,
  origin_airport: NormalizedIataSchema,
  destination_airport: NormalizedIataSchema,
  price: z.number().finite().nonnegative(),
  airline: AirlineCodeSchema,
  flight_number: FlightNumberSchema,
  departure_at: IsoDateTimeSchema,
  return_at: OptionalEmptyStringToUndefined(IsoDateTimeSchema),
  transfers: z.number().int().nonnegative(),
  return_transfers: z.number().int().nonnegative().optional(),
  duration: z.number().int().nonnegative(),
  duration_to: z.number().int().nonnegative().optional(),
  duration_back: z.number().int().nonnegative().optional(),
  link: RelativeSearchLinkSchema,
  expires_at: OptionalEmptyStringToUndefined(IsoDateTimeSchema),
});

export type TravelpayoutsFareItemWire = z.infer<
  typeof TravelpayoutsFareItemWireSchema
>;

export const TravelpayoutsPricesForDatesResponseSchema = z.discriminatedUnion(
  "success",
  [
    z.object({
      success: z.literal(true),
      currency: z.string().trim().min(1).optional(),
      data: z.array(TravelpayoutsFareItemWireSchema),
    }),
    TravelpayoutsFailureEnvelopeSchema,
  ],
);

const EmptyArrayToEmptyRecordSchema = z
  .array(z.never())
  .transform((): Record<string, TravelpayoutsFareItemWire> => ({}));

export const TravelpayoutsGroupedPricesResponseSchema = z.discriminatedUnion(
  "success",
  [
    z.object({
      success: z.literal(true),
      currency: z.string().trim().min(1).optional(),
      data: z.union([
        z.record(z.string(), TravelpayoutsFareItemWireSchema),
        EmptyArrayToEmptyRecordSchema,
      ]),
    }),
    TravelpayoutsFailureEnvelopeSchema,
  ],
);

export const TravelpayoutsLatestPriceItemWireSchema = z.object({
  origin: NormalizedIataSchema,
  destination: NormalizedIataSchema,
  depart_date: IsoDateSchema,
  return_date: OptionalEmptyStringToUndefined(IsoDateSchema),
  number_of_changes: z.number().int().nonnegative(),
  value: z.number().finite().nonnegative(),
  found_at: IsoDateTimeSchema,
  distance: z.number().int().optional(),
  duration: z.number().int().nonnegative().optional(),
  trip_class: z.union([z.literal(0), z.literal(1), z.literal(2)]).optional(),
  actual: OptionalBooleanFlagSchema,
  show_to_affiliates: z.boolean().optional(),
  gate: OptionalEmptyStringToUndefined(z.string().trim().min(1)),
});

export type TravelpayoutsLatestPriceItemWire = z.infer<
  typeof TravelpayoutsLatestPriceItemWireSchema
>;

export const TravelpayoutsLatestPricesResponseSchema = z.discriminatedUnion(
  "success",
  [
    z.object({
      success: z.literal(true),
      currency: z.string().trim().min(1).optional(),
      data: z.array(TravelpayoutsLatestPriceItemWireSchema),
    }),
    TravelpayoutsFailureEnvelopeSchema,
  ],
);

// --- Clean Parsed Adapter Records ---

export interface TravelpayoutsFareRecord {
  origin: string;
  destination: string;
  originAirport: string;
  destinationAirport: string;
  priceEur: number;
  airline: string;
  flightNumber: string;
  departureAt: string;
  returnAt?: string;
  transfers: number;
  returnTransfers?: number;
  durationMin: number;
  durationToMin?: number;
  durationBackMin?: number;
  searchLinkPath: string;
  expiresAt?: string;
}

export interface TravelpayoutsLatestPriceRecord {
  origin: string;
  destination: string;
  departDate: string;
  returnDate?: string;
  stops: number;
  priceEur: number;
  foundAt: string;
  distanceKm?: number;
  durationMin?: number;
  tripClass?: 0 | 1 | 2;
  actual?: boolean;
  showToAffiliates?: boolean;
  gate?: string;
}

export interface TravelpayoutsCallMetadata {
  currency: typeof TRAVELPAYOUTS_CURRENCY;
  endpoint: TravelpayoutsEndpoint;
  attempts: number;
  elapsedMs: number;
  fetchedAt: string;
}

export interface TravelpayoutsPricesForDatesResult
  extends TravelpayoutsCallMetadata {
  fares: TravelpayoutsFareRecord[];
}

export interface TravelpayoutsGroupedPricesResult
  extends TravelpayoutsCallMetadata {
  groups: Record<string, TravelpayoutsFareRecord>;
  fares: TravelpayoutsFareRecord[];
}

export interface TravelpayoutsLatestPricesResult
  extends TravelpayoutsCallMetadata {
  fares: TravelpayoutsLatestPriceRecord[];
}

export interface TravelpayoutsCallOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  maxRetries?: number;
}

export interface TravelpayoutsClientConfig {
  token: string;
  baseUrl?: string;
  defaultMarket?: string;
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  maxRetryDelayMs?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  random?: () => number;
  now?: () => number;
  onRetry?: (info: HttpRetryInfo) => void;
}

export interface TravelpayoutsClient {
  getPricesForDates(
    params: PricesForDatesParams,
    options?: TravelpayoutsCallOptions,
  ): Promise<TravelpayoutsPricesForDatesResult>;
  getGroupedPrices(
    params: GroupedPricesParams,
    options?: TravelpayoutsCallOptions,
  ): Promise<TravelpayoutsGroupedPricesResult>;
  getLatestPrices(
    params: LatestPricesParams,
    options?: TravelpayoutsCallOptions,
  ): Promise<TravelpayoutsLatestPricesResult>;
}

// --- Mapping & Validation Helpers ---

function mapWireFare(item: TravelpayoutsFareItemWire): TravelpayoutsFareRecord {
  return {
    origin: item.origin,
    destination: item.destination,
    originAirport: item.origin_airport,
    destinationAirport: item.destination_airport,
    priceEur: item.price,
    airline: item.airline,
    flightNumber: item.flight_number,
    departureAt: item.departure_at,
    ...(item.return_at !== undefined ? { returnAt: item.return_at } : {}),
    transfers: item.transfers,
    ...(item.return_transfers !== undefined
      ? { returnTransfers: item.return_transfers }
      : {}),
    durationMin: item.duration,
    ...(item.duration_to !== undefined ? { durationToMin: item.duration_to } : {}),
    ...(item.duration_back !== undefined
      ? { durationBackMin: item.duration_back }
      : {}),
    searchLinkPath: item.link,
    ...(item.expires_at !== undefined ? { expiresAt: item.expires_at } : {}),
  };
}

function mapWireLatestPrice(
  item: TravelpayoutsLatestPriceItemWire,
): TravelpayoutsLatestPriceRecord {
  return {
    origin: item.origin,
    destination: item.destination,
    departDate: item.depart_date,
    ...(item.return_date !== undefined ? { returnDate: item.return_date } : {}),
    stops: item.number_of_changes,
    priceEur: item.value,
    foundAt: item.found_at,
    ...(item.distance !== undefined && item.distance >= 0
      ? { distanceKm: item.distance }
      : {}),
    ...(item.duration !== undefined ? { durationMin: item.duration } : {}),
    ...(item.trip_class !== undefined ? { tripClass: item.trip_class } : {}),
    ...(item.actual !== undefined ? { actual: item.actual } : {}),
    ...(item.show_to_affiliates !== undefined
      ? { showToAffiliates: item.show_to_affiliates }
      : {}),
    ...(item.gate !== undefined ? { gate: item.gate } : {}),
  };
}

function parseParamsOrThrow<TOutput>(
  schema: z.ZodType<TOutput>,
  input: unknown,
  endpoint: TravelpayoutsEndpoint,
): TOutput {
  const result = schema.safeParse(input);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => {
        const path = issue.path.length > 0 ? issue.path.map(String).join(".") : "params";
        return `${path}: ${issue.message}`;
      })
      .join("; ");
    throw new TravelpayoutsApiError({
      code: "TRAVELPAYOUTS_INVALID_PARAMS",
      endpoint,
      message: `Invalid Travelpayouts query parameters for ${endpoint}: ${details}`,
      cause: result.error,
    });
  }
  return result.data;
}

function assertSuccessAndEur<T extends { success: true; currency?: string }>(
  payload:
    | T
    | { success: false; error?: string | null; message?: string | null },
  endpoint: TravelpayoutsEndpoint,
): asserts payload is T {
  if (!payload.success) {
    const apiError =
      payload.error?.trim() || payload.message?.trim() || "Unknown API failure";
    throw new TravelpayoutsApiError({
      code: "TRAVELPAYOUTS_API_ERROR",
      endpoint,
      apiError,
      message: `Travelpayouts ${endpoint} returned success=false: ${apiError}`,
    });
  }

  if (
    payload.currency !== undefined &&
    payload.currency.trim().toLowerCase() !== TRAVELPAYOUTS_CURRENCY
  ) {
    const received = payload.currency.trim().toLowerCase();
    throw new TravelpayoutsApiError({
      code: "TRAVELPAYOUTS_CURRENCY_MISMATCH",
      endpoint,
      receivedCurrency: received,
      message: `Travelpayouts ${endpoint} returned currency "${received}" instead of "${TRAVELPAYOUTS_CURRENCY}"`,
    });
  }
}

// --- Client Factory ---

/**
 * Creates a Travelpayouts Aviasales Data API v3 client configured with
 * `X-Access-Token` header auth, forced EUR currency, resilient retries/timeouts,
 * and strict Zod request/response validation.
 */
export function createTravelpayoutsClient(
  config: TravelpayoutsClientConfig,
): TravelpayoutsClient {
  const token = config.token.trim();
  if (!token) {
    throw new TravelpayoutsApiError({
      code: "TRAVELPAYOUTS_INVALID_PARAMS",
      endpoint: TRAVELPAYOUTS_ENDPOINTS.pricesForDates,
      message: "Travelpayouts API token must not be empty.",
    });
  }

  const defaultMarket =
    config.defaultMarket !== undefined
      ? parseParamsOrThrow(
          TravelpayoutsMarketSchema,
          config.defaultMarket,
          TRAVELPAYOUTS_ENDPOINTS.pricesForDates,
        )
      : undefined;

  const now = config.now ?? (() => Date.now());

  const httpDefaults: HttpClientDefaults = {
    baseUrl: config.baseUrl ?? DEFAULT_TRAVELPAYOUTS_API_BASE_URL,
    headers: {
      "X-Access-Token": token,
    },
    timeoutMs: config.timeoutMs,
    maxRetries: config.maxRetries,
    baseDelayMs: config.baseDelayMs,
    maxRetryDelayMs: config.maxRetryDelayMs,
    fetchImpl: config.fetchImpl,
    sleep: config.sleep,
    random: config.random,
    now,
    onRetry: config.onRetry,
  };

  const http: HttpClient = createHttpClient(httpDefaults);

  return {
    async getPricesForDates(
      params: PricesForDatesParams,
      options?: TravelpayoutsCallOptions,
    ): Promise<TravelpayoutsPricesForDatesResult> {
      const endpoint = TRAVELPAYOUTS_ENDPOINTS.pricesForDates;
      const parsed = parseParamsOrThrow(
        PricesForDatesParamsSchema,
        params,
        endpoint,
      );

      const query: QueryParams = {
        currency: TRAVELPAYOUTS_CURRENCY,
        origin: parsed.origin,
        destination: parsed.destination,
        departure_at: parsed.departureAt,
        return_at: parsed.returnAt,
        one_way: parsed.oneWay,
        direct: parsed.direct,
        sorting: parsed.sorting,
        limit: parsed.limit,
        page: parsed.page,
        unique: parsed.unique,
        market: parsed.market ?? defaultMarket,
      };

      const response = await http.getJson(endpoint, {
        query,
        schema: TravelpayoutsPricesForDatesResponseSchema,
        signal: options?.signal,
        timeoutMs: options?.timeoutMs,
        maxRetries: options?.maxRetries,
      });

      assertSuccessAndEur(response.data, endpoint);

      return {
        currency: TRAVELPAYOUTS_CURRENCY,
        endpoint,
        fares: response.data.data.map(mapWireFare),
        attempts: response.attempts,
        elapsedMs: response.elapsedMs,
        fetchedAt: new Date(now()).toISOString(),
      };
    },

    async getGroupedPrices(
      params: GroupedPricesParams,
      options?: TravelpayoutsCallOptions,
    ): Promise<TravelpayoutsGroupedPricesResult> {
      const endpoint = TRAVELPAYOUTS_ENDPOINTS.groupedPrices;
      const parsed = parseParamsOrThrow(
        GroupedPricesParamsSchema,
        params,
        endpoint,
      );

      const query: QueryParams = {
        currency: TRAVELPAYOUTS_CURRENCY,
        origin: parsed.origin,
        destination: parsed.destination,
        group_by: parsed.groupBy,
        departure_at: parsed.departureAt,
        return_at: parsed.returnAt,
        direct: parsed.direct,
        min_trip_duration: parsed.minTripDuration,
        max_trip_duration: parsed.maxTripDuration,
        market: parsed.market ?? defaultMarket,
      };

      const response = await http.getJson(endpoint, {
        query,
        schema: TravelpayoutsGroupedPricesResponseSchema,
        signal: options?.signal,
        timeoutMs: options?.timeoutMs,
        maxRetries: options?.maxRetries,
      });

      assertSuccessAndEur(response.data, endpoint);

      const groups: Record<string, TravelpayoutsFareRecord> = {};
      const fares: TravelpayoutsFareRecord[] = [];
      for (const [bucketKey, item] of Object.entries(response.data.data)) {
        const mapped = mapWireFare(item);
        groups[bucketKey] = mapped;
        fares.push(mapped);
      }

      return {
        currency: TRAVELPAYOUTS_CURRENCY,
        endpoint,
        groups,
        fares,
        attempts: response.attempts,
        elapsedMs: response.elapsedMs,
        fetchedAt: new Date(now()).toISOString(),
      };
    },

    async getLatestPrices(
      params: LatestPricesParams,
      options?: TravelpayoutsCallOptions,
    ): Promise<TravelpayoutsLatestPricesResult> {
      const endpoint = TRAVELPAYOUTS_ENDPOINTS.latestPrices;
      const parsed = parseParamsOrThrow(
        LatestPricesParamsSchema,
        params,
        endpoint,
      );

      const query: QueryParams = {
        currency: TRAVELPAYOUTS_CURRENCY,
        origin: parsed.origin,
        destination: parsed.destination,
        beginning_of_period: parsed.beginningOfPeriod,
        period_type: parsed.periodType,
        group_by: parsed.groupBy,
        one_way: parsed.oneWay,
        page: parsed.page,
        limit: parsed.limit,
        sorting: parsed.sorting,
        trip_duration: parsed.tripDuration,
        trip_class: parsed.tripClass,
        show_to_affiliates: parsed.showToAffiliates,
        market: parsed.market ?? defaultMarket,
      };

      const response = await http.getJson(endpoint, {
        query,
        schema: TravelpayoutsLatestPricesResponseSchema,
        signal: options?.signal,
        timeoutMs: options?.timeoutMs,
        maxRetries: options?.maxRetries,
      });

      assertSuccessAndEur(response.data, endpoint);

      return {
        currency: TRAVELPAYOUTS_CURRENCY,
        endpoint,
        fares: response.data.data.map(mapWireLatestPrice),
        attempts: response.attempts,
        elapsedMs: response.elapsedMs,
        fetchedAt: new Date(now()).toISOString(),
      };
    },
  };
}

/**
 * Instantiates a Travelpayouts Data API client from validated server
 * environment variables (`TRAVELPAYOUTS_API_TOKEN`, `TRAVELPAYOUTS_API_BASE_URL`,
 * `UPSTREAM_HTTP_TIMEOUT_MS`, `UPSTREAM_HTTP_MAX_RETRIES`).
 */
export function createTravelpayoutsClientFromEnv(
  rawEnv?: EnvInput,
  overrides?: Omit<Partial<TravelpayoutsClientConfig>, "token">,
): TravelpayoutsClient {
  const env = rawEnv ? parseServerEnv(rawEnv) : getServerEnv();
  const { TRAVELPAYOUTS_API_TOKEN } = requireEnvKeys(
    ["TRAVELPAYOUTS_API_TOKEN"],
    rawEnv,
  );

  return createTravelpayoutsClient({
    ...overrides,
    token: TRAVELPAYOUTS_API_TOKEN,
    baseUrl: overrides?.baseUrl ?? env.TRAVELPAYOUTS_API_BASE_URL,
    timeoutMs: overrides?.timeoutMs ?? env.UPSTREAM_HTTP_TIMEOUT_MS,
    maxRetries: overrides?.maxRetries ?? env.UPSTREAM_HTTP_MAX_RETRIES,
  });
}
