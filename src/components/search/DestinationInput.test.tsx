import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DestinationInput } from "./DestinationInput";

afterEach(cleanup);

describe("DestinationInput", () => {
  it("defaults cleanly to Anywhere with canonical hidden value ANYWHERE", () => {
    const { container } = render(<DestinationInput />);

    const combobox = screen.getByRole("combobox", { name: "Where" });
    expect(combobox).toHaveValue("Anywhere");
    expect(combobox).toHaveAttribute("aria-expanded", "false");

    const hidden = container.querySelector('input[type="hidden"][name="to"]');
    expect(hidden).toHaveValue("ANYWHERE");
  });

  it("shows Anywhere pinned first plus European cities and supports keyboard selection", () => {
    const onChange = vi.fn();
    render(<DestinationInput onChange={onChange} />);
    const combobox = screen.getByRole("combobox", { name: "Where" });

    fireEvent.focus(combobox);
    const listbox = screen.getByRole("listbox", {
      name: "European destinations",
    });
    const options = within(listbox).getAllByRole("option");
    expect(options[0]).toHaveTextContent("Anywhere");
    expect(options.length).toBe(13);

    fireEvent.change(combobox, { target: { value: "port" } });
    fireEvent.keyDown(combobox, { key: "Enter" });

    expect(onChange).toHaveBeenCalledWith(
      "porto",
      expect.objectContaining({ slug: "porto", iata: "OPO" }),
    );
    expect(combobox).toHaveValue("Porto (OPO)");
    expect(combobox).toHaveAttribute("aria-expanded", "false");
  });

  it("resets back to Anywhere on click and shows an honest empty state for unmatched queries", () => {
    const onChange = vi.fn();
    render(<DestinationInput defaultValue="porto" onChange={onChange} />);
    const combobox = screen.getByRole("combobox", { name: "Where" });
    expect(combobox).toHaveValue("Porto (OPO)");

    fireEvent.focus(combobox);
    fireEvent.change(combobox, { target: { value: "zzzzz" } });
    expect(
      screen.getByText("No matching city. Pick Anywhere to search all routes."),
    ).toBeInTheDocument();

    fireEvent.change(combobox, { target: { value: "any" } });
    const anywhereOption = screen.getByRole("option", { name: /Anywhere/i });
    fireEvent.mouseDown(anywhereOption);
    fireEvent.click(anywhereOption);

    expect(onChange).toHaveBeenCalledWith("ANYWHERE", undefined);
    expect(combobox).toHaveValue("Anywhere");
  });

  it("recovers from unmatched queries via a clickable Anywhere button, filters out originIata, and closes on blur", () => {
    const onChange = vi.fn();
    render(
      <div>
        <DestinationInput
          defaultValue="porto"
          originIata="LON"
          onChange={onChange}
        />
        <button type="button">Next control</button>
      </div>,
    );

    const combobox = screen.getByRole("combobox", { name: "Where" });
    fireEvent.focus(combobox);

    // London must be excluded when originIata is LON
    expect(screen.queryByRole("option", { name: /London/i })).not.toBeInTheDocument();

    // Unmatched query renders an actionable recovery button
    fireEvent.change(combobox, { target: { value: "Narnia" } });
    const recoverBtn = screen.getByRole("button", {
      name: "Search Anywhere in Europe",
    });
    fireEvent.click(recoverBtn);

    expect(onChange).toHaveBeenCalledWith("ANYWHERE", undefined);
    expect(combobox).toHaveValue("Anywhere");
    expect(combobox).toHaveAttribute("aria-expanded", "false");

    // Reopen and blur to another control -> closes dropdown
    fireEvent.focus(combobox);
    expect(combobox).toHaveAttribute("aria-expanded", "true");
    fireEvent.blur(combobox, {
      relatedTarget: screen.getByRole("button", { name: "Next control" }),
    });
    expect(combobox).toHaveAttribute("aria-expanded", "false");
  });
});
