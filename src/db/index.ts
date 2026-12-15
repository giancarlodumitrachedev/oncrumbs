import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";
import { schema } from "./schema";

export type DbSchema = typeof schema;
export type Database = NodePgDatabase<DbSchema> & {
  $client: Pool;
};

const DEFAULT_POOL_MAX = 10;
const MIN_POOL_MAX = 1;
const MAX_POOL_MAX = 50;
const DEFAULT_IDLE_TIMEOUT_MS = 30_000;
const DEFAULT_CONNECTION_TIMEOUT_MS = 5_000;

interface GlobalDbState {
  pool?: Pool;
  db?: Database;
}

const GLOBAL_DB_KEY = Symbol.for("oncrumbs.db.state");

function getGlobalDbState(): GlobalDbState {
  const globalRecord = globalThis as Record<symbol, GlobalDbState | undefined>;
  if (!globalRecord[GLOBAL_DB_KEY]) {
    globalRecord[GLOBAL_DB_KEY] = {};
  }
  return globalRecord[GLOBAL_DB_KEY];
}

/**
 * Validates that a PostgreSQL connection string uses `postgres://` or
 * `postgresql://` and specifies a host. Never includes credentials in errors.
 */
export function validateDatabaseUrl(rawUrl: string | undefined): string {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    throw new Error(
      "DATABASE_URL is not configured. Set a PostgreSQL connection string before querying the database.",
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      "DATABASE_URL is not a valid URL. Expected a postgres:// or postgresql:// connection string.",
    );
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error(
      `DATABASE_URL must use postgres:// or postgresql:// (received ${parsed.protocol}).`,
    );
  }

  if (!parsed.hostname) {
    throw new Error("DATABASE_URL must include a database hostname.");
  }

  return trimmed;
}

export function getDatabaseUrl(
  env: Readonly<Record<string, string | undefined>> = process.env,
): string {
  return validateDatabaseUrl(env.DATABASE_URL);
}

export function isDatabaseConfigured(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  try {
    validateDatabaseUrl(env.DATABASE_URL);
    return true;
  } catch {
    return false;
  }
}

function resolvePoolMax(rawMax: string | undefined): number {
  const trimmed = rawMax?.trim();
  if (!trimmed) {
    return DEFAULT_POOL_MAX;
  }

  if (!/^\d+$/.test(trimmed)) {
    throw new Error(
      `DATABASE_POOL_MAX must be an integer between ${MIN_POOL_MAX} and ${MAX_POOL_MAX}.`,
    );
  }

  const parsed = Number(trimmed);
  if (parsed < MIN_POOL_MAX || parsed > MAX_POOL_MAX) {
    throw new Error(
      `DATABASE_POOL_MAX must be an integer between ${MIN_POOL_MAX} and ${MAX_POOL_MAX}.`,
    );
  }

  return parsed;
}

function resolveSslOption(
  rawSsl: string | undefined,
): PoolConfig["ssl"] | undefined {
  const normalized = rawSsl?.trim().toLowerCase();
  if (!normalized) {
    return undefined;
  }

  if (normalized === "false" || normalized === "0" || normalized === "disable") {
    return false;
  }

  if (normalized === "true" || normalized === "1" || normalized === "require") {
    return { rejectUnauthorized: true };
  }

  throw new Error(
    'DATABASE_SSL must be one of "require", "true", "disable", or "false".',
  );
}

/**
 * Builds a production-safe `pg.PoolConfig`. When `DATABASE_SSL` is unset, `ssl`
 * is omitted so `pg` natively honors `?sslmode=` parameters in `DATABASE_URL`.
 */
export function createPoolConfig(
  connectionString: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): PoolConfig {
  const validatedUrl = validateDatabaseUrl(connectionString);
  const ssl = resolveSslOption(env.DATABASE_SSL);

  return {
    connectionString: validatedUrl,
    max: resolvePoolMax(env.DATABASE_POOL_MAX),
    idleTimeoutMillis: DEFAULT_IDLE_TIMEOUT_MS,
    connectionTimeoutMillis: DEFAULT_CONNECTION_TIMEOUT_MS,
    allowExitOnIdle: true,
    ...(ssl !== undefined ? { ssl } : {}),
  };
}

/**
 * Creates a standalone Drizzle PostgreSQL client bound to an explicit `Pool` or
 * connection string (useful for isolated tests and CLI scripts).
 */
export function createDb(
  poolOrUrl: Pool | string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): Database {
  const pool =
    typeof poolOrUrl === "string"
      ? new Pool(createPoolConfig(poolOrUrl, env))
      : poolOrUrl;
  return drizzle({ client: pool, schema });
}

/**
 * Returns the process-wide singleton `pg.Pool` (HMR-safe via `globalThis`).
 */
export function getPool(): Pool {
  const state = getGlobalDbState();
  if (!state.pool) {
    state.pool = new Pool(createPoolConfig(getDatabaseUrl()));
  }
  return state.pool;
}

/**
 * Returns the process-wide singleton Drizzle `Database` client.
 */
export function getDb(): Database {
  const state = getGlobalDbState();
  if (!state.db) {
    state.db = drizzle({ client: getPool(), schema });
  }
  return state.db;
}

/**
 * Gracefully drains and resets the singleton PostgreSQL pool.
 */
export async function closeDb(): Promise<void> {
  const state = getGlobalDbState();
  const activePool = state.pool;
  state.pool = undefined;
  state.db = undefined;
  if (activePool) {
    await activePool.end();
  }
}

/**
 * Lazy singleton Drizzle handle. Accessing properties triggers pool creation on
 * demand so importing `@/db` never crashes builds or mock-mode unit tests when
 * `DATABASE_URL` is unset.
 */
export const db: Database = new Proxy({} as Database, {
  get(_target, prop) {
    if (prop === "then") {
      return undefined;
    }
    if (prop === Symbol.toStringTag) {
      return "OnCrumbsDatabase";
    }
    const instance = getDb();
    const value: unknown = Reflect.get(instance, prop, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

export { schema };
export * from "./schema";
