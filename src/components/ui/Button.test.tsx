import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "@/components/ui";

afterEach(cleanup);

describe("Button", () => {
  it("renders primary-lime, primary-plum, and ghost variants with type=button default", () => {
    render(
      <>
        <Button variant="primary-lime">Search</Button>
        <Button variant="primary-plum">View Deal</Button>
        <Button variant="ghost">Reset</Button>
      </>,
    );

    const searchBtn = screen.getByRole("button", { name: "Search" });
    const viewBtn = screen.getByRole("button", { name: "View Deal" });
    const resetBtn = screen.getByRole("button", { name: "Reset" });

    expect(searchBtn).toHaveAttribute("type", "button");
    expect(viewBtn).toHaveAttribute("type", "button");
    expect(resetBtn).toHaveAttribute("type", "button");
    expect(searchBtn.className).toContain("primaryLime");
    expect(viewBtn.className).toContain("primaryPlum");
    expect(resetBtn.className).toContain("ghost");
  });

  it("handles loading state with aria-busy and prevents clicks while loading or disabled", () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Checking
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Checking" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");

    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("forwards ref directly to the native button element", () => {
    const ref = createRef<HTMLButtonElement>();
    render(<Button ref={ref}>Apply</Button>);

    expect(ref.current).toBeInstanceOf(HTMLButtonElement);
    expect(ref.current?.textContent).toBe("Apply");
  });
});
