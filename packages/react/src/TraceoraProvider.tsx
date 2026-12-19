import React, {
  Profiler,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  EventEmitter,
  NetworkInstrumentationConfig,
  setupNetworkInstrumentation,
  PerformanceMonitor,
  setupErrorInstrumentation,
  setupConsoleInstrumentation,
  setupRouterInstrumentation,
  setupWebVitals,
} from "@traceora/core";
import { createSession, SessionOptions } from "./session";
const DevtoolsHost = React.lazy(() =>
  import("./Panel").then((m) => ({ default: m.DevtoolsHost })),
);

// Keep panel failures (including chunk-load failures) isolated from the host app.
class PanelBoundary extends React.Component<{ children: React.ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
function ClientPanel({
  session,
}: {
  session: ReturnType<typeof createSession>;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? (
    <PanelBoundary>
      <React.Suspense fallback={null}>
        <DevtoolsHost session={session} />
      </React.Suspense>
    </PanelBoundary>
  ) : null;
}

const TraceoraContext = createContext<EventEmitter | null>(null);
export const RegisterPanel = createContext<(() => void) | null>(null);

export interface TraceoraProviderConfig
  extends NetworkInstrumentationConfig, SessionOptions {
  enabled?: boolean;
  maxEvents?: number;
  devtools?: boolean;
}

export const TraceoraProvider: React.FC<{
  children: React.ReactNode;
  config?: TraceoraProviderConfig;
}> = ({ children, config }) => {
  const {
    enabled = process.env.NODE_ENV === "development",
    maxEvents,
    storageKey,
    persistHistory,
    devtools,
    allowedTracingOrigins,
    captureRequestBodies,
    captureRequestHeaders,
  } = config ?? {};
  const session = useMemo(
    () => createSession(enabled, maxEvents, { storageKey, persistHistory }),
    [enabled, maxEvents, storageKey, persistHistory],
  );
  const emitter = session.emitter;
  const [registered, setRegistered] = useState(false);
  const register = useMemo(
    () => () => {
      if (enabled && devtools === undefined) setRegistered(true);
    },
    [enabled, devtools],
  );
  // Only reconnect when an actual rule changes, even with inline provider config.
  const origins = JSON.stringify(
    allowedTracingOrigins?.map((rule) =>
      typeof rule === "string" ? rule : [rule.source, rule.flags],
    ),
  );
  useEffect(() => {
    if (!enabled) return;
    const rules: (string | [string, string])[] = JSON.parse(origins ?? "[]");
    return setupNetworkInstrumentation(emitter, {
      allowedTracingOrigins: rules.map((rule) =>
        typeof rule === "string" ? rule : new RegExp(...rule),
      ),
      captureRequestBodies,
      captureRequestHeaders,
    });
  }, [emitter, enabled, origins, captureRequestBodies, captureRequestHeaders]);
  useEffect(() => {
    if (!enabled) return;
    const cleanup = [
      session.connect(),
      setupErrorInstrumentation(emitter),
      setupConsoleInstrumentation(emitter),
      setupRouterInstrumentation(emitter),
      setupWebVitals(emitter),
    ];
    const monitor = new PerformanceMonitor(emitter);
    const host = window as Window & { __traceora_emitter?: EventEmitter };
    const previous = host.__traceora_emitter;
    host.__traceora_emitter = emitter;
    emitter.emit({ type: "APP_START", source: "Application started" });
    return () => {
      monitor.dispose();
      for (const stop of cleanup.reverse()) stop?.();
      if (host.__traceora_emitter === emitter) {
        if (previous) host.__traceora_emitter = previous;
        else delete host.__traceora_emitter;
      }
    };
  }, [session, enabled, emitter]);
  return (
    <TraceoraContext.Provider value={emitter}>
      <RegisterPanel.Provider value={register}>
        <Profiler
          id="TraceoraApp"
          onRender={(_id, phase, actualDuration, baseDuration) => {
            if (enabled)
              emitter.emit({
                type: "COMPONENT_RENDER",
                source: "React tree",
                metadata: {
                  phase,
                  durationMs: +actualDuration.toFixed(2),
                  baseDurationMs: +baseDuration.toFixed(2),
                },
              });
          }}
        >
          {children}
        </Profiler>
      </RegisterPanel.Provider>
      {enabled && (devtools ?? registered) && (
        <ClientPanel key={session.key} session={session} />
      )}
    </TraceoraContext.Provider>
  );
};

export const useOptionalEmitter = () => useContext(TraceoraContext);
export const useTraceora = () => {
  const emitter = useOptionalEmitter();
  if (!emitter)
    throw new Error("useTraceora must be used within a TraceoraProvider");
  return emitter;
};
