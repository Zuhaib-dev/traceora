import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import {
  TraceoraDevtools,
  TraceoraProvider,
  TraceoraErrorBoundary,
} from "@traceora/react";

const legacy = location.pathname === "/legacy";
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TraceoraProvider
      config={{
        devtools: legacy ? undefined : true,
        maxEvents:
          import.meta.env.DEV && location.pathname === "/__traceora_load"
            ? 10000
            : undefined,
        storageKey: "playground",
        captureRequestBodies: true,
        captureResponseBodies: true,
        propagateRequestId: true,
        autoTrace: !legacy,
        connectedMode:
          import.meta.env.DEV &&
          import.meta.env.VITE_TRACEORA_CONNECTED === "1",
      }}
    >
      <TraceoraErrorBoundary>
        <App />
        {legacy && <TraceoraDevtools />}
      </TraceoraErrorBoundary>
    </TraceoraProvider>
  </StrictMode>,
);
