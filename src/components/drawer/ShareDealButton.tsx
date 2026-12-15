"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { GuestCount, HotelOffer, WeekendDeal } from "@/types/deal";
import {
  buildDealSharePayload,
  shareOrCopyDeal,
  type DealShareOutcome,
  type DealSharePayload,
} from "./share-deal";
import styles from "./ShareDealButton.module.css";

const TOAST_SUCCESS_DURATION_MS = 2800;
const TOAST_ERROR_DURATION_MS = 3500;

type FeedbackState = "idle" | "copied" | "shared" | "failed";

function ShareIcon({ className }: { className?: string }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={[styles.icon, className ?? ""].filter(Boolean).join(" ")}
    >
      <path d="M12 3v12" />
      <path d="m7 8 5-5 5 5" />
      <path d="M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
    </svg>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={[styles.icon, className ?? ""].filter(Boolean).join(" ")}
    >
      <path d="m5 13 4 4L19 7" />
    </svg>
  );
}

export interface ShareDealButtonProps {
  deal: WeekendDeal;
  guests: GuestCount;
  selectedHotel?: HotelOffer;
  baseUrl?: string;
  onShare?: (outcome: DealShareOutcome, payload: DealSharePayload) => void;
  className?: string;
}

export function ShareDealButton({
  deal,
  guests,
  selectedHotel,
  baseUrl,
  onShare,
  className,
}: ShareDealButtonProps) {
  const [feedback, setFeedback] = useState<FeedbackState>("idle");
  const [toastMessage, setToastMessage] = useState("");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAnnouncementRef = useRef("");

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const announceFeedback = useCallback(
    (nextState: Exclude<FeedbackState, "idle">, baseMessage: string) => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }

      // Append a non-breaking space when repeating an identical message so
      // VoiceOver announces consecutive clicks cleanly.
      const nextMessage =
        baseMessage === lastAnnouncementRef.current
          ? `${baseMessage}\u00A0`
          : baseMessage;
      lastAnnouncementRef.current = nextMessage;

      setFeedback(nextState);
      setToastMessage(nextMessage);

      const duration =
        nextState === "failed"
          ? TOAST_ERROR_DURATION_MS
          : TOAST_SUCCESS_DURATION_MS;

      timerRef.current = setTimeout(() => {
        setFeedback("idle");
        setToastMessage("");
        timerRef.current = null;
      }, duration);
    },
    [],
  );

  const handleClick = useCallback(async () => {
    const payload = buildDealSharePayload({
      deal,
      guests,
      selectedHotel,
      baseUrl,
    });
    const { outcome } = await shareOrCopyDeal(payload);
    onShare?.(outcome, payload);

    if (outcome === "copied") {
      announceFeedback("copied", "Deal link copied");
    } else if (outcome === "shared") {
      announceFeedback("shared", "Deal shared");
    } else if (outcome === "failed") {
      announceFeedback("failed", "Copy failed");
    }
  }, [announceFeedback, baseUrl, deal, guests, onShare, selectedHotel]);

  const isSuccess = feedback === "copied" || feedback === "shared";
  const isVisible = feedback !== "idle";

  const wrapClasses = [styles.wrap, className ?? ""].filter(Boolean).join(" ");

  return (
    <span className={wrapClasses}>
      <button
        type="button"
        onClick={handleClick}
        data-share-deal="true"
        data-share-state={feedback}
        className={[
          styles.button,
          isSuccess ? styles.buttonSuccess : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <ShareIcon
          className={isSuccess ? styles.shareIconHiddenWide : undefined}
        />
        {isSuccess ? <CheckIcon className={styles.checkIconWideOnly} /> : null}
        <span className={styles.label}>Share Deal</span>
      </button>

      <span
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-share-toast="true"
        data-visible={isVisible ? "true" : "false"}
        data-tone={feedback === "failed" ? "error" : "default"}
        className={[
          styles.toast,
          isVisible ? styles.toastVisible : "",
          feedback === "failed" ? styles.toastError : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {isSuccess ? <CheckIcon className={styles.toastIcon} /> : null}
        <span>{toastMessage}</span>
      </span>
    </span>
  );
}
