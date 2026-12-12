import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WeekendPicker } from "./WeekendPicker";
import { getNextBookableWeekends } from "./weekends";

afterEach(cleanup);

const REF_DATE = "2026-12-12";

describe("WeekendPicker and 6-weekend generator", () => {
  it("generates the next 6 bookable weekends accurately for Fri-Sun, Sat-Mon, and Fri-Mon", () => {
    const friSun = getNextBookableWeekends("fri-sun", REF_DATE, 6);
    expect(friSun).toHaveLength(6);
    expect(friSun[0]).toEqual({
      id: "2026-12-18_fri-sun",
      window: "fri-sun",
      departDate: "2026-12-18",
      returnDate: "2026-12-20",
      nights: 2,
      label: "18 to 20 Dec",
    });

    const satMon = getNextBookableWeekends("sat-mon", REF_DATE, 6);
    expect(satMon[0]).toEqual({
      id: "2026-12-19_sat-mon",
      window: "sat-mon",
      departDate: "2026-12-19",
      returnDate: "2026-12-21",
      nights: 2,
      label: "19 to 21 Dec",
    });

    const friMon = getNextBookableWeekends("fri-mon", REF_DATE, 6);
    expect(friMon[0]).toEqual({
      id: "2026-12-18_fri-mon",
      window: "fri-mon",
      departDate: "2026-12-18",
      returnDate: "2026-12-21",
      nights: 3,
      label: "18 to 21 Dec",
    });
  });

  it("opens 6 weekend options, switches windows cleanly, and emits selected weekend", () => {
    const onChange = vi.fn();
    render(<WeekendPicker referenceDate={REF_DATE} onChange={onChange} />);

    const trigger = screen.getByRole("button", { name: /Dates/i });
    expect(trigger).toHaveTextContent("18 to 20 Dec");
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");

    const listbox = screen.getByRole("listbox", {
      name: "Next 6 bookable weekends",
    });
    expect(within(listbox).getAllByRole("option")).toHaveLength(6);

    // Switch window to Fri to Mon (3 nights)
    fireEvent.click(screen.getByRole("radio", { name: "Fri to Mon" }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        id: "2026-12-18_fri-mon",
        window: "fri-mon",
        nights: 3,
      }),
    );

    // Pick the 5th weekend (15 to 18 Jan)
    const janOption = screen.getByRole("option", { name: /15 to 18 Jan/i });
    fireEvent.click(janOption);

    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        id: "2027-01-15_fri-mon",
        departDate: "2027-01-15",
        returnDate: "2027-01-18",
        nights: 3,
      }),
    );
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveTextContent("15 to 18 Jan");
  });

  it("closes on Escape and restores focus to the trigger button", () => {
    render(<WeekendPicker referenceDate={REF_DATE} />);
    const trigger = screen.getByRole("button", { name: /Dates/i });

    fireEvent.click(trigger);
    expect(screen.getByRole("dialog", { name: "Choose weekend dates" })).toBeInTheDocument();

    fireEvent.keyDown(trigger, { key: "Escape" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(document.activeElement).toBe(trigger);
  });
});
