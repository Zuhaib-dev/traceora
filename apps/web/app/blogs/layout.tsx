import { pageMetadata } from "../metadata";
export const metadata = pageMetadata(
  "/blogs",
  "Traceora field guides | Debugging React and Node.js",
  "Browse practical guides to tracing browser requests, understanding React state changes and reviewing Playwright failures with Traceora.",
);
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
