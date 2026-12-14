import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MOCK_DEALS } from "@/data/mock-deals";
import {
  calculatePerPersonHotelEur,
  recalculateDealForGuests,
} from "./hotel-split";
import { TravelerToggle } from "./TravelerToggle";

afterEach(cleanup);

describe("TravelerToggle and dynamic hotel-split recalculation", () => {
  it("recalculates per-person hotel shares, totals, and valueScore for 1 Solo vs 2 Sharing", () => {
    expect(calculatePerPersonHotelEur(208, 2)).toBe(104);
    expect(calculatePerPersonHotelEur(208, 1)).toBe(208);

    // Porto fixture: €38 flight + €208 hotel room (rating 8.8 >= 8.5, 0.8km, direct)
    const portoDeal = MOCK_DEALS.find((deal) => deal.destCity.slug === "porto")!;
    expect(portoDeal.guests).toBe(2);
    expect(portoDeal.totalPerPersonEur).toBe(142);
    expect(portoDeal.totalGroupEur).toBe(284);
    expect(portoDeal.valueScore).toBe(132);

    const soloPorto = recalculateDealForGuests(portoDeal, 1);
    expect(soloPorto.guests).toBe(1);
    expect(soloPorto.totalPerPersonEur).toBe(246); // 38 + 208
    expect(soloPorto.totalGroupEur).toBe(246);
    expect(soloPorto.valueScore).toBe(236); // 246 - 10 rating bonus

    // London trap fixture: €19 flight + €480 hotel room (2 nights x €240)
    const londonDeal = MOCK_DEALS.find((deal) => deal.destCity.slug === "london")!;
    const soloLondon = recalculateDealForGuests(londonDeal, 1);
    expect(soloLondon.totalPerPersonEur).toBe(499);
    expect(soloLondon.totalGroupEur).toBe(499);
  });

  it("toggles 1 Solo and 2 Sharing via click and keyboard arrows and updates split preview live", () => {
    const onChange = vi.fn();
    render(<TravelerToggle roomTotalEur={208} onChange={onChange} />);

    const soloBtn = screen.getByRole("radio", { name: "1 Solo" });
    const sharingBtn = screen.getByRole("radio", { name: "2 Sharing" });

    expect(sharingBtn).toHaveAttribute("aria-checked", "true");
    expect(soloBtn).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText("€104 hotel/person")).toBeInTheDocument();

    fireEvent.click(soloBtn);
    expect(onChange).toHaveBeenCalledWith(1);
    expect(soloBtn).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("€208 hotel/person")).toBeInTheDocument();

    // ArrowRight toggles back to 2 Sharing
    fireEvent.keyDown(soloBtn, { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith(2);
    expect(sharingBtn).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("€104 hotel/person")).toBeInTheDocument();

    // Default inline split hint when roomTotalEur is omitted
    cleanup();
    render(<TravelerToggle />);
    expect(screen.getByText("Room ÷2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "1 Solo" }));
    expect(screen.getByText("Full room")).toBeInTheDocument();
  });
});
