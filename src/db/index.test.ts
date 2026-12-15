import { afterEach, describe, expect, it } from "vitest";
import {
  airports,
  closeDb,
  createDb,
  createPoolConfig,
  db,
  getDatabaseUrl,
  getDb,
  getPool,
  isDatabaseConfigured,
  validateDatabaseUrl,
} from "./index";

const TEST_POSTGRES_URL = "postgresql://rocco:secret-pass@localhost:5432/oncrumbs";
const originalDatabaseUrl = process.env.DATABASE_URL;
const originalDatabaseSsl = process.env.DATABASE_SSL;
const originalDatabasePoolMax = process.env.DATABASE_POOL_MAX;

afterEach(async () => {
  await closeDb();

  if (originalDatabaseUrl === undefined) {
    delete process.env.DATABASE_URL;
  } else {
    process.env.DATABASE_URL = originalDatabaseUrl;
  }

  if (originalDatabaseSsl === undefined) {
    delete process.env.DATABASE_SSL;
  } else {
    process.env.DATABASE_SSL = originalDatabaseSsl;
  }

  if (originalDatabasePoolMax === undefined) {
    delete process.env.DATABASE_POOL_MAX;
  } else {
    process.env.DATABASE_POOL_MAX = originalDatabasePoolMax;
  }
});

describe("PostgreSQL Drizzle client configuration", () => {
  it("validates DATABASE_URL without leaking embedded credentials", () => {
    expect(validateDatabaseUrl(`  ${TEST_POSTGRES_URL}  `)).toBe(
      TEST_POSTGRES_URL,
    );
    expect(
      validateDatabaseUrl("postgres://user:pw@db.example.com/oncrumbs?sslmode=require"),
    ).toBe("postgres://user:pw@db.example.com/oncrumbs?sslmode=require");

    expect(() => validateDatabaseUrl(undefined)).toThrow(/DATABASE_URL/i);
    expect(() => validateDatabaseUrl("   ")).toThrow(/DATABASE_URL/i);
    expect(() => validateDatabaseUrl("not a url")).toThrow(/valid URL/i);

    let thrownMessage = "";
    try {
      validateDatabaseUrl("mysql://admin:super-secret-token@db.internal:3306/app");
    } catch (error) {
      thrownMessage = error instanceof Error ? error.message : String(error);
    }
    expect(thrownMessage).toContain("postgres:// or postgresql://");
    expect(thrownMessage).not.toContain("super-secret-token");
  });

  it("reports whether DATABASE_URL is configured via isDatabaseConfigured", () => {
    expect(isDatabaseConfigured({})).toBe(false);
    expect(isDatabaseConfigured({ DATABASE_URL: "https://example.com" })).toBe(
      false,
    );
    expect(isDatabaseConfigured({ DATABASE_URL: TEST_POSTGRES_URL })).toBe(true);
    expect(getDatabaseUrl({ DATABASE_URL: TEST_POSTGRES_URL })).toBe(
      TEST_POSTGRES_URL,
    );
  });

  it("builds safe pg.PoolConfig defaults and honors explicit env overrides", () => {
    const defaultConfig = createPoolConfig(TEST_POSTGRES_URL, {});
    expect(defaultConfig).toEqual({
      connectionString: TEST_POSTGRES_URL,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      allowExitOnIdle: true,
    });
    expect("ssl" in defaultConfig).toBe(false);

    const sslRequired = createPoolConfig(TEST_POSTGRES_URL, {
      DATABASE_SSL: "require",
      DATABASE_POOL_MAX: "20",
    });
    expect(sslRequired.max).toBe(20);
    expect(sslRequired.ssl).toEqual({ rejectUnauthorized: true });

    const sslDisabled = createPoolConfig(TEST_POSTGRES_URL, {
      DATABASE_SSL: "false",
    });
    expect(sslDisabled.ssl).toBe(false);

    expect(() =>
      createPoolConfig(TEST_POSTGRES_URL, { DATABASE_POOL_MAX: "0" }),
    ).toThrow(/DATABASE_POOL_MAX/);
    expect(() =>
      createPoolConfig(TEST_POSTGRES_URL, { DATABASE_POOL_MAX: "99" }),
    ).toThrow(/DATABASE_POOL_MAX/);
    expect(() =>
      createPoolConfig(TEST_POSTGRES_URL, { DATABASE_POOL_MAX: "ten" }),
    ).toThrow(/DATABASE_POOL_MAX/);
    expect(() =>
      createPoolConfig(TEST_POSTGRES_URL, { DATABASE_SSL: "invalid" }),
    ).toThrow(/DATABASE_SSL/);
  });

  it("remains lazy when DATABASE_URL is unset and does not masquerade as a thenable", async () => {
    delete process.env.DATABASE_URL;

    await expect(Promise.resolve(db)).resolves.toBe(db);
    expect(Object.prototype.toString.call(db)).toBe("[object OnCrumbsDatabase]");
    expect(() => db.select()).toThrow(/DATABASE_URL is not configured/i);
  });

  it("reuses singleton pool and Drizzle client until closeDb() resets them", async () => {
    process.env.DATABASE_URL = TEST_POSTGRES_URL;

    const firstPool = getPool();
    const secondPool = getPool();
    expect(firstPool).toBe(secondPool);

    const firstDb = getDb();
    const secondDb = getDb();
    expect(firstDb).toBe(secondDb);

    // Lazy proxy exposes typed Drizzle query builders and relational API
    const query = db.select().from(airports).toSQL();
    expect(query.sql).toContain('from "airports"');
    expect(db.query.weekendDeals).toBeDefined();
    expect(db.query.trapAlerts).toBeDefined();

    await closeDb();

    const thirdPool = getPool();
    expect(thirdPool).not.toBe(firstPool);
  });

  it("supports isolated client instances via createDb()", async () => {
    const isolated = createDb(TEST_POSTGRES_URL, { DATABASE_POOL_MAX: "2" });
    const sqlQuery = isolated.select().from(airports).toSQL();
    expect(sqlQuery.sql).toContain('from "airports"');
    expect(isolated.query.airports).toBeDefined();
    await isolated.$client.end();
  });
});
