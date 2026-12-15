import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MOCK_DEALS } from "@/data/mock-deals";
import { ShareDealButton } from "./ShareDealButton";

const PORTO_DEAL = MOCK_DEALS.find(
  (deal) => deal.id === "deal-mil-opo-2027-01-15-fri-sun",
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

function stubNavigatorShare(shareImpl?: (data?: ShareData) => Promise<void>) {
  Object.defineProperty(navigator, "share", {
    configurable: true,
    writable: true,
    value: shareImpl,
  });
  Object.defineProperty(navigator, "canShare", {
    configurable: true,
    writable: true,
    value: undefined,
  });
}

function stubClipboard(writeTextImpl?: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    writable: true,
    value: writeTextImpl ? { writeText: writeTextImpl } : undefined,
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  stubNavigatorShare(undefined);
  stubClipboard(undefined);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("ShareDealButton", () => {
  it("copies DM-ready message via clipboard fallback, shows live status toast without disabling, and auto-clears", async () => {
    const writeTextSpy = vi.fn().mockResolvedValue(undefined);
    const onShare = vi.fn();
    stubClipboard(writeTextSpy);

    render(
      <ShareDealButton deal={PORTO_DEAL} guests={2} onShare={onShare} />,
    );

    const button = screen.getByRole("button", { name: "Share Deal" });
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("data-visible", "false");
    expect(status).toHaveTextContent("");

    await act(async () => {
      fireEvent.click(button);
      await Promise.resolve();
    });

    expect(writeTextSpy).toHaveBeenCalledWith(
      "Milan -> Porto (Fri-Sun): €142/person (€284 for 2) incl. 4★ hotel\nhttps://oncrumbs.com/?deal=deal-mil-opo-2027-01-15-fri-sun",
    );
    expect(onShare).toHaveBeenCalledWith(
      "copied",
      expect.objectContaining({
        text: "Milan -> Porto (Fri-Sun): €142/person (€284 for 2) incl. 4★ hotel",
      }),
    );
    expect(button).not.toBeDisabled();
    expect(button).toHaveAttribute("data-share-state", "copied");
    expect(status).toHaveAttribute("data-visible", "true");
    expect(status).toHaveTextContent("Deal link copied");

    // Consecutive click while visible appends NBSP for VoiceOver re-announcement
    await act(async () => {
      fireEvent.click(button);
      await Promise.resolve();
    });
    expect(status.textContent).toBe("Deal link copied\u00A0");

    // Auto-dismiss cleans up toast text and state
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(button).toHaveAttribute("data-share-state", "idle");
    expect(status).toHaveAttribute("data-visible", "false");
    expect(status).toHaveTextContent("");
  });

  it("uses Web Share API when available and stays silent when user cancels native share sheet", async () => {
    const shareSpy = vi.fn().mockResolvedValue(undefined);
    stubNavigatorShare(shareSpy);

    render(<ShareDealButton deal={PORTO_DEAL} guests={2} />);
    const button = screen.getByRole("button", { name: "Share Deal" });
    const status = screen.getByRole("status");

    await act(async () => {
      fireEvent.click(button);
      await Promise.resolve();
    });

    expect(shareSpy).toHaveBeenCalledTimes(1);
    expect(button).toHaveAttribute("data-share-state", "shared");
    expect(status).toHaveAttribute("data-visible", "true");
    expect(status).toHaveTextContent("Deal shared");

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    const abortErr = new Error("Canceled");
    abortErr.name = "AbortError";
    shareSpy.mockRejectedValueOnce(abortErr);

    await act(async () => {
      fireEvent.click(button);
      await Promise.resolve();
    });

    expect(button).toHaveAttribute("data-share-state", "idle");
    expect(status).toHaveAttribute("data-visible", "false");
    expect(status).toHaveTextContent("");
  });

  it("announces Copy failed cleanly when clipboard access is unavailable and contains zero banned words", async () => {
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      writable: true,
      value: vi.fn().mockReturnValue(false),
    });

    const { container } = render(
      <ShareDealButton deal={PORTO_DEAL} guests={1} />,
    );
    const button = screen.getByRole("button", { name: "Share Deal" });
    const status = screen.getByRole("status");

    await act(async () => {
      fireEvent.click(button);
      await Promise.resolve();
    });

    expect(button).toHaveAttribute("data-share-state", "failed");
    expect(status).toHaveAttribute("data-visible", "true");
    expect(status).toHaveAttribute("data-tone", "error");
    expect(status).toHaveTextContent("Copy failed");

    const text = (container.textContent ?? "").toLowerCase();
    for (const banned of BANNED_COPY_WORDS) {
      expect(text).not.toContain(banned);
    }
    expect(text).not.toContain("—");
    expect(text).not.toContain("–");
  });
});
