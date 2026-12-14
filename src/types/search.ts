import { z } from "zod";
import {
  CitySlugSchema,
  GuestCountSchema,
  IataCodeSchema,
  IsoDateSchema,
  IsoDateTimeSchema,
  QUALITY_FLOOR_MAX_DISTANCE_KM,
  QUALITY_FLOOR_MIN_RATING,
  TrapAlertSchema,
  WeekendDealSchema,
  WeekendWindowSchema,
  type GuestCount,
  type WeekendWindow,
} from "./deal";

export const ANYWHERE_DESTINATION = "ANYWHERE" as const;
export const DEFAULT_ORIGIN_IATA = "MIL" as const;
export const DEFAULT_WEEKEND_WINDOW: WeekendWindow = "fri-sun";
export const DEFAULT_GUESTS: GuestCount = 2;

export const DEAL_SORT_OPTIONS = ["value", "cheapest", "rating"] as const;

export const DealSortOptionSchema = z.enum(DEAL_SORT_OPTIONS);
export type DealSortOption = z.infer<typeof DealSortOptionSchema>;

export const DEFAULT_SORT: DealSortOption = "value";

export const DestinationQuerySchema = z.union([
  z.literal(ANYWHERE_DESTINATION),
  IataCodeSchema,
  CitySlugSchema,
]);
export type DestinationQuery = z.infer<typeof DestinationQuerySchema>;

export const WeekendIdSchema = z
  .string()
  .regex(
    /^\d{4}-\d{2}-\d{2}_(?:fri-sun|sat-mon|fri-mon)$/,
    "Weekend ID must match YYYY-MM-DD_<fri-sun|sat-mon|fri-mon>",
  )
  .refine(
    (value) => IsoDateSchema.safeParse(value.split("_")[0]).success,
    "Weekend ID must begin with a valid calendar date",
  );
export type WeekendId = z.infer<typeof WeekendIdSchema>;

export const WeekendOptionSchema = z.object({
  id: WeekendIdSchema,
  window: WeekendWindowSchema,
  departDate: IsoDateSchema,
  returnDate: IsoDateSchema,
  nights: z.union([z.literal(2), z.literal(3)]),
  label: z.string().trim().min(1),
});
export type WeekendOption = z.infer<typeof WeekendOptionSchema>;

export const SearchFiltersSchema = z.object({
  directOnly: z.boolean().default(false),
  minRating: z.number().min(0).max(10).default(QUALITY_FLOOR_MIN_RATING),
  maxBudget: z.number().positive().optional(),
  maxDistanceKm: z.number().positive().max(50).optional(),
  extremeBudget: z.boolean().default(false),
});
export type SearchFilters = z.infer<typeof SearchFiltersSchema>;

export const DealsSearchParamsSchema = z.object({
  from: IataCodeSchema.default(DEFAULT_ORIGIN_IATA),
  to: DestinationQuerySchema.default(ANYWHERE_DESTINATION),
  weekend: WeekendIdSchema.optional(),
  window: WeekendWindowSchema.default(DEFAULT_WEEKEND_WINDOW),
  guests: GuestCountSchema.default(DEFAULT_GUESTS),
  directOnly: z.boolean().default(false),
  minRating: z.number().min(0).max(10).default(QUALITY_FLOOR_MIN_RATING),
  maxBudget: z.number().positive().optional(),
  maxDistanceKm: z.number().positive().max(50).optional(),
  extremeBudget: z.boolean().default(false),
  sort: DealSortOptionSchema.default(DEFAULT_SORT),
  deal: z.string().trim().min(1).optional(),
});
export type DealsSearchParams = z.infer<typeof DealsSearchParamsSchema>;

/**
 * Single source of truth for short, human-readable URL query parameter keys.
 * Default values are always omitted on serialization so default load stays at `/`.
 */
export const SEARCH_QUERY_KEYS = {
  from: "from",
  to: "to",
  weekend: "date",
  window: "win",
  guests: "adults",
  directOnly: "direct",
  minRating: "rating",
  maxBudget: "max",
  maxDistanceKm: "km",
  extremeBudget: "extreme",
  sort: "sort",
  deal: "deal",
} as const satisfies Record<keyof DealsSearchParams, string>;

