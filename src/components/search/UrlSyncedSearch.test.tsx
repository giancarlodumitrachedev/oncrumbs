import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UrlSyncedSearch } from "./UrlSyncedSearch";

const replaceMock = vi.fn();
const pushMock = vi.fn();
let currentQuery = "";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(currentQuery),
  useRouter: () => ({
    replace: replaceMock,
    push: pushMock,
  }),
  usePathname: () => "/",
}));

let observerCallback: IntersectionObserverCallback | null = null;

class MockIntersectionObserver implements IntersectionObserver {
  readonly root = null;
  readonly rootMargin = "";
  readonly thresholds = [0];

  constructor(cb: IntersectionObserverCallback) {
    observerCallback = cb;
  }

  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
}

beforeEach(() => {
  currentQuery = "";
  replaceMock.mockClear();
  pushMock.mockClear();
  observerCallback = null;
  vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const REF_DATE = "2026-12-12";

describe("UrlSyncedSearch", () => {
  it("hydrates SearchBar directly from URL query parameters", () => {
    currentQuery =
      "from=ROM&to=porto&weekend=2027-01-15_fri-mon&guests=1&sort=cheapest";

    render(<UrlSyncedSearch referenceDate={REF_DATE} />);

    expect(screen.getByRole("combobox", { name: "From" })).toHaveValue(
      "Rome (ROM)",
    );
    expect(screen.getByRole("combobox", { name: "Where" })).toHaveValue(
      "Porto (OPO)",
    );
    expect(screen.getByRole("button", { name: /Dates/i })).toHaveTextContent(
      "15 to 18 Jan",
    );
    expect(screen.getByRole("radio", { name: "1 Solo" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("syncs field edits via router.replace without scroll while preserving unrelated URL filters", () => {
    currentQuery =
      "from=MIL&to=ANYWHERE&weekend=2026-12-18_fri-sun&guests=2&directOnly=true&sort=cheapest";

    render(<UrlSyncedSearch referenceDate={REF_DATE} />);

    fireEvent.click(screen.getByRole("radio", { name: "1 Solo" }));

    expect(replaceMock).toHaveBeenCalledTimes(1);
    expect(replaceMock).toHaveBeenCalledWith(
      "/?from=MIL&to=ANYWHERE&weekend=2026-12-18_fri-sun&guests=1&directOnly=true&sort=cheapest",
      { scroll: false },
    );
  });

  it("commits a full shareable URL via router.push on Search submit", () => {
    render(<UrlSyncedSearch referenceDate={REF_DATE} />);

    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(pushMock).toHaveBeenCalledTimes(1);
    expect(pushMock).toHaveBeenCalledWith(
      "/?from=MIL&to=ANYWHERE&weekend=2026-12-18_fri-sun&guests=2",
      { scroll: false },
    );
  });

  it("reveals StickySearchSummary when SearchBar scrolls above the sticky navbar and focuses From on Edit", () => {
    render(<UrlSyncedSearch referenceDate={REF_DATE} />);

    expect(observerCallback).not.toBeNull();
    act(() => {
      observerCallback?.(
        [
          {
            isIntersecting: false,
            boundingClientRect: { bottom: 40 } as DOMRectReadOnly,
          } as IntersectionObserverEntry,
        ],
        {} as IntersectionObserver,
      );
    });

    const editBtn = screen.getByRole("button", {
      name: "Edit search: Milan to Anywhere, 18 to 20 Dec, 2 sharing",
    });
    expect(editBtn).toBeInTheDocument();

    fireEvent.click(editBtn);
    const fromCombobox = screen.getByRole("combobox", { name: "From" });
    expect(document.activeElement).toBe(fromCombobox);
    expect(fromCombobox).toHaveAttribute("aria-expanded", "false");
  });

  it("normalizes out-of-range weekend URLs consistently across SearchBar and StickySearchSummary", () => {
    currentQuery = "from=LON&to=london&weekend=2025-01-10_fri-sun&guests=2";

    render(<UrlSyncedSearch referenceDate={REF_DATE} />);

    // Self-route normalized to Anywhere, expired weekend normalized to 18 to 20 Dec
    expect(screen.getByRole("combobox", { name: "Where" })).toHaveValue(
      "Anywhere",
    );
    expect(screen.getByRole("button", { name: /Dates/i })).toHaveTextContent(
      "18 to 20 Dec",
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      /outside the next 6 bookable weekends.*18 to 20 Dec/i,
    );

    act(() => {
      observerCallback?.(
        [
          {
            isIntersecting: false,
            boundingClientRect: { bottom: 40 } as DOMRectReadOnly,
          } as IntersectionObserverEntry,
        ],
        {} as IntersectionObserver,
      );
    });

    expect(
      screen.getByRole("button", {
        name: "Edit search: London to Anywhere, 18 to 20 Dec, 2 sharing",
      }),
    ).toBeInTheDocument();
  });

  it("scrolls to #deals and announces results on Search submit", () => {
    const scrollIntoViewMock = vi.fn();
    const dealsEl = document.createElement("section");
    dealsEl.id = "deals";
    dealsEl.scrollIntoView = scrollIntoViewMock;
    document.body.appendChild(dealsEl);

    render(<UrlSyncedSearch referenceDate={REF_DATE} />);
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(scrollIntoViewMock).toHaveBeenCalledTimes(1);
    expect(
      screen.getByText(/Showing weekend deals from Milan to Anywhere/i),
    ).toBeInTheDocument();

    dealsEl.remove();
  });
});
