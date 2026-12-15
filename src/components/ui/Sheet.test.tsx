import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type Mock,
  vi,
} from "vitest";
import { Button, Sheet } from "@/components/ui";

function SheetHarness({
  getReturnFocusElement,
}: {
  getReturnFocusElement?: () => HTMLElement | null;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <Button onClick={() => setOpen(true)}>Open sheet</Button>
      <Button variant="ghost" id="fallback-target">
        Fallback target
      </Button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Filters"
        description="Narrow down weekend results."
        getReturnFocusElement={getReturnFocusElement}
        footer={<Button onClick={() => setOpen(false)}>Apply filters</Button>}
      >
        <Button variant="ghost">Direct flights</Button>
      </Sheet>
    </div>
  );
}

describe("Sheet", () => {
  let showModalSpy: Mock<(this: HTMLDialogElement) => void>;
  let closeSpy: Mock<(this: HTMLDialogElement, returnValue?: string) => void>;

  beforeEach(() => {
    showModalSpy = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    });
    closeSpy = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute("open");
    });

    HTMLDialogElement.prototype.showModal = showModalSpy;
    HTMLDialogElement.prototype.close = closeSpy;
  });

  afterEach(() => {
    cleanup();
    document.documentElement.style.overflow = "";
    document.documentElement.style.scrollbarGutter = "";
    document.body.style.overflow = "";
    document.body.style.paddingRight = "";
  });

  it("opens via native showModal with closedby=any, links aria attributes, traps Tab focus, locks root scroll without leaking on close, and restores focus", () => {
    render(<SheetHarness />);

    const trigger = screen.getByRole("button", { name: "Open sheet" });
    trigger.focus();
    fireEvent.click(trigger);

    expect(showModalSpy).toHaveBeenCalledTimes(1);
    expect(document.documentElement.style.overflow).toBe("hidden");
    expect(document.documentElement.style.scrollbarGutter).toBe("auto");
    expect(document.body.style.overflow).toBe("");

    const dialog = document.querySelector("dialog") as HTMLDialogElement;
    expect(dialog).toHaveAttribute("open");
    expect(dialog).toHaveAttribute("closedby", "any");
    expect(dialog).toHaveAttribute("aria-labelledby");
    expect(dialog).toHaveAttribute("aria-describedby");

    const closeBtn = screen.getByRole("button", { name: "Close" });
    const applyBtn = screen.getByRole("button", { name: "Apply filters" });

    // Opening focuses the dialog panel so screen readers announce the title first
    expect(document.activeElement).toBe(dialog.firstElementChild);

    // Tab from panel moves cleanly to first focusable (Close)
    fireEvent.keyDown(dialog, { key: "Tab" });
    expect(document.activeElement).toBe(closeBtn);

    // Shift+Tab from first focusable wraps to last focusable
    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(applyBtn);

    // Tab from last focusable wraps back to first focusable
    fireEvent.keyDown(dialog, { key: "Tab" });
    expect(document.activeElement).toBe(closeBtn);

    // Escape closes, unlocks root scroll, and restores focus to trigger
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(closeSpy).toHaveBeenCalled();
    expect(document.documentElement.style.overflow).toBe("");
    expect(document.documentElement.style.scrollbarGutter).toBe("");
    expect(document.body.style.overflow).toBe("");
    expect(document.activeElement).toBe(trigger);
  });

  it("closes on backdrop click and native close events, while ignoring drags starting inside the panel", () => {
    render(<SheetHarness />);

    fireEvent.click(screen.getByRole("button", { name: "Open sheet" }));
    const dialog = document.querySelector("dialog") as HTMLDialogElement;
    expect(dialog).toHaveAttribute("open");

    // Dragging from inside panel onto backdrop must not dismiss
    const innerBtn = screen.getByRole("button", { name: "Direct flights" });
    fireEvent.pointerDown(innerBtn);
    fireEvent.click(dialog);
    expect(dialog).toHaveAttribute("open");

    // Direct click on backdrop closes
    fireEvent.click(dialog);
    expect(dialog).not.toHaveAttribute("open");

    // Reopen and verify native close event (e.g. closedby="any" or mobile back gesture) syncs state
    fireEvent.click(screen.getByRole("button", { name: "Open sheet" }));
    expect(dialog).toHaveAttribute("open");
    fireEvent(dialog, new Event("close"));
    expect(dialog).not.toHaveAttribute("open");
  });

  it("uses getReturnFocusElement fallback when opened without a focused trigger", () => {
    render(
      <SheetHarness
        getReturnFocusElement={() =>
          document.getElementById("fallback-target") as HTMLElement | null
        }
      />,
    );

    // Simulate deep-link / Safari click where document.activeElement remains document.body
    (document.activeElement as HTMLElement | null)?.blur?.();
    fireEvent.click(screen.getByRole("button", { name: "Open sheet" }));

    const dialog = document.querySelector("dialog") as HTMLDialogElement;
    expect(dialog).toHaveAttribute("open");

    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Fallback target" }),
    );
  });
});
