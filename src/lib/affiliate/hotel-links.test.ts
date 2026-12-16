import { describe, expect, it } from "vitest";
import { EnvValidationError } from "@/lib/env";
import { curateWeekendHotels } from "@/lib/hotels/curate";
import { AffiliateUrlSchema, type CityDestination } from "@/types/deal";
import {
  buildHotelAffiliateLink,
  buildHotelAffiliateLinkFromEnv,
  buildHotelSubId,
  buildHotelTargetUrl,
  createHotelAffiliateUrlBuilder,
  HOTEL_AFFILIATE_CURRENCY,
  injectSubIdIntoHotelLink,
  injectSubIdIntoHotelLinkFromEnv,
  TRAVELPAYOUTS_BOOKING_PROGRAM_ID,
} from "./hotel-links";

const PORTO: CityDestination = {
  slug: "porto",
  name: "Porto",
  country: "Portugal",
  iata: "OPO",
  imageUrl: "/images/cities/porto.jpg",
  centerLat: 41.1579,
  centerLng: -8.6291,
  avgWeekendTotalEur: 175,
};

describe("Hotel sub_id builder & URL parameter sanitization", () => {
  it("composes deterministic lowercase sub_id tags from UTM, city, tier, and window metadata", () => {
    const subId = buildHotelSubId({
      source: "TikTok",
      campaign: "Rocco Porto Trap & Reel!",
      content: "vid#09",
      placement: "drawer",
      citySlug: "porto",
      hotelTier: "value",
      weekendWindow: "fri-sun",
    });

    expect(subId).toBe(
      "oc_tiktok_rocco_porto_trap_reel_vid_09_drawer_porto_value_fri_sun",
    );
    expect(buildHotelSubId({})).toBeUndefined();

    const truncated = buildHotelSubId(
      { source: "instagram", campaign: "very_long_weekend_campaign_name" },
      24,
    );
    expect(truncated).toBe("oc_instagram_very_long_w");
    expect(truncated!.length).toBeLessThanOrEqual(24);
    expect(truncated).toMatch(/^[a-z0-9_]+$/);
  });

  it("builds EUR Booking.com property URLs from slugs and search URLs from hotel + city names", () => {
    const propertyUrl = buildHotelTargetUrl({
      hotelName: "Ribeira Charm Hotel",
      cityName: "Porto",
      country: "Portugal",
      propertySlug: "ribeira-charm.html",
      checkInDate: "2027-01-15",
      checkOutDate: "2027-01-17",
      adults: 2,
      rooms: 1,
    });

    const parsedProp = new URL(propertyUrl);
    expect(parsedProp.origin).toBe("https://www.booking.com");
    expect(parsedProp.pathname).toBe("/hotel/pt/ribeira-charm.html");
    expect(parsedProp.searchParams.get("checkin")).toBe("2027-01-15");
    expect(parsedProp.searchParams.get("checkout")).toBe("2027-01-17");
    expect(parsedProp.searchParams.get("group_adults")).toBe("2");
    expect(parsedProp.searchParams.get("no_rooms")).toBe("1");
    expect(parsedProp.searchParams.get("selected_currency")).toBe(
      HOTEL_AFFILIATE_CURRENCY,
    );

    // Embedded country/slug format works without separate country
    const embeddedUrl = buildHotelTargetUrl({
      hotelName: "Kazimierz Corner",
      cityName: "Krakow",
      propertySlug: "pl/kazimierz-corner",
      checkInDate: "2027-01-15",
      checkOutDate: "2027-01-18",
      adults: 1,
    });
    expect(new URL(embeddedUrl).pathname).toBe("/hotel/pl/kazimierz-corner.html");
    expect(new URL(embeddedUrl).searchParams.get("group_adults")).toBe("1");

    // Search fallback properly URL-encodes spaces and diacritics
    const searchUrl = buildHotelTargetUrl({
      hotelName: "Hôtel Café & Spa Zürich",
      cityName: "Zürich",
      checkInDate: "2027-01-15",
      checkOutDate: "2027-01-17",
      adults: 2,
    });
    const parsedSearch = new URL(searchUrl);
    expect(parsedSearch.pathname).toBe("/searchresults.html");
    expect(parsedSearch.searchParams.get("ss")).toBe(
      "Hôtel Café & Spa Zürich, Zürich",
    );
    expect(parsedSearch.searchParams.get("selected_currency")).toBe("EUR");
  });

  it("strips untrusted affiliate/currency params from upstream sourceUrl and blocks malicious URLs and slugs", () => {
    const cleaned = buildHotelTargetUrl({
      hotelName: "Ribeira Charm",
      cityName: "Porto",
      checkInDate: "2027-01-15",
      checkOutDate: "2027-01-17",
      adults: 2,
      sourceUrl:
        "https://booking.com/hotel/pt/ribeira-charm.html?aid=attacker&label=hijack&token=secret&selected_currency=USD&checkin=2020-01-01&keep_room=deluxe",
    });

    const parsed = new URL(cleaned);
    expect(parsed.origin).toBe("https://www.booking.com");
    expect(parsed.pathname).toBe("/hotel/pt/ribeira-charm.html");
    expect(parsed.searchParams.get("aid")).toBeNull();
    expect(parsed.searchParams.get("label")).toBeNull();
    expect(parsed.searchParams.get("token")).toBeNull();
    expect(parsed.searchParams.get("selected_currency")).toBe("EUR");
    expect(parsed.searchParams.get("checkin")).toBe("2027-01-15");
    expect(parsed.searchParams.get("checkout")).toBe("2027-01-17");
    expect(parsed.searchParams.get("keep_room")).toBe("deluxe");

    const badSourceUrls = [
      "http://www.booking.com/hotel/pt/ribeira-charm.html",
      "https://evil.example/hotel/pt/ribeira-charm.html",
      "//www.booking.com/hotel/pt/ribeira-charm.html",
      "javascript:alert(1)",
      "https://user:pass@www.booking.com/hotel/pt/ribeira-charm.html",
      "https://tp.media/r?u=https://www.booking.com",
    ];

    for (const badUrl of badSourceUrls) {
      expect(() =>
        buildHotelTargetUrl({
          hotelName: "Ribeira Charm",
          cityName: "Porto",
          checkInDate: "2027-01-15",
          checkOutDate: "2027-01-17",
          sourceUrl: badUrl,
        }),
      ).toThrow();
    }

    // Traversal slug & invalid dates rejected
    expect(() =>
      buildHotelTargetUrl({
        hotelName: "Ribeira Charm",
        cityName: "Porto",
        country: "Portugal",
        propertySlug: "../../etc/passwd",
        checkInDate: "2027-01-15",
        checkOutDate: "2027-01-17",
      }),
    ).toThrow();

    expect(() =>
      buildHotelTargetUrl({
        hotelName: "Ribeira Charm",
        cityName: "Porto",
        checkInDate: "2027-01-17",
        checkOutDate: "2027-01-17",
      }),
    ).toThrow();
  });
});

