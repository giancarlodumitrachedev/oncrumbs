"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import styles from "./HomeRefreshProvider.module.css";

const PULL_THRESHOLD_PX = 56;
const MAX_PULL_PX = 76;
const PULL_RESISTANCE = 0.45;
const REFRESH_HOLD_PX = 48;
const REFRESH_DURATION_MS = 550;
const REDUCED_MOTION_DURATION_MS = 220;

export interface DealsRefreshContextValue {
  isRefreshing: boolean;
  refreshedAt: string | null;
  triggerRefresh: () => void;
}

const DealsRefreshContext = createContext<DealsRefreshContextValue | null>(
  null,
);

export function useDealsRefresh(): DealsRefreshContextValue | null {
  return useContext(DealsRefreshContext);
}

function PullArrowIcon({ ready }: { ready: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={ready ? styles.arrowReady : styles.arrow}
    >
      <path d="M12 5v14" />
      <path d="m19 12-7 7-7-7" />
    </svg>
  );
}

export interface HomeRefreshProviderProps {
  children: ReactNode;
}

export function HomeRefreshProvider({ children }: HomeRefreshProviderProps) {
  const router = useRouter();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [holdGap, setHoldGap] = useState(false);
  const [refreshedAt, setRefreshedAt] = useState<string | null>(null);
  const [pullPx, setPullPx] = useState(0);

  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    pullPx: number;
  }>({ active: false, startX: 0, startY: 0, pullPx: 0 });
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerRefresh = useCallback(
    (fromPull = false) => {
      if (isRefreshing) return;

      setIsRefreshing(true);
      setHoldGap(fromPull);
      setPullPx(0);
      router.refresh?.();

      const reduceMotion =
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const delay = reduceMotion
        ? REDUCED_MOTION_DURATION_MS
        : REFRESH_DURATION_MS;

      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setRefreshedAt(new Date().toISOString());
        setIsRefreshing(false);
        setHoldGap(false);
        timerRef.current = null;
      }, delay);
    },
    [isRefreshing, router],
  );

  const handleManualRefresh = useCallback(() => {
    triggerRefresh(false);
  }, [triggerRefresh]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    function resetDrag() {
      dragRef.current.active = false;
      dragRef.current.pullPx = 0;
      setPullPx(0);
    }

    function isInteractiveExclusion(target: EventTarget | null): boolean {
      if (!(target instanceof Element)) return false;
      return Boolean(
        target.closest(
          'dialog[open], [role="listbox"], [role="dialog"], input, select, textarea',
        ),
      );
    }

    function handleTouchStart(event: TouchEvent) {
      if (isRefreshing) return;
      if (event.touches.length !== 1) {
        resetDrag();
        return;
      }
      if (window.scrollY > 0 || isInteractiveExclusion(event.target)) {
        resetDrag();
        return;
      }

      const touch = event.touches[0];
      dragRef.current = {
        active: true,
        startX: touch.clientX,
        startY: touch.clientY,
        pullPx: 0,
      };
    }

    function handleTouchMove(event: TouchEvent) {
      if (!dragRef.current.active || isRefreshing) return;
      if (event.touches.length !== 1 || window.scrollY > 0) {
        resetDrag();
        return;
      }

      const touch = event.touches[0];
      const deltaY = touch.clientY - dragRef.current.startY;
      const deltaX = Math.abs(touch.clientX - dragRef.current.startX);

      if (deltaY <= 0 || deltaX > deltaY) {
        resetDrag();
        return;
      }

      const nextPull = Math.min(
        MAX_PULL_PX,
        Math.round(deltaY * PULL_RESISTANCE),
      );
      dragRef.current.pullPx = nextPull;
      setPullPx(nextPull);
    }

    function handleTouchEnd() {
      if (!dragRef.current.active) return;
      const finalPull = dragRef.current.pullPx;
      dragRef.current.active = false;
      dragRef.current.pullPx = 0;

      if (finalPull >= PULL_THRESHOLD_PX) {
        triggerRefresh(true);
      } else {
        setPullPx(0);
      }
    }

    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    window.addEventListener("touchend", handleTouchEnd, { passive: true });
    window.addEventListener("touchcancel", resetDrag, { passive: true });
    window.addEventListener("blur", resetDrag);

    return () => {
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchEnd);
      window.removeEventListener("touchcancel", resetDrag);
      window.removeEventListener("blur", resetDrag);
    };
  }, [isRefreshing, triggerRefresh]);

  const isReady = pullPx >= PULL_THRESHOLD_PX;
  const indicatorVisible = pullPx > 10 || isRefreshing;
  const indicatorTranslateY = isRefreshing
    ? 0
    : Math.min(0, pullPx - PULL_THRESHOLD_PX);
  const contentTranslateY =
    isRefreshing && holdGap ? REFRESH_HOLD_PX : pullPx;

  return (
    <DealsRefreshContext.Provider
      value={{ isRefreshing, refreshedAt, triggerRefresh: handleManualRefresh }}
    >
      <div className={styles.root}>
        <p className="sr-only" aria-live="polite" aria-atomic="true">
          {isRefreshing ? "Refreshing deals..." : ""}
        </p>
        <div
          aria-hidden={!indicatorVisible || undefined}
          data-visible={indicatorVisible ? "true" : "false"}
          data-ready={isReady || isRefreshing ? "true" : "false"}
          className={styles.indicatorWrap}
          style={{ transform: `translate3d(-50%, ${indicatorTranslateY}px, 0)` }}
        >
          <span className={styles.indicatorPill}>
            {isRefreshing ? (
              <>
                <span className={styles.spinner} aria-hidden="true" />
                <span>Refreshing deals...</span>
              </>
            ) : (
              <>
                <PullArrowIcon ready={isReady} />
                <span>{isReady ? "Release to refresh" : "Pull to refresh"}</span>
              </>
            )}
          </span>
        </div>

        <div
          data-dragging={pullPx > 0 ? "true" : undefined}
          className={styles.content}
          style={
            contentTranslateY > 0
              ? { transform: `translate3d(0, ${contentTranslateY}px, 0)` }
              : undefined
          }
        >
          {children}
        </div>
      </div>
    </DealsRefreshContext.Provider>
  );
}
