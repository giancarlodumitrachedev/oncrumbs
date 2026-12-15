import { createHash, timingSafeEqual } from "node:crypto";
import { getCronEnv, isEnvValidationError, type EnvInput } from "@/lib/env";

export type CronAuthResult =
  | { ok: true; source: "authorization" | "x-cron-secret" }
  | { ok: false; status: 401 | 503; error: string };

function sha256Digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/**
 * Compares two secrets in constant time without leaking length differences.
 */
export function constantTimeSecretEquals(
  provided: string,
  expected: string,
): boolean {
  const providedHash = sha256Digest(provided);
  const expectedHash = sha256Digest(expected);
  return timingSafeEqual(providedHash, expectedHash);
}

function extractHeaderSecret(headers: Headers): {
  secret: string;
  source: "authorization" | "x-cron-secret";
} | null {
  const authorization = headers.get("authorization")?.trim();
  if (authorization) {
    const match = /^Bearer\s+(.+)$/i.exec(authorization);
    const token = match?.[1]?.trim();
    if (token) {
      return { secret: token, source: "authorization" };
    }
  }

  const cronHeader = headers.get("x-cron-secret")?.trim();
  if (cronHeader) {
    return { secret: cronHeader, source: "x-cron-secret" };
  }

  return null;
}

/**
 * Verifies an incoming cron request against `CRON_SECRET` using header-only
 * credentials (`Authorization: Bearer <secret>` or `X-Cron-Secret: <secret>`).
 * Query-string secrets are intentionally ignored so credentials never enter URL logs.
 */
export function verifyCronRequest(
  request: Pick<Request, "headers">,
  rawEnv?: EnvInput,
): CronAuthResult {
  let expectedSecret: string;
  try {
    expectedSecret = getCronEnv(rawEnv).secret;
  } catch (error) {
    if (isEnvValidationError(error)) {
      return {
        ok: false,
        status: 503,
        error: "Cron authentication is not configured.",
      };
    }
    return {
      ok: false,
      status: 503,
      error: "Cron authentication configuration failed.",
    };
  }

  const extracted = extractHeaderSecret(request.headers);
  if (!extracted) {
    return {
      ok: false,
      status: 401,
      error: "Missing cron authorization header.",
    };
  }

  if (!constantTimeSecretEquals(extracted.secret, expectedSecret)) {
    return {
      ok: false,
      status: 401,
      error: "Invalid cron authorization token.",
    };
  }

  return { ok: true, source: extracted.source };
}
