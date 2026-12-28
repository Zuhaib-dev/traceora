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
        storageKey: "playground",
        captureRequestBodies: true,
        propagateRequestId: true,
        autoTrace: !legacy,
      }}
    >
      <TraceoraErrorBoundary>
        <App />
        {legacy && <TraceoraDevtools />}
      </TraceoraErrorBoundary>
    </TraceoraProvider>
  </StrictMode>,
);
