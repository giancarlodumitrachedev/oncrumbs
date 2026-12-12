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
  it("renders the above-the-fold hero heading, sub-line, search bar, and EU coverage note", () => {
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
  });
});
