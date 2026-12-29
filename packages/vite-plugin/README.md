# @traceora/vite-plugin

[![@traceora/vite-plugin on npm](https://img.shields.io/npm/v/@traceora/vite-plugin?logo=npm&color=cb3837)](https://www.npmjs.com/package/@traceora/vite-plugin) [![@traceora/vite-plugin monthly downloads](https://img.shields.io/npm/dm/@traceora/vite-plugin?label=downloads%2Fmonth&color=007d76)](https://www.npmjs.com/package/@traceora/vite-plugin) [![MIT license](https://img.shields.io/npm/l/@traceora/vite-plugin?color=6355b5)](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE)

Jump from a local error frame to its source file and record named React components without adding a hook to every component.

[Package guide](https://traceora-web.vercel.app/docs/vite-plugin) · [GitHub](https://github.com/zuhaib-dev/traceora/tree/main/packages/vite-plugin) · [Report an issue](https://github.com/zuhaib-dev/traceora/issues)

**v1.0.0** · [Install](#install-from-npm) · [Configure Vite](#configure-vite) · [Open in editor](#open-in-editor) · [Verify setup](#verify-setup)

## Install from npm

Complete the [React quickstart](https://traceora-web.vercel.app/docs) first. Add the plugin as a development dependency to your Vite 5–8 project.

```bash
npm install -D @traceora/vite-plugin
```

## Usage

### Configure Vite

Place Traceora before the React plugin, restart Vite and open a page with a named function component. Check for mount and render events using emitter.getAll().

**vite.config.ts**

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { traceoraPlugin } from "@traceora/vite-plugin";

export default defineConfig({
  plugins: [traceoraPlugin(), react()],
});
```

### Open in editor

Select a local error frame, choose Auto or a preferred editor and press Open in editor. Auto reads the terminal that started Vite. A standalone shell may give no editor hints.

**Terminal · macOS / Linux**

```bash
TRACEORA_EDITOR=cursor npm run dev
```

> TRACEORA_EDITOR takes priority over the tab picker, then the plugin’s editor option, terminal hints and fallback commands. Try traceoraPlugin({ editor: "zed" }) for a project preference.

### Check component coverage

Use useComponentTrace manually for unsupported component shapes. If a component appears twice, check for a second hook or development Strict Mode. Keep the Vite server on a trusted local interface.

### Editor commands

The picker supports `code`, `code-insiders`, `codium`, `cursor`, `antigravity-ide`, `windsurf`, `zed`, `webstorm`, `idea` and `subl`. Use the executable alone for `TRACEORA_EDITOR`. Custom commands receive `--goto file:line:column`.

If a file fails to open, check that the frame points inside the Vite project and that the CLI works in the same terminal. Restart Vite after changing environment variables. The plugin runs during development serve only. See the [React provider setup](https://traceora-web.vercel.app/docs/react).

## Using v1

For live assistant access, configure the plugin’s `collector` with `collectorBridge` from `@traceora/node`. Bind Vite to loopback and use the exact origin and port. Follow the [bridge example](https://traceora-web.vercel.app/docs/mcp#bridge) before pairing.

## Verify setup

Restart Vite, mount a named component and check the React events. If Open in editor launches the wrong application, check the terminal environment and `TRACEORA_EDITOR`.

Pair with [`@traceora/react`](https://traceora-web.vercel.app/docs/react) for the provider and DevTools panel.

[Troubleshooting](https://traceora-web.vercel.app/docs/troubleshooting) · [Version guide](https://traceora-web.vercel.app/docs/releases) · [MIT license](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE) © [Zuhaib Rashid](https://zuhaibrashid.com)
