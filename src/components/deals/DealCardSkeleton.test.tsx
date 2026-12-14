import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DealCardSkeleton } from "./DealCardSkeleton";

afterEach(cleanup);

describe("DealCardSkeleton", () => {
  it("renders a 4-layer aria-hidden card matching DealCard subgrid slots with zero interactive elements", () => {
    const { container } = render(<DealCardSkeleton />);

    const card = container.querySelector("article");
    expect(card).toBeInTheDocument();
    expect(card).toHaveAttribute("aria-hidden", "true");
    // 4 direct subgrid layers: media, header, math, footer
    expect(card?.children).toHaveLength(4);
    expect(container.querySelectorAll("button, a, input")).toHaveLength(0);
  });
});
