import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StickySearchSummary } from "./StickySearchSummary";

afterEach(cleanup);

describe("StickySearchSummary", () => {
  it("hides cleanly from assistive tech and tab order when not visible", () => {
    const { container } = render(
      <StickySearchSummary
        visible={false}
        values={{
          from: "MIL",
          to: "ANYWHERE",
          weekend: "2026-12-18_fri-sun",
          window: "fri-sun",
          guests: 2,
        }}
        onEdit={vi.fn()}
      />,
    );

    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper).toHaveAttribute("data-visible", "false");
    expect(wrapper).toHaveAttribute("aria-hidden", "true");

    const button = container.querySelector("button")!;
    expect(button).toHaveAttribute("tabindex", "-1");
  });

  it("renders route, weekend dates, and traveler split when visible and fires onEdit", () => {
    const onEdit = vi.fn();
    render(
      <StickySearchSummary
        visible
        values={{
          from: "ROM",
          to: "porto",
          weekend: "2027-01-15_fri-mon",
          window: "fri-mon",
          guests: 1,
        }}
        onEdit={onEdit}
      />,
    );

    const button = screen.getByRole("button", {
      name: "Edit search: Rome to Porto, 15 to 18 Jan, 1 solo",
    });
    expect(button).toHaveAttribute("tabindex", "0");
    expect(button).toHaveTextContent("Rome to Porto");
    expect(button).toHaveTextContent("15 to 18 Jan");
    expect(button).toHaveTextContent("1 solo");

    fireEvent.click(button);
    expect(onEdit).toHaveBeenCalledTimes(1);
  });
});
