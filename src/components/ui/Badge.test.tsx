import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Badge } from "@/components/ui";

afterEach(cleanup);

describe("Badge", () => {
  it("renders roccos-pick, trap, and neutral variants with appropriate icons", () => {
    const { container } = render(
      <>
        <Badge variant="roccos-pick">Rocco&apos;s Pick</Badge>
        <Badge variant="trap">Trap Alert</Badge>
        <Badge variant="neutral">Direct</Badge>
      </>,
    );

    expect(screen.getByText("Rocco's Pick")).toBeInTheDocument();
    expect(screen.getByText("Trap Alert")).toBeInTheDocument();
    expect(screen.getByText("Direct")).toBeInTheDocument();

    const svgs = container.querySelectorAll("svg");
    expect(svgs).toHaveLength(2);
    expect(svgs[0]).toHaveAttribute("aria-hidden", "true");
    expect(svgs[1]).toHaveAttribute("aria-hidden", "true");
  });

  it("omits decorative icons when showIcon is false", () => {
    const { container } = render(
      <Badge variant="roccos-pick" showIcon={false}>
        Rocco&apos;s Pick
      </Badge>,
    );

    expect(container.querySelector("svg")).toBeNull();
  });
});
