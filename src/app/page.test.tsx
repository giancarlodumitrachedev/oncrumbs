import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import HomePage from "@/app/page";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/",
}));

afterEach(cleanup);

describe("HomePage", () => {
  it("renders the above-the-fold hero, search bar, and weekend deals grid with sort controls", () => {
    render(<HomePage />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Travel anywhere on crumbs.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Flights + hotels, priced together. No package traps."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("search", {
        name: "Search weekend flight and hotel deals",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === "P" &&
          element.textContent ===
            "Live across 50+ European cities, with more routes coming.",
      ),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", { level: 2, name: "Weekend deals from Milan" }),
    ).toBeInTheDocument();
    expect(screen.getByText("6 weekend deals")).toBeInTheDocument();
    expect(screen.getByText("Updated 18m ago")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Refresh weekend deals" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("radio", { name: "Rocco's Value" }),
    ).toHaveAttribute("aria-checked", "true");
    expect(
      screen.getByRole("radio", { name: "Cheapest Total" }),
    ).toHaveAttribute("aria-checked", "false");
    expect(
      screen.getByRole("radio", { name: "Best Hotel Rating" }),
    ).toHaveAttribute("aria-checked", "false");
    expect(
      screen.getByRole("combobox", { name: "Sort weekend deals" }),
    ).toHaveValue("value");
    expect(
      screen.getByRole("button", { name: "Direct flights" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByRole("button", { name: "Hotel 8.5+" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.queryByRole("button", { name: "Hotel 7.5+" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Extreme Budget" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("complementary", { name: "Rocco's Trap Alert" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Skipped: London.")).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(6);
  });
});
