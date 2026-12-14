import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import HomeError from "./error";

afterEach(cleanup);

describe("HomeError (src/app/error.tsx)", () => {
  it("renders h1 ErrorState, prefers Next.js 16 retry over reset, and shows safe digest without leaking raw messages", () => {
    const retry = vi.fn();
    const reset = vi.fn();
    const thrown = Object.assign(new Error("SECRET_INTERNAL_STACK_DETAIL"), {
      digest: "digest-991",
    });

    render(<HomeError error={thrown} reset={reset} retry={retry} />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Rocco dropped the price board.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Something broke while loading this page. Try again, or head back to all weekend deals.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Ref: digest-991")).toBeInTheDocument();
    expect(
      screen.queryByText(/SECRET_INTERNAL_STACK_DETAIL/),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(reset).not.toHaveBeenCalled();

    expect(
      screen.getByRole("link", { name: "Back to all deals" }),
    ).toHaveAttribute("href", "/");
  });

  it("falls back to reset when retry is omitted", () => {
    const reset = vi.fn();
    render(<HomeError error={new Error("boom")} reset={reset} />);

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
