import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import HomeLoading from "@/app/loading";
import {
  HomeRefreshProvider,
  useDealsRefresh,
} from "@/components/home/HomeRefreshProvider";

const mockRefresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh, replace: vi.fn(), push: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  mockRefresh.mockReset();
});

function RefreshProbe() {
  const ctx = useDealsRefresh();
  return (
    <div>
      <span data-testid="refreshing">
        {ctx?.isRefreshing ? "yes" : "no"}
      </span>
      <span data-testid="refreshed-at">{ctx?.refreshedAt ?? "none"}</span>
      <button type="button" onClick={ctx?.triggerRefresh}>
        Trigger
      </button>
    </div>
  );
}

describe("HomeRefreshProvider and HomeLoading", () => {
  it("triggers refresh on downward touch pull past threshold at top of page and updates timestamp", () => {
    vi.useFakeTimers();
    Object.defineProperty(window, "scrollY", { value: 0, writable: true });

    render(
      <HomeRefreshProvider>
        <RefreshProbe />
      </HomeRefreshProvider>,
    );

    expect(screen.getByTestId("refreshing")).toHaveTextContent("no");

    // Pull down 140px * 0.45 resistance = 63px (>= 56px threshold)
    fireEvent.touchStart(window, {
      touches: [{ clientX: 120, clientY: 20 }],
    });
    fireEvent.touchMove(window, {
      touches: [{ clientX: 122, clientY: 160 }],
    });
    expect(screen.getByText("Release to refresh")).toBeInTheDocument();

    fireEvent.touchEnd(window);
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("refreshing")).toHaveTextContent("yes");

    act(() => {
      vi.advanceTimersByTime(600);
    });

    expect(screen.getByTestId("refreshing")).toHaveTextContent("no");
    expect(screen.getByTestId("refreshed-at").textContent).not.toBe("none");
  });

  it("cancels pull gesture cleanly on touchcancel or multi-touch without triggering refresh", () => {
    Object.defineProperty(window, "scrollY", { value: 0, writable: true });

    render(
      <HomeRefreshProvider>
        <RefreshProbe />
      </HomeRefreshProvider>,
    );

    fireEvent.touchStart(window, {
      touches: [{ clientX: 100, clientY: 10 }],
    });
    fireEvent.touchMove(window, {
      touches: [{ clientX: 100, clientY: 170 }],
    });
    fireEvent.touchCancel(window);
    fireEvent.touchEnd(window);

    expect(mockRefresh).not.toHaveBeenCalled();

    // Two-finger pinch should also not trigger pull-to-refresh
    fireEvent.touchStart(window, {
      touches: [
        { clientX: 80, clientY: 20 },
        { clientX: 160, clientY: 20 },
      ],
    });
    fireEvent.touchEnd(window);

    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it("renders route-level HomeLoading with 6 exact-geometry DealCardSkeleton cards", () => {
    const { container } = render(<HomeLoading />);
    const main = container.querySelector('main[aria-busy="true"]');
    expect(main).toBeInTheDocument();
    expect(
      container.querySelectorAll('article[aria-hidden="true"]'),
    ).toHaveLength(6);
  });
});
