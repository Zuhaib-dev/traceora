import { createDiagnosticReport, TraceEvent } from "@traceora/core";

export interface TraceoraPage {
  evaluate<T>(pageFunction: () => T | Promise<T>): Promise<T>;
}

export interface TraceoraTestInfo {
  status?: string | null;
  expectedStatus: string;
  attach(
    name: string,
    options: { body: string; contentType: string },
  ): Promise<void>;
}

export interface AttachTraceoraOptions {
  onlyOnFailure?: boolean;
  maxEvents?: number;
}

/** Attach the current browser event buffer to a Playwright test result. */
export async function attachTraceoraReport(
  page: TraceoraPage | readonly TraceoraPage[],
  testInfo: TraceoraTestInfo,
  options: AttachTraceoraOptions = {},
) {
  const onlyOnFailure = options.onlyOnFailure ?? true;
  if (onlyOnFailure && testInfo.status === testInfo.expectedStatus)
    return false;
  const pages: readonly TraceoraPage[] = Array.isArray(page) ? page : [page];
  let attached = false;
  for (const [index, current] of pages.entries()) {
    let payload: unknown;
    try {
      payload = await current.evaluate(() => {
        const host = window as typeof window & {
          __traceora_emitter?: { getAll(): unknown[] };
        };
        return host.__traceora_emitter?.getAll() ?? [];
      });
    } catch {
      continue;
    } // A closed page must not hide the original test failure.
    if (!Array.isArray(payload) || payload.length === 0) continue;
    const report = createDiagnosticReport(payload as TraceEvent[], {
      maxEvents: options.maxEvents,
    });
    if (!report.eventCount) continue;
    await testInfo.attach(
      pages.length === 1
        ? "traceora-report.json"
        : "traceora-report-" + (index + 1) + ".json",
      { body: JSON.stringify(report), contentType: "application/json" },
    );
    attached = true;
  }
  return attached;
}
