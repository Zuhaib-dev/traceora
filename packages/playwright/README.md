# @traceora/playwright

Attach a JSON timeline to unexpected Playwright results and reopen the report in Traceora DevTools.

[Package guide](https://traceora-web.vercel.app/docs/playwright) · [Source preview](https://traceora-web.vercel.app/docs/preview/playwright) · [GitHub](https://github.com/zuhaib-dev/traceora/tree/main/packages/playwright) · [Report an issue](https://github.com/zuhaib-dev/traceora/issues)

## Install from npm

Install beside @playwright/test. Run against an instrumented app with the provider enabled for the test environment.

```bash
npm install -D @traceora/playwright@0.5.0
```

**v0.5.0** · Pass a single open page. See the published guide for the `testInfo.status` TypeScript adapter. [Follow the published guide](https://traceora-web.vercel.app/docs/playwright).

## Work with v0.5.1 from source

The examples below target the unpublished workspace. [Build it locally](https://traceora-web.vercel.app/docs/preview#install) with `pnpm install --frozen-lockfile` and `pnpm build` at the repository root. Use the workspace packages when trying these examples.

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

The helper resolves to `true` when at least one report was attached. If none appear, check the [browser provider](https://traceora-web.vercel.app/docs/preview/react) is enabled, interactions have run and pages are open. The helper reads the live browser buffer. Keep artifacts private and [review the JSON](https://traceora-web.vercel.app/docs/preview/reports) before sharing.

[Troubleshooting](https://traceora-web.vercel.app/docs/preview/troubleshooting) · [Version guide](https://traceora-web.vercel.app/docs/releases) · [MIT license](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE) © [Zuhaib Rashid](https://zuhaibrashid.com)