export type SearchQueryKey =
  (typeof SEARCH_QUERY_KEYS)[keyof typeof SEARCH_QUERY_KEYS];

export const DEFAULT_SEARCH_PARAMS: DealsSearchParams = {
  from: DEFAULT_ORIGIN_IATA,
  to: ANYWHERE_DESTINATION,
  window: DEFAULT_WEEKEND_WINDOW,
  guests: DEFAULT_GUESTS,
  directOnly: false,
  minRating: QUALITY_FLOOR_MIN_RATING,
  extremeBudget: false,
  sort: DEFAULT_SORT,
};

export type RawQueryRecord = Record<string, string | string[] | undefined>;
export type RawSearchQueryInput = URLSearchParams | RawQueryRecord;

function readQueryValue(
  input: RawSearchQueryInput,
  key: SearchQueryKey,
): string | undefined {
  if (input instanceof URLSearchParams) {
    const value = input.get(key);
    return value === null ? undefined : value;
  }

  const raw = input[key];
  if (Array.isArray(raw)) {
    return raw[0];
  }
  return raw;
}

const QueryBooleanSchema = z.preprocess((value) => {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "") return undefined;
    if (normalized === "1" || normalized === "true") return true;
    if (normalized === "0" || normalized === "false") return false;
  }
  return value;
}, z.boolean().optional());

const QueryOptionalNumberSchema = z.preprocess((value) => {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "number") return Number.isFinite(value) ? value : value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return undefined;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : value;
  }
  return value;
}, z.number().optional());

const QueryGuestsSchema = z.preprocess((value) => {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return undefined;
    if (trimmed === "1") return 1;
    if (trimmed === "2") return 2;
  }
  return value;
}, GuestCountSchema.optional());

const QueryFromSchema = z.preprocess((value) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim().toUpperCase();
  return trimmed === "" ? undefined : trimmed;
}, IataCodeSchema.optional());

const QueryToSchema = z.preprocess((value) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (trimmed === "") return undefined;
  if (trimmed.toUpperCase() === ANYWHERE_DESTINATION) {
    return ANYWHERE_DESTINATION;
  }
  if (/^[a-zA-Z]{3}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return trimmed.toLowerCase();
}, DestinationQuerySchema.optional());

const QueryOptionalStringSchema = z.preprocess((value) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}, z.string().min(1).optional());

const QueryWindowSchema = z.preprocess((value) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim().toLowerCase();
  return trimmed === "" ? undefined : trimmed;
}, WeekendWindowSchema.optional());

const QuerySortSchema = z.preprocess((value) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim().toLowerCase();
  return trimmed === "" ? undefined : trimmed;
}, DealSortOptionSchema.optional());

const QueryWeekendSchema = z.preprocess((value) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim().toLowerCase();
  return trimmed === "" ? undefined : trimmed;
}, WeekendIdSchema.optional());

export const DealsSearchQuerySchema = z
  .object({
    from: QueryFromSchema,
    to: QueryToSchema,
    weekend: QueryWeekendSchema,
    window: QueryWindowSchema,
    guests: QueryGuestsSchema,
    directOnly: QueryBooleanSchema,
    minRating: QueryOptionalNumberSchema.pipe(
      z.number().min(0).max(10).optional(),
    ),
    maxBudget: QueryOptionalNumberSchema.pipe(z.number().positive().optional()),
    maxDistanceKm: QueryOptionalNumberSchema.pipe(
      z.number().positive().max(50).optional(),
    ),
    extremeBudget: QueryBooleanSchema,
    sort: QuerySortSchema,
    deal: QueryOptionalStringSchema,
  })
  .transform((parsed): DealsSearchParams => {
    const windowFromWeekend = parsed.weekend
      ? (parsed.weekend.split("_")[1] as WeekendWindow)
      : undefined;
    const extremeBudget =
      parsed.extremeBudget ?? DEFAULT_SEARCH_PARAMS.extremeBudget;
    const defaultMinRating = extremeBudget
      ? 0
      : DEFAULT_SEARCH_PARAMS.minRating;

    return {
      from: parsed.from ?? DEFAULT_SEARCH_PARAMS.from,
      to: parsed.to ?? DEFAULT_SEARCH_PARAMS.to,
      weekend: parsed.weekend,
      window:
        parsed.window ?? windowFromWeekend ?? DEFAULT_SEARCH_PARAMS.window,
      guests: parsed.guests ?? DEFAULT_SEARCH_PARAMS.guests,
      directOnly: parsed.directOnly ?? DEFAULT_SEARCH_PARAMS.directOnly,
      minRating: parsed.minRating ?? defaultMinRating,
      maxBudget: parsed.maxBudget,
      maxDistanceKm: parsed.maxDistanceKm,
      extremeBudget,
      sort: parsed.sort ?? DEFAULT_SEARCH_PARAMS.sort,
      deal: parsed.deal,
    };
  });

