import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import { Button, Sheet } from "@/components/ui";

function SheetHarness() {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <Button onClick={() => setOpen(true)}>Open sheet</Button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Filters"
        description="Narrow down weekend results."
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
    document.body.style.overflow = "";
  });

  it("opens via native showModal, links aria-labelledby, traps Tab focus, and restores focus on close", () => {
    render(<SheetHarness />);

    const trigger = screen.getByRole("button", { name: "Open sheet" });
    trigger.focus();
    fireEvent.click(trigger);

    expect(showModalSpy).toHaveBeenCalledTimes(1);

    const dialog = document.querySelector("dialog") as HTMLDialogElement;
    expect(dialog).toHaveAttribute("open");
    expect(dialog).toHaveAttribute("aria-labelledby");
    expect(dialog).toHaveAttribute("aria-describedby");

    const closeBtn = screen.getByRole("button", { name: "Close" });
    const applyBtn = screen.getByRole("button", { name: "Apply filters" });

    expect(document.activeElement).toBe(closeBtn);

    // Shift+Tab from first focusable wraps to last focusable
    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(applyBtn);

    // Tab from last focusable wraps back to first focusable
    fireEvent.keyDown(dialog, { key: "Tab" });
    expect(document.activeElement).toBe(closeBtn);

    // Escape closes and restores focus to trigger
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(closeSpy).toHaveBeenCalled();
    expect(document.activeElement).toBe(trigger);
  });

  it("closes when clicking the dialog backdrop", () => {
    render(<SheetHarness />);

    fireEvent.click(screen.getByRole("button", { name: "Open sheet" }));
    const dialog = document.querySelector("dialog") as HTMLDialogElement;
    expect(dialog).toHaveAttribute("open");

    fireEvent.click(dialog);
    expect(dialog).not.toHaveAttribute("open");
  });
});
