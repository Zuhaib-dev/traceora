import { it, expect } from "vitest";
import { timeline } from "../src/timeline";
it("shows the request that failed when siblings complete in reverse order", () => {
  const base = { timestamp: 1, traceId: "interaction" };
  const [group] = timeline([
    { ...base, id: "first", type: "NETWORK_REQUEST" },
    { ...base, id: "second", type: "NETWORK_REQUEST" },
    {
      ...base,
      id: "failure",
      type: "NETWORK_RESPONSE",
      parentId: "second",
      metadata: { status: 400 },
    },
    {
      ...base,
      id: "success",
      type: "NETWORK_RESPONSE",
      parentId: "first",
      metadata: { status: 200 },
    },
  ]);
  expect(group.request?.id).toBe("second");
  expect(group.status).toBe(400);
});

it("keeps ordinary renders in React and adds Perf only for evidence", () => {
  const render = {
    id: "render",
    type: "COMPONENT_RENDER" as const,
    timestamp: 5,
  };
  expect(timeline([render])[0].categories.has("Perf")).toBe(false);
  expect(
    timeline([render], new Set(["render"]))[0].categories.has("Perf"),
  ).toBe(true);
  expect(
    timeline([
      { ...render, type: "NETWORK_ERROR", metadata: { aborted: true } },
    ])[0].kind,
  ).toBe("Network");
});
