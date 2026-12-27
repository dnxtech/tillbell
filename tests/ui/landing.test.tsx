// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LandingPage } from "../../src/ui/LandingPage";

afterEach(cleanup);

describe("LandingPage", () => {
  it("leads to the demo and both phones", () => {
    render(<LandingPage />);
    expect(screen.getByRole("link", { name: "Hear the recorded demo" }).getAttribute("href")).toBe("#/demo");
    expect(screen.getByRole("link", { name: "I own a stall" }).getAttribute("href")).toBe("#/owner");
    expect(screen.getByRole("link", { name: "This is the till" }).getAttribute("href")).toBe("#/till");
  });

  it("states the limits", () => {
    render(<LandingPage />);
    expect(screen.getByText("Simulated payments. No real money.")).toBeTruthy();
    expect(screen.getByText(/proofs are switched off/)).toBeTruthy();
    expect(screen.getByText(/not audited/)).toBeTruthy();
  });
});
