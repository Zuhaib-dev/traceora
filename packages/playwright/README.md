# @traceora/playwright

[![@traceora/playwright on npm](https://img.shields.io/npm/v/@traceora/playwright?logo=npm&color=cb3837)](https://www.npmjs.com/package/@traceora/playwright) [![@traceora/playwright monthly downloads](https://img.shields.io/npm/dm/@traceora/playwright?label=downloads%2Fmonth&color=007d76)](https://www.npmjs.com/package/@traceora/playwright) [![MIT license](https://img.shields.io/npm/l/@traceora/playwright?color=6355b5)](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE)

Save the app timeline when a browser test fails, then reopen the JSON alongside the test report to see which request preceded the failure.

[Package guide](https://traceora-web.vercel.app/docs/playwright) · [GitHub](https://github.com/zuhaib-dev/traceora/tree/main/packages/playwright) · [Report an issue](https://github.com/zuhaib-dev/traceora/issues)

**v1.0.0** · [Install](#install-from-npm) · [Capture a failed test](#capture-a-failed-test) · [Attachment behavior](#attachment-behavior) · [Verify setup](#verify-setup)

## Install from npm

Install beside @playwright/test. Run against an instrumented app with the provider enabled for the test environment.

```bash
npm install -D @traceora/playwright
```

## Usage

### Capture a failed test

Add the hook to a spec or shared fixture. It runs before the browser page is torn down. By default, a result matching the expected status is skipped.

**users.spec.ts**

```ts
import { test } from "@playwright/test";
import { attachTraceoraReport } from "@traceora/playwright";

test.afterEach(async ({ page }, testInfo) => {
  await attachTraceoraReport(page, testInfo, { maxEvents: 300 });
});
```

### Check the attachment

Temporarily set onlyOnFailure to false, visit the instrumented app and run a test. Inspect traceora-report.json in the Playwright HTML report. Download it and choose Open report in DevTools.

> For multiple tabs, pass context.pages() in place of page. Reports are numbered by page position. Closed pages and empty buffers are skipped.

### Attachment behavior

| Option          | Default | Meaning                                                                    |
| --------------- | ------- | -------------------------------------------------------------------------- |
| `onlyOnFailure` | `true`  | Skip results where status matches expectedStatus.                          |
| `maxEvents`     | `1000`  | Keep the latest events per page, up to 5,000 within the report size limit. |

The helper resolves to `true` when at least one report was attached. If none appear, check the [browser provider](https://traceora-web.vercel.app/docs/react) is enabled, interactions have run and pages are open. The helper reads the live browser buffer. Keep artifacts private and [review the JSON](https://traceora-web.vercel.app/docs/reports) before sharing.

## Using v1

Download a reviewed JSON attachment to your project. With `@traceora/cli` installed, run `npx traceora mcp setup --client codex --report ./traceora-report.json`. Restart the client and ask for `traceora_issues`. See [report permissions](https://traceora-web.vercel.app/docs/reports#report).

## Verify setup

Run one test with `onlyOnFailure: false`. Open the JSON attachment from the HTML report. If none appears, check that the instrumented page is still open and has recorded events.

Pair with [`@traceora/react`](https://traceora-web.vercel.app/docs/react) for browser instrumentation for the app under test.

[Troubleshooting](https://traceora-web.vercel.app/docs/troubleshooting) · [Version guide](https://traceora-web.vercel.app/docs/releases) · [MIT license](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE) © [Zuhaib Rashid](https://zuhaibrashid.com)
