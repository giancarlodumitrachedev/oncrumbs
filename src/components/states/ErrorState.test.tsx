import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorState } from "./ErrorState";

afterEach(cleanup);

const BANNED_COPY_WORDS = [
  "unlock",
  "elevate",
  "seamless",
  "seamlessly",
  "curated",
  "revolutionize",
  "game-changer",
  "delve",
  "embark",
  "tapestry",
  "journey",
  "hassle-free",
  "next-level",
  "supercharge",
  "empower",
  "redefine",
  "leverage",
  "effortless",
  "effortlessly",
  "cutting-edge",
  "vibrant",
];

describe("ErrorState", () => {
  it("renders alert landmark, Rocco shocked pose, retry CTA, optional reset, digest, and home link", () => {
    const onRetry = vi.fn();
    const onResetFilters = vi.fn();
    const { container, rerender } = render(
      <ErrorState
        digest="err-4082"
        onRetry={onRetry}
        onResetFilters={onResetFilters}
        homeHref="/"
      />,
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveAttribute("data-state", "error");

    const rocco = container.querySelector('[data-rocco-pose="shocked"]');
    expect(rocco).toBeInTheDocument();
    expect(rocco).toHaveAttribute("aria-hidden", "true");
    expect(rocco?.querySelector("img")).toHaveAttribute(
      "src",
      "/brand/rocco-icon.webp",
    );

    expect(screen.getByText("Price feed hiccup")).toBeInTheDocument();
    expect(
      screen.getByText("Rocco dropped the price board."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Live weekend fares failed to load right now. Try again in a moment.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Ref: err-4082")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(onResetFilters).toHaveBeenCalledTimes(1);

    expect(
      screen.getByRole("link", { name: "Back to all deals" }),
    ).toHaveAttribute("href", "/");

    rerender(
      <ErrorState
        onRetry={onRetry}
        onResetFilters={onResetFilters}
        isRetrying
      />,
    );
    expect(screen.getByRole("button", { name: "Try again" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Reset filters" }),
    ).toBeDisabled();
  });

  it("contains zero banned AI-slop words or em/en dashes", () => {
    const { container } = render(
      <ErrorState onRetry={vi.fn()} homeHref="/" />,
    );
    const text = (container.textContent ?? "").toLowerCase();
    for (const banned of BANNED_COPY_WORDS) {
      expect(text).not.toContain(banned);
    }
    expect(text).not.toContain("—");
    expect(text).not.toContain("–");
  });
});
