import { describe, expect, it } from "vitest";
import { EnvValidationError } from "@/lib/env";
import { AffiliateUrlSchema } from "@/types/deal";
import {
  AVIASALES_PROGRAM_ID,
  buildAviasalesSearchUrl,
  buildFlightSubId,
  buildTravelpayoutsFlightLink,
  buildTravelpayoutsFlightLinkFromEnv,
  formatAviasalesDateToken,
  injectSubIdIntoFlightLink,
  sanitizeSubId,
} from "./flight-links";

describe("Travelpayouts sub_id sanitization & attribution builder", () => {
  it("sanitizes arbitrary strings strictly to lowercase Latin alphanumeric and underscore", () => {
    expect(sanitizeSubId("TikTok / Rocco's Pick — Kraków & Zürich!")).toBe(
      "tiktok_rocco_s_pick_krakow_zurich",
    );
    expect(
      sanitizeSubId("utm=bad&marker=999\r\n<script>alert(1)</script>"),
    ).toBe("utm_bad_marker_999_script_alert_1_script");
    expect(sanitizeSubId("   ---///???   ")).toBeUndefined();
    expect(sanitizeSubId("")).toBeUndefined();
    expect(sanitizeSubId(undefined)).toBeUndefined();
  });

  it("enforces maxLength and strips trailing underscores after truncation", () => {
    const truncated = sanitizeSubId("tiktok_campaign_porto_weekend_deal", 16);
    expect(truncated).toBe("tiktok_campaign");
    expect(truncated!.length).toBeLessThanOrEqual(16);
    expect(truncated).toMatch(/^[a-z0-9_]+$/);
  });

  it("composes deterministic structured sub_id tags from UTM and route metadata", () => {
    const subId = buildFlightSubId({
      source: "TikTok",
      campaign: "rocco-porto-jan",
      content: "vid#04",
      placement: "drawer",
      originIata: "MIL",
      destIata: "OPO",
      weekendWindow: "fri-sun",
    });

    expect(subId).toBe(
      "oc_tiktok_rocco_porto_jan_vid_04_drawer_mil_opo_fri_sun",
    );
    expect(buildFlightSubId({})).toBeUndefined();
  });
});

