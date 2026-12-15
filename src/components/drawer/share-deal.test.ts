import { afterEach, describe, expect, it, vi } from "vitest";
import { MOCK_DEALS } from "@/data/mock-deals";
import {
  buildDealSharePayload,
  buildDealShareUrl,
  formatShareWindow,
  shareOrCopyDeal,
} from "./share-deal";

const PORTO_DEAL = MOCK_DEALS.find(
  (deal) => deal.id === "deal-mil-opo-2027-01-15-fri-sun",
)!;
const SEVILLE_DEAL = MOCK_DEALS.find(
  (deal) => deal.id === "deal-lon-svq-2027-01-15-fri-mon",
)!;
const BUDAPEST_DEAL = MOCK_DEALS.find(
  (deal) => deal.id === "deal-mil-bud-2027-01-16-sat-mon",
)!;

const BANNED_COPY_WORDS = [
  "unlock",
  "elevate",
  "seamless",
  "seamlessly",
  "curated",
  "revolutionize",
  "game-changer",
  "delve",
  "embark",
  "tapestry",
  "journey",
  "hassle-free",
  "next-level",
  "supercharge",
  "empower",
  "redefine",
  "leverage",
  "effortless",
  "effortlessly",
  "cutting-edge",
  "vibrant",
];

function stubNavigatorShare(
  shareImpl?: (data?: ShareData) => Promise<void>,
  canShareImpl?: (data?: ShareData) => boolean,
) {
  Object.defineProperty(navigator, "share", {
    configurable: true,
    writable: true,
    value: shareImpl,
  });
  Object.defineProperty(navigator, "canShare", {
    configurable: true,
    writable: true,
    value: canShareImpl,
  });
}

function stubClipboard(writeTextImpl?: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    writable: true,
    value: writeTextImpl ? { writeText: writeTextImpl } : undefined,
  });
}

afterEach(() => {
  stubNavigatorShare(undefined, undefined);
  stubClipboard(undefined);
  vi.restoreAllMocks();
});