describe("Hotel affiliate deep-link generator (booking, redirector, custom, env, click-time)", () => {
  it("builds direct Booking.com tracked links with aid and sanitized label sub_id", () => {
    const built = buildHotelAffiliateLink({
      hotelName: "Casa da Ribeira",
      cityName: "Porto",
      country: "Portugal",
      propertySlug: "casa-da-ribeira",
      checkInDate: "2027-01-15",
      checkOutDate: "2027-01-17",
      adults: 2,
      affiliateId: "818288",
      subId: {
        source: "tiktok",
        campaign: "porto-weekend&injected=1",
        citySlug: "porto",
        hotelTier: "value",
        weekendWindow: "fri-sun",
      },
    });

    expect(built.mode).toBe("booking");
    expect(built.subIdParamName).toBe("label");
    expect(built.affiliateId).toBe("818288");
    expect(built.subId).toBe(
      "oc_tiktok_porto_weekend_injected_1_porto_value_fri_sun",
    );
    expect(() => AffiliateUrlSchema.parse(built.url)).not.toThrow();

    const parsed = new URL(built.url);
    expect(parsed.origin).toBe("https://www.booking.com");
    expect(parsed.pathname).toBe("/hotel/pt/casa-da-ribeira.html");
    expect(parsed.searchParams.get("aid")).toBe("818288");
    expect(parsed.searchParams.get("label")).toBe(built.subId);
    expect(parsed.searchParams.get("selected_currency")).toBe("EUR");
    expect(parsed.searchParams.get("group_adults")).toBe("2");
  });

  it("wraps hotel target URLs in tp.media/r with marker, trs, programId, and sub_id in redirector mode", () => {
    const built = buildHotelAffiliateLink({
      hotelName: "Hotel Stary Rynek House",
      cityName: "Krakow",
      country: "Poland",
      propertySlug: "stary-rynek-house",
      checkInDate: "2027-01-15",
      checkOutDate: "2027-01-17",
      adults: 1,
      marker: "512345",
      trs: "301999",
      subId: "tiktok_krakow_budget",
    });

    expect(built.mode).toBe("redirector");
    expect(built.subIdParamName).toBe("sub_id");
    expect(built.marker).toBe("512345");
    expect(built.trs).toBe("301999");

    const parsed = new URL(built.url);
    expect(parsed.origin).toBe("https://tp.media");
    expect(parsed.pathname).toBe("/r");
    expect(parsed.searchParams.get("marker")).toBe("512345");
    expect(parsed.searchParams.get("trs")).toBe("301999");
    expect(parsed.searchParams.get("p")).toBe(TRAVELPAYOUTS_BOOKING_PROGRAM_ID);
    expect(parsed.searchParams.get("sub_id")).toBe("tiktok_krakow_budget");

    const nestedTarget = new URL(parsed.searchParams.get("u")!);
    expect(nestedTarget.origin).toBe("https://www.booking.com");
    expect(nestedTarget.pathname).toBe("/hotel/pl/stary-rynek-house.html");
    expect(nestedTarget.searchParams.get("group_adults")).toBe("1");
    expect(nestedTarget.searchParams.get("selected_currency")).toBe("EUR");
  });

  it("builds custom affiliate redirect URLs pre-filled with property, dates, adults, EUR, and sub_id", () => {
    const built = buildHotelAffiliateLink({
      hotelName: "Baixa Central Suites",
      cityName: "Porto",
      providerHotelId: "lp_opo_99",
      checkInDate: "2027-01-15",
      checkOutDate: "2027-01-18",
      adults: 2,
      rooms: 1,
      affiliateId: "oncrumbs_stay_01",
      affiliateBaseUrl: "https://stays.partner.example/book?token=strip_me",
      subId: "ig_reels_porto_upgrade",
    });

    expect(built.mode).toBe("custom");
    expect(built.subIdParamName).toBe("sub_id");
    const parsed = new URL(built.url);
    expect(parsed.origin).toBe("https://stays.partner.example");
    expect(parsed.pathname).toBe("/book");
    expect(parsed.searchParams.get("token")).toBeNull();
    expect(parsed.searchParams.get("hotel_id")).toBe("lp_opo_99");
    expect(parsed.searchParams.get("property")).toBe("Baixa Central Suites");
    expect(parsed.searchParams.get("city")).toBe("Porto");
    expect(parsed.searchParams.get("checkin")).toBe("2027-01-15");
    expect(parsed.searchParams.get("checkout")).toBe("2027-01-18");
    expect(parsed.searchParams.get("adults")).toBe("2");
    expect(parsed.searchParams.get("rooms")).toBe("1");
    expect(parsed.searchParams.get("currency")).toBe("EUR");
    expect(parsed.searchParams.get("affiliate_id")).toBe("oncrumbs_stay_01");
    expect(parsed.searchParams.get("sub_id")).toBe("ig_reels_porto_upgrade");
  });

  it("constructs links from validated server env and integrates cleanly with curateWeekendHotels", () => {
    expect(() =>
      buildHotelAffiliateLinkFromEnv(
        {
          hotelName: "Casa Porto",
          cityName: "Porto",
          checkInDate: "2027-01-15",
          checkOutDate: "2027-01-17",
        },
        {},
      ),
    ).toThrow(EnvValidationError);

    const fromBookingEnv = buildHotelAffiliateLinkFromEnv(
      {
        hotelName: "Casa Porto",
        cityName: "Porto",
        country: "Portugal",
        propertySlug: "casa-porto",
        checkInDate: "2027-01-15",
        checkOutDate: "2027-01-17",
        adults: 2,
        subId: "env_test",
      },
      { HOTEL_AFFILIATE_ID: "900123" },
    );
    expect(fromBookingEnv.mode).toBe("booking");
    expect(new URL(fromBookingEnv.url).searchParams.get("aid")).toBe("900123");

    const fromTpEnv = buildHotelAffiliateLinkFromEnv(
      {
        hotelName: "Casa Porto",
        cityName: "Porto",
        checkInDate: "2027-01-15",
        checkOutDate: "2027-01-17",
        subId: "tp_hotel_env",
      },
      { TRAVELPAYOUTS_MARKER: "512345", TRAVELPAYOUTS_TRS: "301999" },
    );
    expect(fromTpEnv.mode).toBe("redirector");
    expect(new URL(fromTpEnv.url).hostname).toBe("tp.media");

    // Direct integration with Phase 32 curateWeekendHotels hook
    const curated = curateWeekendHotels(
      [
        {
          provider: "stayingapi",
          providerHotelId: "ribeira-charm",
          name: "Ribeira Charm Hotel",
          partnerName: "Booking.com",
          platform: "booking",
          stars: 4,
          rating: 8.8,
          reviewCount: 410,
          latitude: 41.1412,
          longitude: -8.6135,
          countryCode: "PT",
          sourceUrl: "https://www.booking.com/hotel/pt/ribeira-charm.html",
          priceTotalEur: 184,
          pricePerNightEur: 92,
          nights: 2,
          amenities: ["wifi"],
        },
      ],
      {
        city: PORTO,
        checkInDate: "2027-01-15",
        checkOutDate: "2027-01-17",
        guests: 2,
        foundAt: "2026-12-16T09:00:00.000Z",
        buildAffiliateUrl: createHotelAffiliateUrlBuilder({
          affiliateId: "818288",
          defaultSubIdParts: { source: "cron", placement: "sync" },
        }),
      },
    );

    const curatedUrl = new URL(curated.offers[0].affiliateUrl);
    expect(curatedUrl.origin).toBe("https://www.booking.com");
    expect(curatedUrl.pathname).toBe("/hotel/pt/ribeira-charm.html");
    expect(curatedUrl.searchParams.get("aid")).toBe("818288");
    expect(curatedUrl.searchParams.get("label")).toBe(
      "oc_cron_sync_porto_value",
    );
    expect(curatedUrl.searchParams.get("selected_currency")).toBe("EUR");
  });

  it("injects click-time sub_id safely across allowed hotel hosts and blocks untrusted redirects", () => {
    const bookingUpdated = injectSubIdIntoHotelLink(
      "https://www.booking.com/hotel/pt/ribeira-charm.html?aid=818288&label=old_tag&selected_currency=EUR",
      { source: "tiktok", campaign: "rocco_jan", citySlug: "porto" },
    );
    expect(bookingUpdated.subIdParamName).toBe("label");
    expect(new URL(bookingUpdated.url).searchParams.get("label")).toBe(
      "oc_tiktok_rocco_jan_porto",
    );

    const tpUpdated = injectSubIdIntoHotelLink(
      "https://tp.media/r?marker=512345&trs=301999&p=2076&u=https%3A%2F%2Fwww.booking.com%2Fhotel%2Fpt%2Fribeira-charm.html&sub_id=old",
      "tiktok_click_01",
    );
    expect(tpUpdated.subIdParamName).toBe("sub_id");
    expect(new URL(tpUpdated.url).searchParams.get("sub_id")).toBe(
      "tiktok_click_01",
    );

    const customFromEnv = injectSubIdIntoHotelLinkFromEnv(
      "https://stays.partner.example/book?hotel_id=lp_1&currency=EUR",
      "reels_click_02",
      { HOTEL_AFFILIATE_BASE_URL: "https://stays.partner.example/book" },
    );
    expect(customFromEnv.subIdParamName).toBe("sub_id");
    expect(new URL(customFromEnv.url).searchParams.get("sub_id")).toBe(
      "reels_click_02",
    );

    // Block untrusted hosts, HTTP downgrade, wrong tp.media path, and nested open redirects
    const blockedUrls = [
      "http://www.booking.com/hotel/pt/ribeira-charm.html",
      "https://evil.example/hotel/pt/ribeira-charm.html",
      "https://tp.media/other?u=https://www.booking.com",
      "https://tp.media/r?u=https://evil.example/phish",
      "https://tp.media/r?u=https://tp.media/r",
    ];
    for (const url of blockedUrls) {
      expect(() => injectSubIdIntoHotelLink(url, "valid_sub_id")).toThrow();
    }
  });
});