describe("Aviasales search URL & Travelpayouts deep-link builder", () => {
  it("formats DDMM date tokens accurately and constructs EUR search URLs", () => {
    expect(formatAviasalesDateToken("2027-01-15")).toBe("1501");
    expect(formatAviasalesDateToken("2027-08-26")).toBe("2608");

    const url = buildAviasalesSearchUrl({
      originIata: " mil ",
      destIata: "opo",
      departDate: "2027-01-15",
      returnDate: "2027-01-17",
      adults: 2,
    });

    expect(url).toBe(
      "https://www.aviasales.com/search/MIL1501OPO17012?currency=EUR",
    );
  });

  it("preserves upstream searchLinkPath itinerary params while stripping untrusted auth/marker params", () => {
    const url = buildAviasalesSearchUrl({
      originIata: "MIL",
      destIata: "OPO",
      departDate: "2027-01-15",
      returnDate: "2027-01-17",
      searchLinkPath:
        "/search/MIL1501OPO17011?t=FR4512_abc&token=leaked&marker=attacker&sub_id=bad&currency=RUB",
    });

    const parsed = new URL(url);
    expect(parsed.origin).toBe("https://www.aviasales.com");
    expect(parsed.pathname).toBe("/search/MIL1501OPO17011");
    expect(parsed.searchParams.get("t")).toBe("FR4512_abc");
    expect(parsed.searchParams.get("currency")).toBe("EUR");
    expect(parsed.searchParams.get("token")).toBeNull();
    expect(parsed.searchParams.get("marker")).toBeNull();
    expect(parsed.searchParams.get("sub_id")).toBeNull();
  });

  it("blocks open-redirect, protocol-relative, backslash, and path-traversal searchLinkPath payloads", () => {
    const maliciousPaths = [
      "https://evil.example/search/MIL1501OPO17012",
      "//evil.example/search/MIL1501OPO17012",
      "javascript:alert(1)",
      "/search/../../admin?foo=bar",
      "\\evil.example\\search\\abc",
      "/hotels/porto",
    ];

    for (const badPath of maliciousPaths) {
      expect(() =>
        buildAviasalesSearchUrl({
          originIata: "MIL",
          destIata: "OPO",
          departDate: "2027-01-15",
          returnDate: "2027-01-17",
          searchLinkPath: badPath,
        }),
      ).toThrow();
    }
  });

  it("builds properly encoded tp.media/r redirector links when trs is provided", () => {
    const built = buildTravelpayoutsFlightLink({
      originIata: "MIL",
      destIata: "OPO",
      departDate: "2027-01-15",
      returnDate: "2027-01-17",
      adults: 2,
      searchLinkPath: "/search/MIL1501OPO17012?t=FR4512&expected_price=38",
      marker: "512345",
      trs: "301999",
      subId: {
        source: "tiktok",
        campaign: "porto-trap-reel&injected=1",
        placement: "drawer",
        originIata: "MIL",
        destIata: "OPO",
        weekendWindow: "fri-sun",
      },
    });

    expect(built.mode).toBe("redirector");
    expect(built.marker).toBe("512345");
    expect(built.trs).toBe("301999");
    expect(built.subId).toBe(
      "oc_tiktok_porto_trap_reel_injected_1_drawer_mil_opo_fri_sun",
    );
    expect(() => AffiliateUrlSchema.parse(built.url)).not.toThrow();

    const parsed = new URL(built.url);
    expect(parsed.origin).toBe("https://tp.media");
    expect(parsed.pathname).toBe("/r");
    expect(parsed.searchParams.get("marker")).toBe("512345");
    expect(parsed.searchParams.get("trs")).toBe("301999");
    expect(parsed.searchParams.get("p")).toBe(AVIASALES_PROGRAM_ID);
    expect(parsed.searchParams.get("sub_id")).toBe(built.subId);
    expect(parsed.searchParams.get("injected")).toBeNull();

    // `u` decodes cleanly once to the exact Aviasales EUR search URL (no double-encoding)
    const decodedTarget = parsed.searchParams.get("u");
    expect(decodedTarget).toBe(built.targetSearchUrl);
    expect(decodedTarget).toBe(
      "https://www.aviasales.com/search/MIL1501OPO17012?t=FR4512&expected_price=38&currency=EUR",
    );
  });

  it("builds direct Aviasales marker.sub_id links when trs is absent or direct mode is chosen", () => {
    const built = buildTravelpayoutsFlightLink({
      originIata: "ROM",
      destIata: "BUD",
      departDate: "2027-01-16",
      returnDate: "2027-01-18",
      adults: 1,
      marker: "512345",
      subId: "ig_reels_budapest",
    });

    expect(built.mode).toBe("direct");
    const parsed = new URL(built.url);
    expect(parsed.origin).toBe("https://www.aviasales.com");
    expect(parsed.pathname).toBe("/search/ROM1601BUD18011");
    expect(parsed.searchParams.get("currency")).toBe("EUR");
    expect(parsed.searchParams.get("marker")).toBe("512345.ig_reels_budapest");

    const withoutSubId = buildTravelpayoutsFlightLink({
      originIata: "ROM",
      destIata: "BUD",
      departDate: "2027-01-16",
      returnDate: "2027-01-18",
      marker: "512345",
      subId: "!!!", // sanitizes to undefined -> omitted cleanly
    });
    expect(new URL(withoutSubId.url).searchParams.get("marker")).toBe("512345");
    expect(withoutSubId.subId).toBeUndefined();
  });

  it("rejects invalid marker, dates, identical airports, or redirector mode without trs", () => {
    expect(() =>
      buildTravelpayoutsFlightLink({
        originIata: "MIL",
        destIata: "OPO",
        departDate: "2027-01-15",
        returnDate: "2027-01-17",
        marker: "bad&marker=1",
      }),
    ).toThrow();

    expect(() =>
      buildTravelpayoutsFlightLink({
        originIata: "MIL",
        destIata: "MIL",
        departDate: "2027-01-15",
        returnDate: "2027-01-17",
        marker: "512345",
      }),
    ).toThrow();

    expect(() =>
      buildTravelpayoutsFlightLink({
        originIata: "MIL",
        destIata: "OPO",
        departDate: "2027-01-17",
        returnDate: "2027-01-15",
        marker: "512345",
      }),
    ).toThrow();

    expect(() =>
      buildTravelpayoutsFlightLink({
        originIata: "MIL",
        destIata: "OPO",
        departDate: "2027-01-15",
        returnDate: "2027-01-17",
        marker: "512345",
        mode: "redirector",
      }),
    ).toThrow();
  });

  it("reads marker/trs via env helper and safely injects click-time sub_id while blocking untrusted hosts", () => {
    expect(() =>
      buildTravelpayoutsFlightLinkFromEnv(
        {
          originIata: "MIL",
          destIata: "OPO",
          departDate: "2027-01-15",
          returnDate: "2027-01-17",
        },
        {},
      ),
    ).toThrow(EnvValidationError);

    const fromEnv = buildTravelpayoutsFlightLinkFromEnv(
      {
        originIata: "MIL",
        destIata: "OPO",
        departDate: "2027-01-15",
        returnDate: "2027-01-17",
      },
      {
        TRAVELPAYOUTS_MARKER: "512345",
        TRAVELPAYOUTS_TRS: "301999",
      },
    );
    expect(fromEnv.mode).toBe("redirector");

    const updatedRedirect = injectSubIdIntoFlightLink(fromEnv.url, {
      source: "tiktok",
      campaign: "weekend_drop",
    });
    expect(updatedRedirect.subId).toBe("oc_tiktok_weekend_drop");
    expect(new URL(updatedRedirect.url).searchParams.get("sub_id")).toBe(
      "oc_tiktok_weekend_drop",
    );

    const directExisting =
      "https://www.aviasales.com/search/MIL1501OPO17012?currency=EUR&marker=512345.old_sub";
    const updatedDirect = injectSubIdIntoFlightLink(
      directExisting,
      "new_campaign",
    );
    expect(new URL(updatedDirect.url).searchParams.get("marker")).toBe(
      "512345.new_campaign",
    );

    // Reject untrusted hosts or tampered tp.media target `u`
    expect(() =>
      injectSubIdIntoFlightLink("https://evil.example/search/MIL1501OPO17012", "x"),
    ).toThrow(/untrusted flight host/i);

    expect(() =>
      injectSubIdIntoFlightLink(
        "https://tp.media/r?marker=512345&trs=301999&p=4114&u=https%3A%2F%2Fevil.example%2Fphish",
        "x",
      ),
    ).toThrow(/untrusted host/i);

    expect(() =>
      injectSubIdIntoFlightLink("http://www.aviasales.com/search/MIL1501OPO17012", "x"),
    ).toThrow(/https:\/\//i);
  });
});
