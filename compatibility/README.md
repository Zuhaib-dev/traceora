# Traceora compatibility checks

Run `pnpm build` followed by `pnpm check:packages` at the repository root after the frozen workspace install. Neither step publishes anything. Run `pnpm --filter react-vite build` and `pnpm test:e2e` with Chromium installed to check the report reader and production behavior.

## What stays stable

The reference is the 0.5.2 workspace at commit `fec3b5e`. Keep these fixtures independent of current source. A new API may add exports. Removing one or changing a contract requires a migration decision. Add a new versioned directory for future baselines and retain the old checks through the compatibility window.

- `runtime.json` records 49 named runtime exports and value kinds across eight entry points, including `@traceora/next/client`. The consumer loads each via both import and require and renders the two providers on the server.
- `consumer.tsx` checks declaration names and representative consumer signatures, including the manual checkout handle. It compiles with strict TypeScript and the repository's bundler resolution. Vite 5's CommonJS declaration does not expose the named Plugin type under Node16 resolution. The runtime CommonJS smoke test does not establish Node16 typing compatibility.
- `checkout.json` is a synthetic format 1 report with fixed identifiers and timestamps. Its request deliberately matches the test origin and contains replay and source details. Imported data must never enable live actions.
- `headers.json` represents the legacy request and response wire format. The transport tests exercise the current browser reader with a legacy response and both server adapters with a legacy request. This simulates mixed versions at the protocol boundary without downloading another release.
- `check-consumer.mjs` extracts fresh archives into a temporary package tree. External dependencies and peers come from the frozen install. Traceora imports use only archive contents. This exercises the packed code offline without testing registry availability or fresh dependency resolution.

The archive and docs sync scripts share public package selection. A private package still builds in the workspace. It cannot satisfy an unbundled public runtime dependency. Neither archive checks nor CI update the live docs version.

## Performance comparisons

Run `pnpm bench:core` after building. Compare runs on the same machine and Node version. The benchmark inserts twice the capacity, analyzes a snapshot, creates a default capped report and performs 100 lookups after the root was evicted. CI records medians for 1,000 and 10,000 events without noisy timing thresholds.
