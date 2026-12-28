import { observeActions } from "./interactions";
import {
  setupNetworkInstrumentation,
  type NetworkInstrumentationConfig,
  type RequestMock,
} from "./network";
import { setupErrorInstrumentation } from "./errors";
import { setupRouterInstrumentation } from "./router";
import { setupConsoleInstrumentation } from "./console";
import { setupWebVitals, PerformanceMonitor } from "./performance";
import { createSession, type SessionOptions } from "./session";
import type { EventEmitter } from "./EventEmitter";

export interface TraceRuntimeOptions
  extends SessionOptions, NetworkInstrumentationConfig {
  /** Track trusted actions and synchronous work in this document. */
  autoTrace?: boolean;
  enabled?: boolean;
  maxEvents?: number;
}

type Release = () => void;
type Owner = { activate: () => Release; stop?: Release };
const registry = Symbol.for("traceora.runtime.owners.v1");
type Host = Window & {
  [registry]?: Set<Owner>;
  __traceora_emitter?: EventEmitter;
  __TRACEORA_MOCKS__?: Record<string, RequestMock>;
};

// One document has one set of browser globals. Other roots wait without
// installing a competing capture policy or observing the active project's data.
function activateNext(owners: Set<Owner>) {
  for (const owner of owners) {
    if (owner.stop) return;
    try {
      owner.stop = owner.activate();
      return;
    } catch {
      owners.delete(owner);
    }
  }
}

export function createTraceRuntime(options: TraceRuntimeOptions = {}) {
  const enabled = options.enabled ?? false;
  const session = createSession(enabled, options.maxEvents, options);
  const { emitter } = session;
  const mocks: Record<string, RequestMock> = Object.create(null);
  let references = 0;
  let started = false;
  const observers = new Set<() => void>();
  let active = false;
  const setActive = (value: boolean) => {
    active = value;
    for (const observer of observers) {
      try {
        observer();
      } catch {
        /* Observers cannot interrupt cleanup. */
      }
    }
  };
  const owner: Owner = {
    activate() {
      const host = window as Host;
      const previous = host.__traceora_emitter;
      const previousMocks = host.__TRACEORA_MOCKS__;
      const cleanup: Release[] = [];
      function stop() {
        for (const dispose of cleanup.reverse()) {
          try {
            dispose();
          } catch {
            /* Release unrelated patches independently. */
          }
        }
        if (host.__traceora_emitter === emitter) {
          if (previous) host.__traceora_emitter = previous;
          else delete host.__traceora_emitter;
        }
        if (host.__TRACEORA_MOCKS__ === mocks) {
          if (previousMocks) host.__TRACEORA_MOCKS__ = previousMocks;
          else delete host.__TRACEORA_MOCKS__;
        }
        setActive(false);
      }
      try {
        host.__traceora_emitter = emitter;
        host.__TRACEORA_MOCKS__ = mocks;
        cleanup.push(session.connect());
        if (session.connection) cleanup.push(session.connection.mount());
        if (options.autoTrace) cleanup.push(observeActions(emitter));
        for (const setup of [
          setupNetworkInstrumentation,
          setupErrorInstrumentation,
          setupConsoleInstrumentation,
          setupRouterInstrumentation,
          setupWebVitals,
        ]) {
          const dispose = setup(emitter, options);
          if (dispose) cleanup.push(dispose);
        }
        const monitor = new PerformanceMonitor(emitter);
        cleanup.push(() => monitor.dispose());
        if (!started) {
          started = true;
          emitter.emit({ type: "APP_START", source: "Application started" });
        }
        setActive(true);
        return stop;
      } catch (error) {
        stop();
        throw error;
      }
    },
  };
  return {
    session,
    emitter,
    isActive: () => active,
    subscribe(observer: () => void) {
      observers.add(observer);
      return () => {
        observers.delete(observer);
      };
    },
    connect(): Release {
      if (!enabled || typeof window === "undefined") return () => {};
      const host = window as Host;
      const owners = (host[registry] ??= new Set<Owner>());
      if (++references === 1) {
        owners.add(owner);
        activateNext(owners);
      }
      let released = false;
      return () => {
        if (released) return;
        released = true;
        if (--references > 0) return;
        owners.delete(owner);
        owner.stop?.();
        owner.stop = undefined;
        activateNext(owners);
        if (!owners.size) delete host[registry];
      };
    },
  };
}
