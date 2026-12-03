import { describe, expect, it } from "vitest";
import { singleFlight } from "./single-flight";

describe("singleFlight", () => {
  it("runs again after a run that had nothing to await (the queue-stall bug)", async () => {
    let runs = 0;
    const run = singleFlight(async () => {
      runs++;
    });
    await run();
    await run();
    expect(runs).toBe(2);
  });

  it("shares one run between overlapping calls", async () => {
    let runs = 0;
    let release!: () => void;
    const run = singleFlight(async () => {
      runs++;
      await new Promise<void>((r) => (release = r));
    });
    const a = run();
    const b = run();
    expect(a).toBe(b);
    release();
    await a;
    expect(runs).toBe(1);
  });

  it("releases the lock after a failure", async () => {
    let runs = 0;
    const run = singleFlight(async () => {
      runs++;
      throw new Error("offline");
    });
    await expect(run()).rejects.toThrow("offline");
    await expect(run()).rejects.toThrow("offline");
    expect(runs).toBe(2);
  });
});
