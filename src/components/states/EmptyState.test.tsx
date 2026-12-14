import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EmptyState } from "./EmptyState";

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

describe("EmptyState", () => {
  it("renders status landmark, 2D Rocco pose, sharp human copy, and one-click reset action", () => {
    const onAction = vi.fn();
    const { container } = render(
      <EmptyState
        pose="hustling"
        onAction={onAction}
        secondaryHref="/"
        secondaryLabel="Back to all deals"
      />,
    );

    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("data-state", "empty");

    const rocco = container.querySelector('[data-rocco-pose="hustling"]');
    expect(rocco).toBeInTheDocument();
    expect(rocco).toHaveAttribute("aria-hidden", "true");
    expect(rocco?.querySelector("img")).toHaveAttribute(
      "src",
      "/brand/rocco-icon.webp",
    );

    expect(
      screen.getByText("Even Rocco can't stretch crumbs this far."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Reset filters to see all available weekend deals."),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(onAction).toHaveBeenCalledTimes(1);

    expect(
      screen.getByRole("link", { name: "Back to all deals" }),
    ).toHaveAttribute("href", "/");
  });

  it("contains zero banned AI-slop words or em/en dashes", () => {
    const { container } = render(<EmptyState onAction={vi.fn()} />);
    const text = (container.textContent ?? "").toLowerCase();
    for (const banned of BANNED_COPY_WORDS) {
      expect(text).not.toContain(banned);
    }
    expect(text).not.toContain("—");
    expect(text).not.toContain("–");
  });
});