function extractRawQueryObject(
  input: RawSearchQueryInput,
): Record<keyof DealsSearchParams, string | undefined> {
  return {
    from: readQueryValue(input, SEARCH_QUERY_KEYS.from),
    to: readQueryValue(input, SEARCH_QUERY_KEYS.to),
    weekend: readQueryValue(input, SEARCH_QUERY_KEYS.weekend),
    window: readQueryValue(input, SEARCH_QUERY_KEYS.window),
    guests: readQueryValue(input, SEARCH_QUERY_KEYS.guests),
    directOnly: readQueryValue(input, SEARCH_QUERY_KEYS.directOnly),
    minRating: readQueryValue(input, SEARCH_QUERY_KEYS.minRating),
    maxBudget: readQueryValue(input, SEARCH_QUERY_KEYS.maxBudget),
    maxDistanceKm: readQueryValue(input, SEARCH_QUERY_KEYS.maxDistanceKm),
    extremeBudget: readQueryValue(input, SEARCH_QUERY_KEYS.extremeBudget),
    sort: readQueryValue(input, SEARCH_QUERY_KEYS.sort),
    deal: readQueryValue(input, SEARCH_QUERY_KEYS.deal),
  };
}

/**
 * Strictly validates URL/API query parameters. Throws ZodError on invalid values.
 */
export function parseDealsSearchQuery(
  input: RawSearchQueryInput,
): DealsSearchParams {
  return DealsSearchQuerySchema.parse(extractRawQueryObject(input));
}

/**
 * Resiliently parses URL search parameters for UI navigation, falling back to
 * defaults per invalid field rather than throwing on hand-edited URLs.
 */
export function parseSearchParamsWithDefaults(
  input: RawSearchQueryInput,
): DealsSearchParams {
  const raw = extractRawQueryObject(input);
  const strict = DealsSearchQuerySchema.safeParse(raw);
  if (strict.success) {
    return strict.data;
  }

  const from = QueryFromSchema.safeParse(raw.from);
  const to = QueryToSchema.safeParse(raw.to);
  const weekend = QueryWeekendSchema.safeParse(raw.weekend);
  const window = QueryWindowSchema.safeParse(raw.window);
  const guests = QueryGuestsSchema.safeParse(raw.guests);
  const directOnly = QueryBooleanSchema.safeParse(raw.directOnly);
  const minRating = QueryOptionalNumberSchema.pipe(
    z.number().min(0).max(10).optional(),
  ).safeParse(raw.minRating);
  const maxBudget = QueryOptionalNumberSchema.pipe(
    z.number().positive().optional(),
  ).safeParse(raw.maxBudget);
  const maxDistanceKm = QueryOptionalNumberSchema.pipe(
    z.number().positive().max(50).optional(),
  ).safeParse(raw.maxDistanceKm);
  const extremeBudget = QueryBooleanSchema.safeParse(raw.extremeBudget);
  const sort = QuerySortSchema.safeParse(raw.sort);
  const deal = QueryOptionalStringSchema.safeParse(raw.deal);

  const weekendValue = weekend.success ? weekend.data : undefined;
  const windowFromWeekend = weekendValue
    ? (weekendValue.split("_")[1] as WeekendWindow)
    : undefined;
  const extremeBudgetValue =
    (extremeBudget.success ? extremeBudget.data : undefined) ??
    DEFAULT_SEARCH_PARAMS.extremeBudget;
  const defaultMinRating = extremeBudgetValue
    ? 0
    : DEFAULT_SEARCH_PARAMS.minRating;

  return {
    from: (from.success ? from.data : undefined) ?? DEFAULT_SEARCH_PARAMS.from,
    to: (to.success ? to.data : undefined) ?? DEFAULT_SEARCH_PARAMS.to,
    weekend: weekendValue,
    window:
      (window.success ? window.data : undefined) ??
      windowFromWeekend ??
      DEFAULT_SEARCH_PARAMS.window,
    guests:
      (guests.success ? guests.data : undefined) ?? DEFAULT_SEARCH_PARAMS.guests,
    directOnly:
      (directOnly.success ? directOnly.data : undefined) ??
      DEFAULT_SEARCH_PARAMS.directOnly,
    minRating:
      (minRating.success ? minRating.data : undefined) ?? defaultMinRating,
    maxBudget: maxBudget.success ? maxBudget.data : undefined,
    maxDistanceKm: maxDistanceKm.success ? maxDistanceKm.data : undefined,
    extremeBudget: extremeBudgetValue,
    sort: (sort.success ? sort.data : undefined) ?? DEFAULT_SEARCH_PARAMS.sort,
    deal: deal.success ? deal.data : undefined,
  };
}

