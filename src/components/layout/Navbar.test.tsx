import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Navbar } from "@/components/layout/Navbar";

afterEach(cleanup);

describe("Navbar", () => {
  it("renders the Rocco horizontal lockup with rocco-icon.webp linking home", () => {
    render(<Navbar />);

    const homeLink = screen.getByRole("link", { name: "OnCrumbs home" });
    expect(homeLink).toHaveAttribute("href", "/");
    expect(homeLink).toHaveTextContent("OnCrumbs");

    const img = homeLink.querySelector("img");
    expect(img).toHaveAttribute("src", "/brand/rocco-icon.webp");
  });

  it("renders exactly 2 primary navigation links (Deals and How it works)", () => {
    render(<Navbar />);

    const nav = screen.getByRole("navigation", { name: "Primary" });
    const links = nav.querySelectorAll("a");
    expect(links).toHaveLength(2);

    expect(screen.getByRole("link", { name: "Deals" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "How it works" })).toHaveAttribute(
      "href",
      "/how-it-works",
    );
  });
});
