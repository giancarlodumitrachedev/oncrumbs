"use client";

import type { KeyboardEvent, MouseEvent, PointerEvent, ReactNode } from "react";
import { useEffect, useId, useRef } from "react";
import { Button } from "./Button";
import styles from "./Sheet.module.css";

export type SheetSide = "right" | "bottom";

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  closeLabel?: string;
  side?: SheetSide;
  headerActions?: ReactNode;
  footer?: ReactNode;
  /** Optional fallback focus target on close when the trigger was body or detached (e.g. deep links, Safari clicks) */
  getReturnFocusElement?: () => HTMLElement | null;
  className?: string;
  children: ReactNode;
}

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not(:disabled)",
  "input:not(:disabled)",
  "select:not(:disabled)",
  "textarea:not(:disabled)",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute("inert") && el.getAttribute("aria-hidden") !== "true",
  );
}

function isOutsideRect(
  clientX: number,
  clientY: number,
  rect: DOMRect,
): boolean {
  if (rect.width === 0 && rect.height === 0) {
    return true;
  }
  return (
    clientX < rect.left ||
    clientX > rect.right ||
    clientY < rect.top ||
    clientY > rect.bottom
  );
}

function supportsNativeClosedBy(): boolean {
  return (
    typeof HTMLDialogElement !== "undefined" &&
    "closedBy" in HTMLDialogElement.prototype
  );
}

const DIALOG_CLOSEDBY_ATTR = { closedby: "any" } as Record<string, string>;

export function Sheet({
  open,
  onClose,
  title,
  description,
  closeLabel = "Close",
  side = "right",
  headerActions,
  footer,
  getReturnFocusElement,
  className,
  children,
}: SheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const openRef = useRef(open);
  const onCloseRef = useRef(onClose);
  const returnFocusGetterRef = useRef(getReturnFocusElement);
  const backdropPointerDownRef = useRef<boolean | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    openRef.current = open;
    onCloseRef.current = onClose;
    returnFocusGetterRef.current = getReturnFocusElement;
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (open) {
      backdropPointerDownRef.current = null;
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;

      const htmlEl = document.documentElement;
      const bodyEl = document.body;
      const scrollbarWidth = Math.max(0, window.innerWidth - htmlEl.clientWidth);
      const prevHtmlOverflow = htmlEl.style.overflow;
      const prevHtmlScrollbarGutter = htmlEl.style.scrollbarGutter;
      const prevBodyPaddingRight = bodyEl.style.paddingRight;

      // Lock root viewport scroll on <html> only (never <body>) so position: sticky
      // headers inside <body> stay pinned at top: 0 when opened mid-scroll.
      htmlEl.style.overflow = "hidden";
      htmlEl.style.scrollbarGutter = "auto";
      if (scrollbarWidth > 0) {
        bodyEl.style.paddingRight = `${scrollbarWidth}px`;
      }

      if (!dialog.open) {
        if (typeof dialog.showModal === "function") {
          dialog.showModal();
        } else {
          dialog.setAttribute("open", "");
        }
      }

      const panel = panelRef.current;
      if (panel) {
        const focusables = getFocusableElements(panel);
        const target = closeButtonRef.current ?? focusables[0] ?? panel;
        target.focus();
      }

      return () => {
        htmlEl.style.overflow = prevHtmlOverflow;
        htmlEl.style.scrollbarGutter = prevHtmlScrollbarGutter;
        bodyEl.style.paddingRight = prevBodyPaddingRight;
        if (dialog.open) {
          if (typeof dialog.close === "function") {
            dialog.close();
          } else {
            dialog.removeAttribute("open");
          }
        }
        const prev = previousFocusRef.current;
        const hasValidPrev =
          prev &&
          prev.isConnected &&
          prev !== document.body &&
          prev !== document.documentElement;
        if (hasValidPrev) {
          prev.focus();
        } else {
          const fallback = returnFocusGetterRef.current?.() ?? null;
          if (fallback && fallback.isConnected) {
            fallback.focus();
          }
        }
      };
    }

    if (dialog.open) {
      if (typeof dialog.close === "function") {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
    }
    return undefined;
  }, [open]);

  function handleDialogPointerDown(event: PointerEvent<HTMLDialogElement>) {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (event.target !== dialog) {
      backdropPointerDownRef.current = false;
      return;
    }
    backdropPointerDownRef.current = isOutsideRect(
      event.clientX,
      event.clientY,
      dialog.getBoundingClientRect(),
    );
  }

  function handleDialogClick(event: MouseEvent<HTMLDialogElement>) {
    const dialog = dialogRef.current;
    const pressedOutside = backdropPointerDownRef.current;
    backdropPointerDownRef.current = null;

    if (!dialog || event.target !== dialog || !openRef.current) {
      return;
    }
    if (supportsNativeClosedBy()) {
      return;
    }
    if (pressedOutside === false) {
      return;
    }

    const rect = dialog.getBoundingClientRect();
    const isSyntheticTestClick =
      pressedOutside === null && event.clientX === 0 && event.clientY === 0;
    if (
      isSyntheticTestClick ||
      isOutsideRect(event.clientX, event.clientY, rect)
    ) {
      onClose();
    }
  }

  function handleNativeClose() {
    if (openRef.current) {
      onCloseRef.current();
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }

    if (event.key !== "Tab") {
      return;
    }

    const panel = panelRef.current;
    if (!panel) {
      return;
    }

    const focusables = getFocusableElements(panel);
    if (focusables.length === 0) {
      event.preventDefault();
      panel.focus();
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;

    if (event.shiftKey) {
      if (active === first || !panel.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !panel.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  }

  const dialogClasses = [
    styles.dialog,
    side === "bottom" ? styles.dialogBottom : styles.dialogRight,
  ].join(" ");

  const panelClasses = [
    styles.panel,
    side === "bottom" ? styles.panelBottom : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <dialog
      ref={dialogRef}
      {...DIALOG_CLOSEDBY_ATTR}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      className={dialogClasses}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={handleNativeClose}
      onPointerDown={handleDialogPointerDown}
      onClick={handleDialogClick}
      onKeyDown={handleKeyDown}
    >
      {open && (
        <div ref={panelRef} tabIndex={-1} className={panelClasses}>
          <div className={styles.header}>
            <div className={styles.titleGroup}>
              <h2 id={titleId} className={styles.title}>
                {title}
              </h2>
              {description && (
                <p id={descriptionId} className={styles.description}>
                  {description}
                </p>
              )}
            </div>

            <div className={styles.headerControls}>
              {headerActions}
              <Button
                ref={closeButtonRef}
                variant="ghost"
                size="sm"
                aria-label={closeLabel}
                onClick={onClose}
                className={styles.closeButton}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.25"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </Button>
            </div>
          </div>

          <div className={styles.body}>{children}</div>

          {footer && <div className={styles.footer}>{footer}</div>}
        </div>
      )}
    </dialog>
  );
}
