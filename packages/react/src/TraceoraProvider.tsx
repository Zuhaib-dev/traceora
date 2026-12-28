import React, {
  Profiler,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  createTraceRuntime,
  type EventEmitter,
  type TraceRuntimeOptions,
  type Session,
} from "@traceora/core";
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
  insights,
}: {
  session: Session;
  insights?: Session["insights"];
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? (
    <PanelBoundary>
      <React.Suspense fallback={null}>
        <DevtoolsHost session={session} insights={insights} />
      </React.Suspense>
    </PanelBoundary>
  ) : null;
}

const TraceoraContext = createContext<EventEmitter | null>(null);
export const RegisterPanel = createContext<(() => void) | null>(null);

export interface TraceoraProviderConfig extends TraceRuntimeOptions {
  devtools?: boolean;
}

type ProviderProps = {
  children: React.ReactNode;
  config?: TraceoraProviderConfig;
};
export const TraceoraProvider: React.FC<ProviderProps> = (props) => {
  const parent = useContext(TraceoraContext);
  // Nested providers share the owning provider, including its privacy settings.
  return parent ? <>{props.children}</> : <RuntimeProvider {...props} />;
};

const RuntimeProvider: React.FC<ProviderProps> = ({ children, config }) => {
  const {
    enabled = process.env.NODE_ENV === "development",
    maxEvents,
    storageKey,
    persistHistory,
    devtools,
    allowedTracingOrigins,
    captureRequestBodies,
    captureRequestHeaders,
    captureResponseBodies,
    propagateRequestId,
    autoTrace,
    connectedMode,
  } = config ?? {};
  // Only reconnect when an actual rule changes, even with inline provider config.
  const origins = JSON.stringify(
    allowedTracingOrigins?.map((rule) =>
      typeof rule === "string" ? rule : [rule.source, rule.flags],
    ),
  );
  const runtime = useMemo(() => {
    const rules: (string | [string, string])[] = JSON.parse(origins ?? "[]");
    return createTraceRuntime({
      enabled,
      maxEvents,
      storageKey,
      persistHistory,
      captureRequestBodies,
      captureRequestHeaders,
      captureResponseBodies,
      propagateRequestId,
      autoTrace,
      connectedMode,
      allowedTracingOrigins: rules.map((rule) =>
        typeof rule === "string" ? rule : new RegExp(...rule),
      ),
    });
  }, [
    enabled,
    maxEvents,
    storageKey,
    persistHistory,
    origins,
    captureRequestBodies,
    captureRequestHeaders,
    captureResponseBodies,
    propagateRequestId,
    autoTrace,
    connectedMode,
  ]);
  const { session, emitter } = runtime;
  const active = useSyncExternalStore(
    runtime.subscribe,
    runtime.isActive,
    () => false,
  );
  useEffect(() => runtime.connect(), [runtime]);
  const [registered, setRegistered] = useState(false);
  const register = useMemo(
    () => () => {
      if (enabled && devtools === undefined) setRegistered(true);
    },
    [enabled, devtools],
  );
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
                  instanceId: "tree",
                  mount: phase === "mount",
                  durationMs: +actualDuration.toFixed(2),
                  baseDurationMs: +baseDuration.toFixed(2),
                },
              });
          }}
        >
          {children}
        </Profiler>
      </RegisterPanel.Provider>
      {active && (devtools ?? registered) && (
        <ClientPanel
          key={session.key}
          session={session}
          insights={config?.insights}
        />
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
