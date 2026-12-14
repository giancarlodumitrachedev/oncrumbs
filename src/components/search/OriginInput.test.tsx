import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OriginInput } from "./OriginInput";

afterEach(cleanup);

describe("OriginInput", () => {
  it("defaults smoothly to Milan (MIL) with proper combobox attributes", () => {
    const { container } = render(<OriginInput />);

    const combobox = screen.getByRole("combobox", { name: "From" });
    expect(combobox).toHaveValue("Milan (MIL)");
    expect(combobox).toHaveAttribute("aria-expanded", "false");
    expect(combobox).toHaveAttribute("aria-autocomplete", "list");

    const hidden = container.querySelector('input[type="hidden"][name="from"]');
    expect(hidden).toHaveValue("MIL");
  });

  it("opens all 20 EU hubs on focus and filters via fuzzy IATA/city search", () => {
    render(<OriginInput />);
    const combobox = screen.getByRole("combobox", { name: "From" });

    fireEvent.focus(combobox);
    expect(combobox).toHaveAttribute("aria-expanded", "true");

    const listbox = screen.getByRole("listbox", {
      name: "European departure hubs",
    });
    expect(within(listbox).getAllByRole("option")).toHaveLength(20);

    fireEvent.change(combobox, { target: { value: "barc" } });
    const filtered = within(listbox).getAllByRole("option");
    expect(filtered[0]).toHaveTextContent("Barcelona");
    expect(filtered[0]).toHaveTextContent("BCN");
  });

  it("supports keyboard navigation (ArrowDown, ArrowUp, Home, End, Enter, Escape)", () => {
    const onChange = vi.fn();
    render(<OriginInput onChange={onChange} />);
    const combobox = screen.getByRole("combobox", { name: "From" });

    // Open with ArrowDown
    fireEvent.keyDown(combobox, { key: "ArrowDown" });
    expect(combobox).toHaveAttribute("aria-expanded", "true");

    // Move down from MIL (index 0) -> LON (index 1) and select with Enter
    fireEvent.keyDown(combobox, { key: "ArrowDown" });
    expect(combobox.getAttribute("aria-activedescendant")).toContain("LON");
    fireEvent.keyDown(combobox, { key: "Enter" });

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0]).toBe("LON");
    expect(combobox).toHaveValue("London (LON)");
    expect(combobox).toHaveAttribute("aria-expanded", "false");

    // Open again, type partial query, then Escape restores committed London (LON)
    fireEvent.focus(combobox);
    fireEvent.change(combobox, { target: { value: "zur" } });
    expect(combobox).toHaveValue("zur");
    fireEvent.keyDown(combobox, { key: "Escape" });

    expect(combobox).toHaveAttribute("aria-expanded", "false");
    expect(combobox).toHaveValue("London (LON)");

    // End jumps to last hub (Athens, ATH), Home jumps back to MIL
    fireEvent.keyDown(combobox, { key: "ArrowDown" });
    fireEvent.keyDown(combobox, { key: "End" });
    expect(combobox.getAttribute("aria-activedescendant")).toContain("ATH");
    fireEvent.keyDown(combobox, { key: "Home" });
    expect(combobox.getAttribute("aria-activedescendant")).toContain("MIL");
  });

  it("selects an airport instantly on pointer click and renders an honest empty state", () => {
    const onChange = vi.fn();
    render(<OriginInput onChange={onChange} />);
    const combobox = screen.getByRole("combobox", { name: "From" });

    fireEvent.focus(combobox);
    fireEvent.change(combobox, { target: { value: "zzzzz" } });
    expect(
      screen.getByText("No matching European hub. Try a city or 3-letter code."),
    ).toBeInTheDocument();

    fireEvent.change(combobox, { target: { value: "Par" } });
    const parisOption = screen.getByRole("option", { name: /Paris/i });
    fireEvent.mouseDown(parisOption);
    fireEvent.click(parisOption);

    expect(onChange).toHaveBeenCalledWith(
      "PAR",
      expect.objectContaining({ iata: "PAR", city: "Paris" }),
    );
    expect(combobox).toHaveValue("Paris (PAR)");
    expect(combobox).toHaveAttribute("aria-expanded", "false");
  });

  it("closes on outside click and respects disabled state", () => {
    render(
      <div>
        <OriginInput />
        <button type="button">Outside</button>
      </div>,
    );

    const combobox = screen.getByRole("combobox", { name: "From" });
    fireEvent.focus(combobox);
    expect(combobox).toHaveAttribute("aria-expanded", "true");

    fireEvent.pointerDown(screen.getByRole("button", { name: "Outside" }));
    expect(combobox).toHaveAttribute("aria-expanded", "false");

    cleanup();
    render(<OriginInput disabled />);
    const disabledCombobox = screen.getByRole("combobox", { name: "From" });
    expect(disabledCombobox).toBeDisabled();
    fireEvent.focus(disabledCombobox);
    expect(disabledCombobox).toHaveAttribute("aria-expanded", "false");
  });

  it("closes on container blur and honors data-suppress-open on programmatic focus", () => {
    render(
      <div>
        <OriginInput />
        <button type="button">Next field</button>
      </div>,
    );

    const combobox = screen.getByRole("combobox", { name: "From" });
    const nextBtn = screen.getByRole("button", { name: "Next field" });

    fireEvent.focus(combobox);
    expect(combobox).toHaveAttribute("aria-expanded", "true");

    fireEvent.blur(combobox, { relatedTarget: nextBtn });
    expect(combobox).toHaveAttribute("aria-expanded", "false");

    combobox.dataset.suppressOpen = "true";
    fireEvent.focus(combobox);
    expect(combobox).toHaveAttribute("aria-expanded", "false");
  });
});
