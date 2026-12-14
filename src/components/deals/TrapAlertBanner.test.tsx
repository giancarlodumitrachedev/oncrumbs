import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  getTrapAlertSummary,
  selectWorstTrapAlert,
  TrapAlertBanner,
} from "@/components/deals";
import { MOCK_TRAP_ALERTS } from "@/data/mock-deals";

afterEach(cleanup);

const BANNED_COPY_WORDS = [
  "unlock",
  "elevate",
  "seamless",
  "seamlessly",
  "curated",
  "revolutionize",
  "game-changer",
  "delve",
  "embark",
  "tapestry",
  "journey",
  "hassle-free",
  "next-level",
  "supercharge",
  "empower",
  "redefine",
  "leverage",
  "effortless",
  "effortlessly",
  "cutting-edge",
  "vibrant",
];

describe("trap-alert helpers", () => {
  it("selects the highest-severity trap for the active origin and filters by destination", () => {
    const worstMilan = selectWorstTrapAlert(MOCK_TRAP_ALERTS, "MIL");
    expect(worstMilan?.destCity.slug).toBe("london");
    expect(worstMilan?.severityRatio).toBe(12.63);

    const amsterdamOnly = selectWorstTrapAlert(
      MOCK_TRAP_ALERTS,
      "MIL",
      "amsterdam",
    );
    expect(amsterdamOnly?.destCity.slug).toBe("amsterdam");

    const amsterdamByIata = selectWorstTrapAlert(MOCK_TRAP_ALERTS, "mil", "AMS");
    expect(amsterdamByIata?.destCity.slug).toBe("amsterdam");

    expect(selectWorstTrapAlert(MOCK_TRAP_ALERTS, "MIL", "porto")).toBeNull();
    expect(selectWorstTrapAlert(MOCK_TRAP_ALERTS, "LON")).toBeNull();
  });

  it("computes accurate solo and 2-sharing trap totals with deterministic formatting", () => {
    const london = MOCK_TRAP_ALERTS[0];
    expect(london).toBeDefined();

    const solo = getTrapAlertSummary(london, 1);
    expect(solo.flightPriceLabel).toBe("€19");
    expect(solo.hotelNightLabel).toBe("€240");
    expect(solo.primaryTotalEur).toBe(499);
    expect(solo.primaryTotalLabel).toBe("€499 total");
    expect(solo.detailLine).toBe("2 nights solo. Nice try, London.");
    expect(solo.dateRangeLabel).toBe("Fri to Sun, 15 to 17 Jan");

    const sharing = getTrapAlertSummary(london, 2);
    expect(sharing.primaryTotalEur).toBe(259);
    expect(sharing.primaryTotalLabel).toBe("€259 per person");
    expect(sharing.detailLine).toBe(
      "€518 for 2 (€499 solo). Nice try, London.",
    );
  });
});

describe("TrapAlertBanner", () => {
  it("renders accessible aside landmark, Rocco shocked icon, and live solo/sharing math", () => {
    const london = MOCK_TRAP_ALERTS[0];
    const { container, rerender } = render(
      <TrapAlertBanner alert={london} guests={2} />,
    );

    const aside = screen.getByRole("complementary", {
      name: "Rocco's Trap Alert",
    });
    expect(aside).toHaveAttribute("data-trap-alert-id", london.id);

    const roccoWrapper = container.querySelector('[data-rocco-pose="shocked"]');
    expect(roccoWrapper).toBeInTheDocument();
    expect(roccoWrapper).toHaveAttribute("aria-hidden", "true");
    expect(roccoWrapper?.querySelector("img")).toHaveAttribute(
      "src",
      "/brand/rocco-icon.webp",
    );

    expect(screen.getByText("Skipped: London.")).toBeInTheDocument();
    expect(screen.getByText("€259 per person.")).toBeInTheDocument();
    expect(
      screen.getByText("€518 for 2 (€499 solo). Nice try, London."),
    ).toBeInTheDocument();
    expect(screen.getByText("Fri to Sun, 15 to 17 Jan").tagName).toBe("TIME");

    rerender(<TrapAlertBanner alert={london} guests={1} />);
    expect(screen.getByText("€499 total.")).toBeInTheDocument();
    expect(
      screen.getByText("2 nights solo. Nice try, London."),
    ).toBeInTheDocument();
  });

  it("contains zero banned AI-slop words or em/en dashes across guests modes", () => {
    for (const alert of MOCK_TRAP_ALERTS) {
      for (const guests of [1, 2] as const) {
        const { container } = render(
          <TrapAlertBanner alert={alert} guests={guests} />,
        );
        const text = (container.textContent ?? "").toLowerCase();
        for (const banned of BANNED_COPY_WORDS) {
          expect(text).not.toContain(banned);
        }
        expect(text).not.toContain("—");
        expect(text).not.toContain("–");
        cleanup();
      }
    }
  });
});
