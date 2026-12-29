# Contributing to Traceora

Thanks for your interest in contributing! 🎉 This guide will get you set up quickly.

---

## 📋 Table of Contents

- [Prerequisites](#prerequisites)
- [Getting Started](#getting-started)
- [Project Structure](#project-structure)
- [Development Workflow](#development-workflow)
- [Code Style](#code-style)
- [Pull Request Guidelines](#pull-request-guidelines)

---

## Prerequisites

- **Node.js** 22.13+ for workspace development
- **pnpm** 12.6.0, matching the root package manager
- **Git**

---

## Getting Started

```bash
# 1. Fork & clone
git clone https://github.com/<your-username>/traceora.git
cd traceora

# 2. Install and build
pnpm install --frozen-lockfile
pnpm build

# 3. Start the API
pnpm --filter express-server dev

# 4. Start the playground from the root in a second terminal
pnpm --filter react-vite dev
```

The playground runs at `http://localhost:5173` by default. Run `pnpm dev` in a third terminal to rebuild packages as you edit.

---

## Project Structure

```
traceora/
├── packages/
│   ├── core/           # Framework-agnostic event engine
│   ├── react/          # React bindings & DevTools UI
│   ├── next/           # Next.js App Router integration
│   ├── vite-plugin/    # Babel auto-tracking plugin
│   ├── express/        # Express middleware adapter
│   ├── playwright/     # Browser report attachments
│   └── node/           # Shared backend primitives
├── tools/              # CLI setup and read-only MCP server
├── examples/
│   ├── react-vite/     # React + Vite playground
│   └── express-server/ # Express test server
├── apps/
│   └── web/            # Traceora website and versioned guides
└── docs/               # Architecture & internal docs
```

---

## Development Workflow

| Command                             | Description                                                             |
| ----------------------------------- | ----------------------------------------------------------------------- |
| `pnpm install`                      | Install all workspace dependencies.                                     |
| `pnpm dev`                          | Build all packages in watch mode (`tsup --watch`).                      |
| `pnpm build`                        | One-shot production build of all packages.                              |
| `pnpm test`                         | Run package tests with Vitest.                                          |
| `pnpm --filter @traceora/web dev`   | Start the website locally.                                              |
| `pnpm --filter @traceora/web build` | Type-check and build the static guides.                                 |
| `pnpm test:web`                     | Test the production website with Chromium.                              |
| `pnpm check:packages`               | Check archives and [v0.5.2 contracts](./compatibility/README.md).       |
| `pnpm test:e2e`                     | Test DevTools after building the React example and installing Chromium. |
| `pnpm test:watch`                   | Run tests in watch mode.                                                |
| `pnpm lint`                         | Lint all `.ts` / `.tsx` files with ESLint.                              |
| `pnpm format`                       | Format everything with Prettier.                                        |
| `pnpm clean`                        | Remove all `dist/` directories.                                         |

### Test the affected workflow

- For the CLI or collector, run `pnpm test:cli`, `pnpm test:mcp` and `pnpm check:tools` after building. With Codex installed, `pnpm test:codex` uses a temporary home and no model turn.
- For the website, install Chromium with `pnpm exec playwright install chromium`, build the web app, then run `pnpm test:web`. Check search, copy actions and mobile navigation in v1 and both archived editions.
- For release changes, follow the [release checks](./docs/phase-10.md) and [migration guide](./docs/migration.md). Keep the npm version marker tied to the registry. Never commit generated client settings, real traces or reader credentials.

### Tips

- **Edit a package** → Changes are picked up instantly by the playground via `pnpm dev`.
- **Add a dependency** → Use `pnpm add <pkg> --filter @traceora/<package-name>`.
- **Test in isolation** → Run `pnpm test` from a specific package directory.

---

## Code Style

- **TypeScript** — Strict mode. No `any` escapes unless absolutely necessary.
- **Formatting** — Prettier handles it. Run `pnpm format` before committing.
- **Linting** — ESLint with `@typescript-eslint`. Run `pnpm lint` to check.
- **Naming** — `camelCase` for variables/functions, `PascalCase` for components/classes, `UPPER_SNAKE` for constants.

---

## Pull Request Guidelines

1. **Fork the repo** and create your branch from `main`.
2. **Keep PRs focused** — one feature or fix per PR.
3. **Add tests** if you're touching core logic.
4. **Run `pnpm lint && pnpm test`** before pushing.
5. **Write a clear PR description** — what changed, why, and how to test it.
6. **Link any related issues** in the description.

---

## 📄 License

By contributing, you agree that your contributions will be licensed under the [MIT License](./LICENSE).

---

<div align="center">
  <sub>Thank you for helping make Traceora better! 💚</sub>
</div>
