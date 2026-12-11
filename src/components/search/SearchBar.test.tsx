import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SearchBar } from "./SearchBar";

afterEach(cleanup);

describe("SearchBar", () => {
  it("renders From, Where, Dates, Travelers controls and the Search CTA with defaults", () => {
    render(<SearchBar />);

    expect(
      screen.getByRole("search", {
        name: "Search weekend flight and hotel deals",
      }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("From")).toHaveValue("Milan (MIL)");
    expect(screen.getByLabelText("Where")).toHaveValue("Anywhere");
    expect(screen.getByLabelText("Dates")).toHaveValue("fri-sun");
    expect(screen.getByLabelText("Travelers")).toHaveValue("2");
    expect(screen.getByRole("button", { name: "Search" })).toHaveAttribute(
      "type",
      "submit",
    );
  });

  it("submits updated field values via onSearch", () => {
    const onSearch = vi.fn();
    render(<SearchBar onSearch={onSearch} />);

    const originInput = screen.getByRole("combobox", { name: "From" });
    fireEvent.focus(originInput);
    fireEvent.change(originInput, { target: { value: "Rome" } });
    fireEvent.keyDown(originInput, { key: "Enter" });

    fireEvent.change(screen.getByLabelText("Where"), {
      target: { value: "Porto" },
    });
    fireEvent.change(screen.getByLabelText("Dates"), {
      target: { value: "fri-mon" },
    });
    fireEvent.change(screen.getByLabelText("Travelers"), {
      target: { value: "1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith({
      from: "ROM",
      to: "Porto",
      window: "fri-mon",
      guests: 1,
    });
  });

  it("supports busy and disabled states cleanly", () => {
    render(<SearchBar isSearching />);

    const form = screen.getByRole("search");
    expect(form).toHaveAttribute("aria-busy", "true");
    expect(screen.getByLabelText("From")).toBeDisabled();
    expect(screen.getByLabelText("Where")).toBeDisabled();
    expect(screen.getByLabelText("Dates")).toBeDisabled();
    expect(screen.getByLabelText("Travelers")).toBeDisabled();

    const submit = screen.getByRole("button", { name: "Search" });
    expect(submit).toBeDisabled();
    expect(submit).toHaveAttribute("aria-busy", "true");
  });

  it("allows Phase 8 and Phase 9 slot overrides without breaking the form shell", () => {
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
});
