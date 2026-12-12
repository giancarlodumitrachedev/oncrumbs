import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import HomePage from "@/app/page";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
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
      screen.getByRole("button", { name: "Rocco's Value" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: "Cheapest Total" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Best Hotel Rating" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(6);
  });
});
