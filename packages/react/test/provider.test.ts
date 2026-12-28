import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import { TraceoraProvider, useTraceora } from "@traceora/react";

it("nested providers inherit the outer runtime and cannot widen disabled capture", () => {
  const instances = new Set();
  function Probe() {
    const emitter = useTraceora();
    instances.add(emitter);
    return createElement("div", null, String(emitter.enabled));
  }
  const child = createElement(TraceoraProvider, {
    config: { enabled: true, devtools: true },
    children: createElement(Probe),
  });
  const html = renderToString(
    createElement(TraceoraProvider, {
      config: { enabled: false },
      children: [
        createElement(Probe, { key: "a" }),
        createElement("section", { key: "b" }, child),
      ],
    }),
  );
  expect(instances.size).toBe(1);
  expect(html).toBe("<div>false</div><section><div>false</div></section>");
});