describe("share-deal", () => {
  it("builds DM-ready share copy and canonical URLs for 2 sharing, solo, alternate windows, and switched hotel tiers", () => {
    expect(formatShareWindow("fri-sun")).toBe("Fri-Sun");
    expect(formatShareWindow("sat-mon")).toBe("Sat-Mon");
    expect(formatShareWindow("fri-mon")).toBe("Fri-Mon");

    // Default Milan -> Porto (2 sharing, 4★ Value hotel)
    const portoDefault = buildDealSharePayload({ deal: PORTO_DEAL, guests: 2 });
    expect(portoDefault.url).toBe(
      "https://oncrumbs.com/?deal=deal-mil-opo-2027-01-15-fri-sun",
    );
    expect(portoDefault.title).toBe(
      "Milan to Porto: €142/person (€284 for 2) on OnCrumbs",
    );
    expect(portoDefault.text).toBe(
      "Milan -> Porto (Fri-Sun): €142/person (€284 for 2) incl. 4★ hotel",
    );
    expect(portoDefault.clipboardText).toBe(
      "Milan -> Porto (Fri-Sun): €142/person (€284 for 2) incl. 4★ hotel\nhttps://oncrumbs.com/?deal=deal-mil-opo-2027-01-15-fri-sun",
    );

    // Porto switched to Budget 3★ hotel (€38 flight + €82 half-room = €120 / €240 for 2)
    const portoBudgetHotel = PORTO_DEAL.hotels.find(
      (hotel) => hotel.tier === "budget",
    )!;
    const portoBudget = buildDealSharePayload({
      deal: PORTO_DEAL,
      guests: 2,
      selectedHotel: portoBudgetHotel,
    });
    expect(portoBudget.text).toBe(
      "Milan -> Porto (Fri-Sun): €120/person (€240 for 2) incl. 3★ hotel",
    );

    // Solo from non-default London origin on Fri-Mon preserves from=LON & adults=1
    const sevilleSolo = buildDealSharePayload({
      deal: SEVILLE_DEAL,
      guests: 1,
      baseUrl: "https://oncrumbs.com/",
    });
    expect(sevilleSolo.url).toBe(
      "https://oncrumbs.com/?from=LON&adults=1&deal=deal-lon-svq-2027-01-15-fri-mon",
    );
    expect(sevilleSolo.text).toContain("London -> Seville (Fri-Mon):");
    expect(sevilleSolo.text).toContain("solo total incl.");

    // Sat-Mon window
    const budapest = buildDealSharePayload({ deal: BUDAPEST_DEAL, guests: 2 });
    expect(budapest.text).toContain("Milan -> Budapest (Sat-Mon):");
    expect(
      buildDealShareUrl({
        deal: BUDAPEST_DEAL,
        guests: 2,
        baseUrl: "https://oncrumbs.com",
      }),
    ).toBe("https://oncrumbs.com/?deal=deal-mil-bud-2027-01-16-sat-mon");

    // Copy hygiene: zero banned words or em/en dashes
    for (const payload of [portoDefault, portoBudget, sevilleSolo, budapest]) {
      const combined = `${payload.title} ${payload.clipboardText}`.toLowerCase();
      for (const banned of BANNED_COPY_WORDS) {
        expect(combined).not.toContain(banned);
      }
      expect(combined).not.toContain("—");
      expect(combined).not.toContain("–");
    }
  });

  it("uses native Web Share API when supported and treats AbortError as silent cancel", async () => {
    const payload = buildDealSharePayload({ deal: PORTO_DEAL, guests: 2 });
    const shareSpy = vi.fn().mockResolvedValue(undefined);
    const canShareSpy = vi.fn().mockReturnValue(true);
    const writeTextSpy = vi.fn().mockResolvedValue(undefined);

    stubNavigatorShare(shareSpy, canShareSpy);
    stubClipboard(writeTextSpy);

    const sharedResult = await shareOrCopyDeal(payload);
    expect(sharedResult).toEqual({ outcome: "shared" });
    expect(shareSpy).toHaveBeenCalledWith({
      title: payload.title,
      text: payload.text,
      url: payload.url,
    });
    expect(writeTextSpy).not.toHaveBeenCalled();

    // User cancels OS share sheet -> silent cancel without overwriting clipboard
    const abortError = new Error("Share canceled");
    abortError.name = "AbortError";
    shareSpy.mockRejectedValueOnce(abortError);

    const cancelledResult = await shareOrCopyDeal(payload);
    expect(cancelledResult).toEqual({ outcome: "cancelled" });
    expect(writeTextSpy).not.toHaveBeenCalled();
  });

  it("falls back to Async Clipboard API, then legacy execCommand, and reports failure cleanly", async () => {
    const payload = buildDealSharePayload({ deal: PORTO_DEAL, guests: 2 });

    // Non-abort Web Share failure falls back to navigator.clipboard.writeText
    const shareFailSpy = vi
      .fn()
      .mockRejectedValue(new Error("NotAllowedError"));
    const writeTextSpy = vi.fn().mockResolvedValue(undefined);
    stubNavigatorShare(shareFailSpy);
    stubClipboard(writeTextSpy);

    const copiedAfterShareFail = await shareOrCopyDeal(payload);
    expect(copiedAfterShareFail).toEqual({ outcome: "copied" });
    expect(writeTextSpy).toHaveBeenCalledWith(payload.clipboardText);

    // Rejected clipboard falls back to legacy document.execCommand('copy') and restores focus
    stubNavigatorShare(undefined);
    stubClipboard(vi.fn().mockRejectedValue(new Error("Clipboard denied")));
    const execCommandSpy = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      writable: true,
      value: execCommandSpy,
    });

    const anchor = document.createElement("button");
    document.body.append(anchor);
    anchor.focus();

    const legacyResult = await shareOrCopyDeal(payload);
    expect(legacyResult).toEqual({ outcome: "copied" });
    expect(execCommandSpy).toHaveBeenCalledWith("copy");
    expect(document.activeElement).toBe(anchor);
    anchor.remove();

    // When both clipboard and execCommand fail, returns failed cleanly
    execCommandSpy.mockReturnValue(false);
    const failedResult = await shareOrCopyDeal(payload);
    expect(failedResult).toEqual({ outcome: "failed" });
  });
});
