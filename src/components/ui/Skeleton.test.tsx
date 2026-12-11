import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Skeleton } from "@/components/ui";

afterEach(cleanup);

describe("Skeleton", () => {
  it("renders aria-hidden placeholder with exact width, height, and radius", () => {
    const { container } = render(
      <Skeleton width={240} height="160px" radius="md" data-testid="card-skel" />,
    );

    const el = container.querySelector("[data-testid='card-skel']") as HTMLElement;
    expect(el).toHaveAttribute("aria-hidden", "true");
    expect(el.style.width).toBe("240px");
    expect(el.style.height).toBe("160px");
    expect(el.className).toContain("radiusMd");
  });
});
