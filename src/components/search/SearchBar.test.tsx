import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SearchBar } from "./SearchBar";

afterEach(cleanup);

const REF_DATE = "2026-12-12";

describe("SearchBar", () => {
  it("renders From, Where, Dates, Travelers controls and the Search CTA with defaults", () => {
    render(<SearchBar referenceDate={REF_DATE} />);

    expect(
      screen.getByRole("search", {
        name: "Search weekend flight and hotel deals",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "From" })).toHaveValue(
      "Milan (MIL)",
    );
    expect(screen.getByRole("combobox", { name: "Where" })).toHaveValue(
      "Anywhere",
    );
    expect(screen.getByRole("button", { name: /Dates/i })).toHaveTextContent(
      "18 to 20 Dec",
    );
    expect(screen.getByRole("radio", { name: "2 Sharing" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(
      screen.getByText("Prices split 1 hotel room between 2 travelers."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Search" })).toHaveAttribute(
      "type",
      "submit",
    );
  });

  it("submits updated origin, destination, 6-weekend date, and traveler split via onSearch", () => {
    const onSearch = vi.fn();
    const onGuestsChange = vi.fn();
    render(
      <SearchBar
        referenceDate={REF_DATE}
        onSearch={onSearch}
        onGuestsChange={onGuestsChange}
      />,
    );

    const originInput = screen.getByRole("combobox", { name: "From" });
    fireEvent.focus(originInput);
    fireEvent.change(originInput, { target: { value: "Rome" } });
    fireEvent.keyDown(originInput, { key: "Enter" });

    const destInput = screen.getByRole("combobox", { name: "Where" });
    fireEvent.focus(destInput);
    fireEvent.change(destInput, { target: { value: "Porto" } });
    fireEvent.keyDown(destInput, { key: "Enter" });

    fireEvent.click(screen.getByRole("button", { name: /Dates/i }));
    fireEvent.click(screen.getByRole("radio", { name: "Fri to Mon" }));
    fireEvent.click(screen.getByRole("option", { name: /15 to 18 Jan/i }));

    fireEvent.click(screen.getByRole("radio", { name: "1 Solo" }));
    expect(onGuestsChange).toHaveBeenCalledWith(1);
    expect(
      screen.getByText("Prices include the full hotel room for 1 traveler."),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith({
      from: "ROM",
      to: "porto",
      weekend: "2027-01-15_fri-mon",
      window: "fri-mon",
      guests: 1,
    });
  });

  it("supports busy and disabled states cleanly", () => {
    render(<SearchBar isSearching referenceDate={REF_DATE} />);

    const form = screen.getByRole("search");
    expect(form).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("combobox", { name: "From" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Where" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Dates/i })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "1 Solo" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "2 Sharing" })).toBeDisabled();

    const submit = screen.getByRole("button", { name: "Search" });
    expect(submit).toBeDisabled();
    expect(submit).toHaveAttribute("aria-busy", "true");
  });

  it("allows slot overrides without breaking the form shell", () => {
    render(
      <SearchBar
        originSlot={<div data-testid="custom-origin">Custom Origin</div>}
        destinationSlot={<div data-testid="custom-dest">Custom Dest</div>}
        datesSlot={<div data-testid="custom-dates">Custom Dates</div>}
        travelersSlot={<div data-testid="custom-travelers">Custom Travelers</div>}
      />,
    );

    expect(screen.getByTestId("custom-origin")).toBeInTheDocument();
    expect(screen.getByTestId("custom-dest")).toBeInTheDocument();
    expect(screen.getByTestId("custom-dates")).toBeInTheDocument();
    expect(screen.getByTestId("custom-travelers")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Search" })).toBeInTheDocument();
  });

  it("commits typed origin text on Search submit, blocks invalid drafts, and prevents self-routes", () => {
    const onSearch = vi.fn();
    render(<SearchBar referenceDate={REF_DATE} onSearch={onSearch} />);

    const originInput = screen.getByRole("combobox", { name: "From" });
    const searchBtn = screen.getByRole("button", { name: "Search" });

    // Type "London" without pressing Enter, then click Search
    fireEvent.focus(originInput);
    fireEvent.change(originInput, { target: { value: "London" } });
    fireEvent.pointerDown(searchBtn);
    fireEvent.blur(originInput, { relatedTarget: searchBtn });
    fireEvent.click(searchBtn);

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenLastCalledWith(
      expect.objectContaining({ from: "LON", to: "ANYWHERE" }),
    );
    expect(originInput).toHaveValue("London (LON)");

    // Select London as destination when starting from Milan, then switch From -> London: resets destination to Anywhere
    cleanup();
    onSearch.mockClear();
    render(
      <SearchBar
        referenceDate={REF_DATE}
        initialValues={{ from: "MIL", to: "london" }}
        onSearch={onSearch}
      />,
    );

    const origin2 = screen.getByRole("combobox", { name: "From" });
    const dest2 = screen.getByRole("combobox", { name: "Where" });
    expect(dest2).toHaveValue("London (LON)");

    fireEvent.focus(origin2);
    fireEvent.change(origin2, { target: { value: "London" } });
    fireEvent.keyDown(origin2, { key: "Enter" });
    expect(dest2).toHaveValue("Anywhere");

    // Unmatched origin text blocks bogus submit
    fireEvent.focus(origin2);
    fireEvent.change(origin2, { target: { value: "Narnia" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(onSearch).not.toHaveBeenCalled();
    expect(
      screen.getByText("No matching European hub. Try a city or 3-letter code."),
    ).toBeInTheDocument();
  });
});
