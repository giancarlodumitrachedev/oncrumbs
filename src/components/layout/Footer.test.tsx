import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Footer } from "@/components/layout/Footer";

afterEach(cleanup);

describe("Footer", () => {
  it("renders the EU independent referral metasearch disclosure and rocco-icon.webp lockup", () => {
    render(<Footer />);

    const homeLink = screen.getByRole("link", { name: "OnCrumbs home" });
    expect(homeLink.querySelector("img")).toHaveAttribute(
      "src",
      "/brand/rocco-icon.webp",
    );

    expect(
      screen.getByText(/sends you to independent partners to book each separately/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/We do not sell travel packages or take payments/i),
    ).toBeInTheDocument();
  });

  it("renders all legal and info links", () => {
    render(<Footer />);

    expect(screen.getByRole("link", { name: "How it works" })).toHaveAttribute(
      "href",
      "/how-it-works",
    );
    expect(screen.getByRole("link", { name: "Affiliate disclosure" })).toHaveAttribute(
      "href",
      "/affiliate-disclosure",
    );
    expect(screen.getByRole("link", { name: "Privacy" })).toHaveAttribute(
      "href",
      "/privacy",
    );
    expect(screen.getByRole("link", { name: "Terms" })).toHaveAttribute(
      "href",
      "/terms",
    );
  });

  it("renders @oncrumbs social links opening safely in a new tab", () => {
    render(<Footer />);

    const tiktok = screen.getByRole("link", {
      name: "OnCrumbs on TikTok (@oncrumbs)",
    });
    expect(tiktok).toHaveAttribute("href", "https://www.tiktok.com/@oncrumbs");
    expect(tiktok).toHaveAttribute("rel", "noopener noreferrer");

    const instagram = screen.getByRole("link", {
      name: "OnCrumbs on Instagram (@oncrumbs)",
    });
    expect(instagram).toHaveAttribute("href", "https://www.instagram.com/oncrumbs");
    expect(instagram).toHaveAttribute("rel", "noopener noreferrer");
  });
});
