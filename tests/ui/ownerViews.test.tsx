// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SetupView } from "../../src/ui/owner/SetupView";
import { StallView } from "../../src/ui/owner/StallView";

afterEach(cleanup);
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("owner views", () => {
  it("creates a stall from a name and a passphrase", () => {
    const onCreate = vi.fn();
    render(<SetupView hasStall={false} onCreate={onCreate} onUnlock={vi.fn()} onRestore={vi.fn()} />);
    type("Stall name", "Noodles");
    type("Passphrase", "noodle cart 7");
    fireEvent.click(screen.getByRole("button", { name: "Create stall" }));
    expect(onCreate).toHaveBeenCalledWith("Noodles", "noodle cart 7");
  });

  it("asks only for the passphrase when a stall exists", () => {
    const onUnlock = vi.fn();
    render(<SetupView hasStall onCreate={vi.fn()} onUnlock={onUnlock} onRestore={vi.fn()} />);
    type("Passphrase", "noodle cart 7");
    fireEvent.click(screen.getByRole("button", { name: "Unlock" }));
    expect(onUnlock).toHaveBeenCalledWith("noodle cart 7");
  });

  it("shows the pairing code only when asked and warns what it reveals", () => {
    render(<StallView name="Noodles" payUrl="http://x/#/pay/a" pairingUrl="http://x/#/till/abc" onBackupSaved={vi.fn()} />);
    expect(screen.queryByAltText("Scan with the till phone")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Pair a till" }));
    expect(screen.getByText(/can see every payment/)).toBeTruthy();
  });

  it("makes the owner save the backup code first", () => {
    const saved = vi.fn();
    render(<StallView name="N" payUrl="u" pairingUrl="p" backup="abcd 1234" onBackupSaved={saved} />);
    expect(screen.getByText("abcd 1234")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Pair a till" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "I have written it down" }));
    expect(saved).toHaveBeenCalled();
  });

  it("says on every screen that the payments are simulated", () => {
    const banner = "Simulated payments. No real money.";
    render(<SetupView hasStall={false} onCreate={vi.fn()} onUnlock={vi.fn()} onRestore={vi.fn()} />);
    expect(screen.getByText(banner)).toBeTruthy();
    cleanup();
    render(<StallView name="N" payUrl="u" pairingUrl="p" backup="abcd 1234" onBackupSaved={vi.fn()} />);
    expect(screen.getByText(banner)).toBeTruthy();
  });
});
