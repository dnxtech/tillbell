// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TillView, type TillViewProps } from "../../src/ui/TillView";

afterEach(cleanup);
const base: TillViewProps = {
  name: "Noodles", status: "idle", missed: false, payments: [], notices: [], onStart: () => {},
};

describe("TillView", () => {
  it("says it is a simulation, that it holds no spending key, and starts on a tap", () => {
    const onStart = vi.fn();
    render(<TillView {...base} onStart={onStart} />);
    expect(screen.getByText("Simulated payments. No real money.")).toBeTruthy();
    expect(screen.getByText("This phone holds a read-only key and no spending key.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Start listening" }));
    expect(onStart).toHaveBeenCalled();
  });

  it("shows a payment without claiming a live chain", () => {
    render(<TillView {...base} status="listening" payments={[{ txHash: "0xab", blockNumber: 1, amount: 10n ** 18n, at: 0 }]} />);
    expect(screen.getByRole("status").textContent).toContain("1 USDT received");
    expect(screen.getByRole("status").textContent).toContain("confirmed on the simulated chain");
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("does not claim to be listening when it plays a recording", () => {
    render(<TillView {...base} status="listening" recorded />);
    expect(screen.getByText("Playing a recording")).toBeTruthy();
    expect(screen.queryByText(/^Listening/)).toBeNull();
  });

  it("never looks like it works when it does not", () => {
    render(<TillView {...base} status="stale" missed />);
    expect(screen.getByRole("alert").textContent).toContain("Not listening");
    expect(screen.getByText(/may have missed payments/)).toBeTruthy();
  });

  it("lists ignored records with the reason", () => {
    render(<TillView {...base} status="listening" notices={[{ txHash: "0xcd", reason: "this stall could not spend it" }]} />);
    expect(screen.getByText(/this stall could not spend it/)).toBeTruthy();
  });
});
