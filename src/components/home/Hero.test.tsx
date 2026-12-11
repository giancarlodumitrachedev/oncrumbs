import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Hero } from "./Hero";

afterEach(cleanup);

describe("Hero", () => {
  it("renders the primary slogan, sub-line, search bar, and tabular-nums EU coverage note", () => {
    render(<Hero />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Travel anywhere on crumbs.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Flights + hotels, priced together. No package traps."),
    ).toBeInTheDocument();

    const countSpan = screen.getByText("50+");
    expect(countSpan).toHaveClass("tabular-nums");
    expect(screen.getByRole("button", { name: "Search" })).toBeInTheDocument();
  });
});
