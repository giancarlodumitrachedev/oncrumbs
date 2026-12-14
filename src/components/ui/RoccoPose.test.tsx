import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { RoccoPose } from "@/components/ui";
import {
  getRoccoPoseAsset,
  ROCCO_POSE_MAP,
  ROCCO_POSES,
} from "@/lib/rocco-poses";

afterEach(cleanup);

describe("RoccoPose & rocco-poses map", () => {
  it("maps all 5 poses to /brand/rocco-icon.webp with square dimensions and clean alt copy", () => {
    expect(ROCCO_POSES).toEqual([
      "smug",
      "shocked",
      "hustling",
      "boarding-pass",
      "pointing",
    ]);

    for (const pose of ROCCO_POSES) {
      const asset = getRoccoPoseAsset(pose);
      expect(asset).toEqual(ROCCO_POSE_MAP[pose]);
      expect(asset.src).toBe("/brand/rocco-icon.webp");
      expect(asset.width).toBe(asset.height);
      expect(asset.defaultAlt.length).toBeGreaterThan(0);
    }
  });

  it("renders a fixed 1:1 square image with default alt and supports decorative mode", () => {
    const { container, rerender } = render(<RoccoPose pose="shocked" size="sm" />);

    const img = screen.getByRole("img", {
      name: "Rocco reacting to a hotel trap",
    });
    expect(img).toHaveAttribute("src", "/brand/rocco-icon.webp");
    expect(img).toHaveAttribute("width", "48");
    expect(img).toHaveAttribute("height", "48");
    expect(
      container.querySelector('[data-rocco-pose="shocked"]'),
    ).not.toHaveAttribute("aria-hidden");

    rerender(<RoccoPose pose="pointing" size="lg" decorative />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    const wrapper = container.querySelector('[data-rocco-pose="pointing"]');
    expect(wrapper).toHaveAttribute("aria-hidden", "true");
    const rawImg = wrapper?.querySelector("img");
    expect(rawImg).toHaveAttribute("alt", "");
    expect(rawImg).toHaveAttribute("width", "80");
    expect(rawImg).toHaveAttribute("height", "80");
  });
});
