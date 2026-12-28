import { adapterLink } from "@traceora/core";
import { useEffect, useLayoutEffect, useRef } from "react";
import { useOptionalEmitter, useTraceora } from "./TraceoraProvider";

let nextInstance = 0;
/**
 * Automatically tracks the lifecycle (Mount, Render, Unmount) and render duration of a React component.
 */
export function useComponentTrace(
  componentName: string,
  props?: object,
  trace?: { traceId: string },
) {
  const emitter = useOptionalEmitter();
  const previous = useRef<object>();
  const renderCount = useRef(0);
  const instance = useRef<string>();
  if (!instance.current) instance.current = "react-" + ++nextInstance;
  const lastCommit = useRef<object>();
  const commit = {};
  const isFirstRender = useRef(true);

  // Capture start time during the render phase
  const renderStartTime = performance.now();

  useLayoutEffect(() => {
    if (!emitter?.enabled || lastCommit.current === commit) return;
    lastCommit.current = commit;
    // Capture end time right after React mutates the DOM
    const renderDuration = performance.now() - renderStartTime;
    const durationMs = Math.round(renderDuration * 100) / 100;

    const prior = previous.current;
    previous.current = props;
    let changedProps: string[] | undefined;
    if (prior && props)
      try {
        const keys = new Set([...Object.keys(prior), ...Object.keys(props)]);
        changedProps = Array.from(keys)
          .filter((key) => {
            const a = Object.getOwnPropertyDescriptor(prior, key),
              b = Object.getOwnPropertyDescriptor(props, key);
            return !a || !b || !Object.is(a.value, b.value) || a.get !== b.get;
          })
          .slice(0, 50);
      } catch {
        /* Ignore opaque props. */
      }
    if (isFirstRender.current) {
      isFirstRender.current = false;
      emitter.emit({
        type: "COMPONENT_MOUNT",
        ...adapterLink(emitter, trace?.traceId),
        source: componentName,
        metadata: {
          durationMs,
          instanceId: instance.current,
          elapsedUntilCommit: true,
        },
      });
    } else {
      renderCount.current += 1;
      emitter.emit({
        type: "COMPONENT_RENDER",
        ...adapterLink(emitter, trace?.traceId),
        source: componentName,
        metadata: {
          ...(changedProps ? { changedProps } : {}),
          renderCount: renderCount.current,
          durationMs,
          instanceId: instance.current,
          elapsedUntilCommit: true,
        },
      });
    }
  }); // No dependencies = runs synchronously after every render

  // Track Unmount
  useEffect(() => {
    if (!emitter?.enabled) return;
    return () => {
      emitter.emit({
        type: "COMPONENT_UNMOUNT",
        source: componentName,
      });
    };
  }, [componentName, emitter]);
}

/**
 * Manually start a trace for an interaction or async flow.
 */
export function useTrace() {
  const emitter = useTraceora();

  return (name: string, metadata?: Record<string, unknown>) => {
    return emitter.startTrace(name, metadata);
  };
}