/**
 * Serializes ONLY non-default search parameters to short, lowercase query keys.
 * Returns an empty URLSearchParams instance when all values match defaults.
 */
export function serializeDealsSearchParams(
  params: Partial<DealsSearchParams>,
): URLSearchParams {
  const merged = DealsSearchParamsSchema.parse({
    ...DEFAULT_SEARCH_PARAMS,
    ...params,
  });

  const query = new URLSearchParams();

  if (merged.from !== DEFAULT_SEARCH_PARAMS.from) {
    query.set(SEARCH_QUERY_KEYS.from, merged.from);
  }
  if (merged.to !== DEFAULT_SEARCH_PARAMS.to) {
    query.set(SEARCH_QUERY_KEYS.to, merged.to);
  }
  if (merged.weekend) {
    query.set(SEARCH_QUERY_KEYS.weekend, merged.weekend);
  } else if (merged.window !== DEFAULT_SEARCH_PARAMS.window) {
    query.set(SEARCH_QUERY_KEYS.window, merged.window);
  }
  if (merged.guests !== DEFAULT_SEARCH_PARAMS.guests) {
    query.set(SEARCH_QUERY_KEYS.guests, String(merged.guests));
  }
  if (merged.directOnly) {
    query.set(SEARCH_QUERY_KEYS.directOnly, "1");
  }
  const defaultMinRating = merged.extremeBudget
    ? 0
    : DEFAULT_SEARCH_PARAMS.minRating;
  if (merged.minRating !== defaultMinRating) {
    query.set(SEARCH_QUERY_KEYS.minRating, String(merged.minRating));
  }
  if (merged.maxBudget !== undefined) {
    query.set(SEARCH_QUERY_KEYS.maxBudget, String(merged.maxBudget));
  }
  if (
    merged.maxDistanceKm !== undefined &&
    (merged.extremeBudget ||
      merged.maxDistanceKm !== QUALITY_FLOOR_MAX_DISTANCE_KM)
  ) {
    query.set(SEARCH_QUERY_KEYS.maxDistanceKm, String(merged.maxDistanceKm));
  }
  if (merged.extremeBudget) {
    query.set(SEARCH_QUERY_KEYS.extremeBudget, "1");
  }
  if (merged.sort !== DEFAULT_SEARCH_PARAMS.sort) {
    query.set(SEARCH_QUERY_KEYS.sort, merged.sort);
  }
  if (merged.deal) {
    query.set(SEARCH_QUERY_KEYS.deal, merged.deal);
  }

  return query;
}

/**
 * Builds a clean route URL, returning bare `pathname` (e.g. `/`) when all
 * parameters match defaults.
 */
export function buildDealsUrl(
  pathname: string,
  params: Partial<DealsSearchParams>,
): string {
  const query = serializeDealsSearchParams(params).toString();
  return query ? `${pathname}?${query}` : pathname;
}

export const DealsApiResponseSchema = z.object({
  deals: z.array(WeekendDealSchema),
  trapAlerts: z.array(TrapAlertSchema),
  meta: z.object({
    originIata: IataCodeSchema,
    totalCount: z.number().int().min(0),
    cachedAt: IsoDateTimeSchema,
    source: z.enum(["cache", "database", "mock"]),
  }),
});
export type DealsApiResponse = z.infer<typeof DealsApiResponseSchema>;
