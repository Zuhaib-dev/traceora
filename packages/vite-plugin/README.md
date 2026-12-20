# @traceora/vite-plugin

Add React lifecycle events and jump from an error frame to the source file in your editor.

[Package guide](https://traceora-web.vercel.app/docs/vite-plugin) · [Source preview](https://traceora-web.vercel.app/docs/preview/vite-plugin) · [GitHub](https://github.com/zuhaib-dev/traceora/tree/main/packages/vite-plugin) · [Report an issue](https://github.com/zuhaib-dev/traceora/issues)

## Install from npm

Complete the [React quickstart](https://traceora-web.vercel.app/docs) first. Add the plugin as a development dependency to your Vite 5–8 project.

```bash
npm install -D @traceora/vite-plugin@0.5.0
```

**v0.5.0** · Guard the plugin with `command === "serve" && traceoraPlugin()` in Vite’s config callback. Set `TRACEORA_EDITOR=cursor` before starting Vite to choose Cursor. [Follow the published guide](https://traceora-web.vercel.app/docs/vite-plugin).

## Work with v0.5.1 from source

The examples below target the unpublished workspace. [Build it locally](https://traceora-web.vercel.app/docs/preview#install) with `pnpm install --frozen-lockfile` and `pnpm build` at the repository root. Use the workspace packages when trying these examples.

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

If a file fails to open, check that the frame points inside the Vite project and that the CLI works in the same terminal. Restart Vite after changing environment variables. The plugin runs during development serve only. See the [React provider setup](https://traceora-web.vercel.app/docs/preview/react).

[Troubleshooting](https://traceora-web.vercel.app/docs/preview/troubleshooting) · [Version guide](https://traceora-web.vercel.app/docs/releases) · [MIT license](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE) © [Zuhaib Rashid](https://zuhaibrashid.com)
