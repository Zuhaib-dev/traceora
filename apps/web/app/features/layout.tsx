import { pageMetadata } from "../metadata";
export const metadata = pageMetadata(
  "/features",
  "Traceora features | Request tracing, reports and state",
  "Explore Traceora’s local event timeline, performance findings, state snapshots, JSON reports and integrations with Playwright and OpenTelemetry.",
);
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
