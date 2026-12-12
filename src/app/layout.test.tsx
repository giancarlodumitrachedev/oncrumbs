import { existsSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BRAND_ASSETS, SITE_CONFIG } from "@/lib/brand";

const outfitMock = vi.fn(() => ({ variable: "mock-outfit-var" }));
const interMock = vi.fn(() => ({ variable: "mock-inter-var" }));

vi.mock("next/font/google", () => ({
  Outfit: outfitMock,
  Inter: interMock,
}));

describe("RootLayout typography, brand assets, and metadata", () => {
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

  it("exports OnCrumbs root metadata without manual icons override so Next serves src/app icons", async () => {
    const { metadata, viewport } = await import("@/app/layout");

    expect(metadata.metadataBase).toEqual(new URL(SITE_CONFIG.url));
    expect(metadata.icons).toBeUndefined();
    expect(metadata.title).toEqual({
      default: "OnCrumbs — Travel anywhere on crumbs.",
      template: "%s | OnCrumbs",
    });
    expect(metadata.description).toBe(SITE_CONFIG.description);
    expect(metadata.openGraph).toMatchObject({
      type: "website",
      siteName: "OnCrumbs",
      title: SITE_CONFIG.title,
      description: SITE_CONFIG.description,
    });
    expect(viewport).toEqual({
      width: "device-width",
      initialScale: 1,
      viewportFit: "cover",
      themeColor: "#ffffff",
      colorScheme: "light",
    });

    const appDir = path.join(process.cwd(), "src", "app");
    expect(existsSync(path.join(appDir, "icon.png"))).toBe(true);
    expect(existsSync(path.join(appDir, "apple-icon.png"))).toBe(true);
    expect(existsSync(path.join(appDir, "favicon.ico"))).toBe(false);
  });

  it("backs every registered brand asset with a real file in public/", () => {
    const publicDir = path.join(process.cwd(), "public");
    for (const asset of Object.values(BRAND_ASSETS)) {
      const relativeAssetPath = asset.src.replace(/^\//, "");
      expect(existsSync(path.join(publicDir, relativeAssetPath))).toBe(true);
    }
  });
});
