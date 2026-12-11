import { beforeEach, describe, expect, it, vi } from "vitest";

const outfitMock = vi.fn(() => ({ variable: "mock-outfit-var" }));
const interMock = vi.fn(() => ({ variable: "mock-inter-var" }));

vi.mock("next/font/google", () => ({
  Outfit: outfitMock,
  Inter: interMock,
}));

describe("RootLayout typography pipeline", () => {
  beforeEach(() => {
    vi.resetModules();
    outfitMock.mockClear();
    interMock.mockClear();
  });

  it("loads Outfit (700/800/900) and Inter (400/500/600/700) with CSS variables", async () => {
    await import("@/app/layout");

    expect(outfitMock).toHaveBeenCalledWith({
      subsets: ["latin"],
      weight: ["700", "800", "900"],
      display: "swap",
      variable: "--font-outfit",
    });

    expect(interMock).toHaveBeenCalledWith({
      subsets: ["latin"],
      weight: ["400", "500", "600", "700"],
      display: "swap",
      variable: "--font-inter",
    });
  });

  it("applies both font CSS variable classes on the root html element", async () => {
    const { default: RootLayout } = await import("@/app/layout");
    const element = RootLayout({ children: <main>Test</main> });

    expect(element.type).toBe("html");
    expect(element.props.lang).toBe("en");
    expect(element.props.className).toBe("mock-outfit-var mock-inter-var");
  });
});
