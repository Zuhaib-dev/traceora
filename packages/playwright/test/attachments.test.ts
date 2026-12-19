import { expect, it, vi } from "vitest";
import { attachTraceoraReport } from "../src";
it("skips successes, empty and closed pages without masking a failure", async () => {
  const empty = { evaluate: vi.fn().mockResolvedValue([]) };
  const closed = { evaluate: vi.fn().mockRejectedValue(Error("page closed")) };
  const info = { status: "passed", expectedStatus: "passed", attach: vi.fn() };
  expect(await attachTraceoraReport(empty, info)).toBe(false);
  expect(empty.evaluate).not.toHaveBeenCalled();
  info.status = "failed";
  expect(await attachTraceoraReport([empty, closed], info)).toBe(false);
  expect(info.attach).not.toHaveBeenCalled();
});
it("attaches one scrubbed report per active page, capped at the requested count", async () => {
  const page = {
    evaluate: vi.fn().mockResolvedValue(
      [1, 2].map((i) => ({
        id: String(i),
        type: "ERROR",
        timestamp: i,
        metadata: { secret: "private" },
      })),
    ),
  };
  const info = { status: "failed", expectedStatus: "passed", attach: vi.fn() };
  expect(await attachTraceoraReport([page, page], info, { maxEvents: 1 })).toBe(
    true,
  );
  expect(info.attach.mock.calls.map(([name]) => name)).toEqual([
    "traceora-report-1.json",
    "traceora-report-2.json",
  ]);
  const { body } = info.attach.mock.calls[0][1];
  expect(body).not.toContain("private");
  expect(JSON.parse(body)).toMatchObject({
    eventCount: 1,
    events: [{ id: "2" }],
  });
});
