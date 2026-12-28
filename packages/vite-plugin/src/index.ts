import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";
import { editorCommands, isEditor, EditorName } from "./editor";
import { spawn } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import * as babel from "@babel/core";
import { TraceMap, originalPositionFor } from "@jridgewell/trace-mapping";
import MagicString from "magic-string";

export function traceoraPlugin(
  options: {
    editor?: EditorName;
    collector?: (
      req: IncomingMessage,
      res: ServerResponse,
      next: () => void,
    ) => void;
  } = {},
): Plugin {
  return {
    name: "vite-plugin-traceora",
    apply: "serve",
    enforce: "pre", // Run before the standard react plugin

    configureServer(server) {
      if (options.collector) server.middlewares.use(options.collector);
      server.middlewares.use((request, response, next) => {
        const requestUrl = new URL(request.url ?? "/", "http://localhost");
        if (requestUrl.pathname !== "/__open-in-editor") return next();
        if (request.method !== "GET") {
          response.writeHead(405, { "content-type": "application/json" });
          response.end(JSON.stringify({ error: "Method not allowed" }));
          return;
        }

        const selected = requestUrl.searchParams.get("editor");
        if (
          request.headers?.["sec-fetch-site"] === "cross-site" ||
          (selected !== null && !isEditor(selected))
        ) {
          response.writeHead(403, { "content-type": "application/json" });
          response.end(
            JSON.stringify({ error: "Unsupported editor or request origin" }),
          );
          return;
        }

        const match = /^(.*):(\d+):(\d+)$/.exec(
          requestUrl.searchParams.get("file") ?? "",
        );
        if (!match) {
          response.writeHead(400, { "content-type": "application/json" });
          response.end(
            JSON.stringify({ error: "A file, line, and column are required" }),
          );
          return;
        }

        try {
          let fileName = match[1];
          if (/^https?:\/\//i.test(fileName))
            fileName = new URL(fileName).pathname;
          else if (fileName.startsWith("file://"))
            fileName = new URL(fileName).pathname;
          fileName = decodeURIComponent(fileName);
          const projectRoot = resolve(server.config.root);
          const isProjectAbsolute =
            fileName === projectRoot ||
            fileName.startsWith(`${projectRoot}${sep}`);
          const targetPath =
            isAbsolute(fileName) && isProjectAbsolute
              ? resolve(fileName)
              : resolve(projectRoot, fileName.replace(/^[/\\]+/, ""));
          const targetRelative = relative(projectRoot, targetPath);
          if (
            !targetRelative ||
            targetRelative === ".." ||
            targetRelative.startsWith(`..${sep}`) ||
            isAbsolute(targetRelative)
          ) {
            throw new Error("The source file must be inside the project");
          }

          if (!existsSync(targetPath)) throw new Error("Source file not found");
          const realTarget = realpathSync(targetPath);
          const realRelative = relative(realpathSync(projectRoot), realTarget);
          if (
            realRelative === ".." ||
            realRelative.startsWith(`..${sep}`) ||
            isAbsolute(realRelative)
          ) {
            throw new Error("The source file must be inside the project");
          }

          let line = Number(match[2]);
          let column = Number(match[3]);
          const map =
            server.moduleGraph?.getModuleById(targetPath)?.transformResult?.map;
          if (map && line > 0) {
            const original = originalPositionFor(
              new TraceMap(map as ConstructorParameters<typeof TraceMap>[0]),
              { line, column: Math.max(0, column - 1) },
            );
            if (original.line !== null) {
              line = original.line;
              column = original.column + 1;
            }
          }
          const candidates = editorCommands(
            realTarget,
            line,
            column,
            selected || options.editor,
          );
          const launch = (index: number) => {
            const candidate = candidates[index];
            if (!candidate) {
              response.writeHead(501, { "content-type": "application/json" });
              const message = process.env.TRACEORA_EDITOR
                ? "Could not launch TRACEORA_EDITOR. Set it to an editor executable that accepts --goto."
                : "Could not launch an editor. Choose an installed editor or set TRACEORA_EDITOR.";
              response.end(JSON.stringify({ error: message }));
              return;
            }
            const child = spawn(candidate[0], candidate[1], {
              detached: true,
              stdio: "ignore",
            });
            child.once("error", () => launch(index + 1));
            child.once(
              candidate[0] === "open" ? "exit" : "spawn",
              (code?: number | null) => {
                if (candidate[0] === "open" && code !== 0)
                  return launch(index + 1);
                child.unref();
                response.writeHead(200, { "content-type": "application/json" });
                response.end(JSON.stringify({ opened: true }));
              },
            );
          };
          launch(0);
        } catch (error) {
          response.writeHead(400, { "content-type": "application/json" });
          response.end(
            JSON.stringify({
              error:
                error instanceof Error
                  ? error.message
                  : "Unable to open source file",
            }),
          );
        }
      });
    },

    async transform(code: string, id: string) {
      // Only process React files
      if (!id.match(/\.(tsx|jsx)$/)) {
        return null;
      }

      // Ignore node_modules
      if (id.includes("node_modules") || code.includes("__useComponentTrace")) {
        return null;
      }

      const s = new MagicString(code);
      let hasInjectedImport = false;

      // A very lightweight Babel pass to find React components and inject the hook
      await babel.transformAsync(code, {
        filename: id,
        configFile: false,
        babelrc: false,
        code: false,
        parserOpts: { plugins: ["typescript", "jsx"] },
        plugins: [
          {
            visitor: {
              FunctionDeclaration(path) {
                injectComponentHook(path);
              },
              FunctionExpression(path) {
                injectComponentHook(path);
              },
              ArrowFunctionExpression(path) {
                if (path.node.body.type === "BlockStatement")
                  injectComponentHook(path);
              },
            },
          },
        ],
      });

      function injectComponentHook(path: any) {
        const parent = path.parentPath;
        const name =
          path.node.id?.name ||
          (parent?.isVariableDeclarator() &&
          parent.node.id.type === "Identifier"
            ? parent.node.id.name
            : undefined) ||
          (parent?.isAssignmentExpression() &&
          parent.node.left.type === "Identifier"
            ? parent.node.left.name
            : undefined);
        if (name && /^[A-Z]/.test(name)) {
          // Make sure it returns JSX
          let hasJSX = false;
          path.traverse({
            FunctionDeclaration(inner: any) {
              inner.skip();
            },
            FunctionExpression(inner: any) {
              inner.skip();
            },
            ArrowFunctionExpression(inner: any) {
              inner.skip();
            },
            JSXElement() {
              hasJSX = true;
            },
            JSXFragment() {
              hasJSX = true;
            },
          });

          if (hasJSX) {
            // Inject the auto-trace hook right at the top of the component body
            const body = path.node.body;
            if (body && body.type === "BlockStatement") {
              s.appendRight(
                body.start! + 1,
                `\n  __useComponentTrace("${name}");`,
              );
              hasInjectedImport = true;
            }
          }
        }
      }

      if (hasInjectedImport) {
        // Prepend the import statement for the hook
        s.prepend(
          `import { useComponentTrace as __useComponentTrace } from "@traceora/react";\n`,
        );

        return {
          code: s.toString(),
          map: s.generateMap({ source: id, includeContent: true, hires: true }),
        };
      }

      return null;
    },
  };
}
