#!/usr/bin/env node
import ts from "typescript";
import { createRequire } from "node:module";
import {
  existsSync,
  lstatSync,
  readFileSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { randomUUID } from "node:crypto";

const help = `Traceora CLI · Node 22.13+
traceora <init|setup|doctor|status|remove|rollback> [directory] [--framework react|next|express] [--apply]
App edits need --apply. MCP setup asks before writing unless --apply is supplied. Run from the application package directory or pass it explicitly.
traceora collector
traceora mcp <setup|doctor|remove|list> [--client codex] [--demo | --report FILE] [--apply]`;
const names = [
  "react",
  "react-dom",
  "vite",
  "next",
  "express",
  "@tanstack/react-query",
  "@tanstack/query-core",
  "zustand",
  "@reduxjs/toolkit",
  "@traceora/core",
  "@traceora/react",
  "@traceora/next",
  "@traceora/express",
  "@traceora/vite-plugin",
  "@traceora/node",
];
const specs = {
  next: {
    files: ["app/layout", "src/app/layout"],
    ext: ["tsx", "jsx"],
    pkg: "@traceora/next",
    entry: "@traceora/next/client",
    symbol: "TraceoraNextProvider",
  },
  react: {
    files: ["src/main", "src/index", "main"],
    ext: ["tsx", "jsx"],
    pkg: "@traceora/react",
    symbol: "TraceoraProvider",
  },
  express: {
    files: ["src/index", "src/server", "src/app", "server", "index", "app"],
    ext: ["ts", "js", "mjs", "mts"],
    pkg: "@traceora/express",
    symbol: "traceora",
  },
};
function read(root, name) {
  let file = root;
  for (const part of name.split("/")) {
    file = join(file, part);
    if (!existsSync(file)) return;
    if (lstatSync(file).isSymbolicLink())
      throw Error("Refusing linked entry " + name);
  }
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.size > 1024 * 1024 || stat.nlink !== 1)
    throw Error("Expected a small regular file " + name);
  const bytes = readFileSync(file);
  const text = bytes.toString("utf8");
  if (!bytes.equals(Buffer.from(text))) throw Error("Expected UTF-8 text");
  return { file, text, mode: stat.mode };
}
function parse(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  if (source.parseDiagnostics.length)
    throw Error("Cannot safely parse " + file);
  return source;
}
function collect(source, match) {
  const result = [];
  function visit(node) {
    if (match(node)) result.push(node);
    ts.forEachChild(node, visit);
  }
  visit(source);
  return result;
}
function one(items, message) {
  if (items.length !== 1) throw Error(message);
  return items[0];
}
function plan(kind, spec, file, text) {
  const source = parse(file, text);
  const nl = text.includes("\r\n") ? "\r\n" : "\n";
  const alias = "TraceoraLocal";
  const marker = "/* traceora:setup:v1 */";
  const entry = spec.entry ?? spec.pkg;
  const statement =
    marker +
    " import { " +
    spec.symbol +
    " as " +
    alias +
    ' } from "' +
    entry +
    '";' +
    nl;
  const open =
    kind === "express"
      ? ""
      : "<TraceoraLocal config={{ devtools: true, autoTrace: true }}>";
  const close = kind === "express" ? "" : "</TraceoraLocal>";
  const imports = source.statements.filter(ts.isImportDeclaration);
  const manual = imports.some(
    (n) =>
      n.moduleSpecifier.text === entry &&
      n.importClause?.namedBindings &&
      (!ts.isNamedImports(n.importClause.namedBindings) ||
        n.importClause.namedBindings.elements.some(
          (e) => (e.propertyName ?? e.name).text === spec.symbol,
        )),
  );
  if (text.includes(marker)) {
    if (!text.includes(statement) || text.split(marker).length !== 2)
      throw Error("Managed import changed. Review manually.");
    let previous = text.replace(statement, "");
    if (kind === "express") {
      const line = one(
        previous.match(/[a-zA-Z_$][\w$]*\.use\(TraceoraLocal\(\)\);/g) ?? [],
        "Managed middleware changed",
      );
      previous = previous.replace(nl + line, "");
    } else {
      if (!previous.includes(open) || !previous.includes(close))
        throw Error("Managed provider changed");
      previous = previous.replace(open, "").replace(close, "");
    }
    if (previous.includes(alias))
      throw Error("Managed binding changed or reused. Review manually.");
    const rebuilt = plan(kind, spec, file, previous);
    if (rebuilt.next !== text)
      throw Error("Setup moved or changed. Review manually.");
    return { state: "managed", next: previous };
  }
  if (
    manual ||
    (kind === "next" &&
      imports.some(
        (n) =>
          n.moduleSpecifier.text === "@traceora/react" &&
          n.getText(source).includes("TraceoraProvider"),
      ))
  )
    return { state: "manual" };
  if (text.includes(alias)) throw Error("TraceoraLocal already exists");
  const edits = [];
  if (kind === "express") {
    const declarations = source.statements
      .filter(ts.isVariableStatement)
      .flatMap((s) => [...s.declarationList.declarations])
      .filter(
        (d) =>
          ts.isIdentifier(d.name) &&
          d.initializer &&
          ts.isCallExpression(d.initializer) &&
          d.initializer.expression.getText(source) === "express" &&
          !d.initializer.arguments.length,
      );
    const app = one(declarations, "Expected one top-level Express application");
    if (
      !imports.some(
        (n) =>
          n.moduleSpecifier.text === "express" &&
          n.importClause?.name?.text === "express",
      )
    )
      throw Error("Expected a default Express import");
    const declaration = app.parent.parent;
    if (declaration.declarationList.declarations.length !== 1)
      throw Error("Use a standalone Express declaration");
    edits.push([
      declaration.end,
      nl + app.name.text + ".use(TraceoraLocal());",
    ]);
  } else {
    let start, end;
    if (kind === "next") {
      const body = one(
        collect(
          source,
          (n) =>
            ts.isJsxElement(n) &&
            n.openingElement.tagName.getText(source) === "body",
        ),
        "Expected one App Router body",
      );
      const child = one(
        body.children.filter(
          (n) =>
            ts.isJsxExpression(n) &&
            n.expression?.getText(source) === "children",
        ),
        "Expected children directly inside body",
      );
      start = child.getStart(source);
      end = child.end;
    } else {
      const roots = imports
        .filter((n) => n.moduleSpecifier.text === "react-dom/client")
        .flatMap((n) => {
          const bindings = n.importClause?.namedBindings;
          if (!bindings) return [];
          if (ts.isNamespaceImport(bindings))
            return [bindings.name.text + ".createRoot"];
          return bindings.elements
            .filter((e) => (e.propertyName ?? e.name).text === "createRoot")
            .map((e) => e.name.text);
        });
      for (const n of imports)
        if (
          n.moduleSpecifier.text === "react-dom/client" &&
          n.importClause?.name
        )
          roots.push(n.importClause.name.text + ".createRoot");
      const rootCall = (n) =>
        n &&
        ts.isCallExpression(n) &&
        roots.includes(n.expression.getText(source));
      const vars = source.statements
        .filter(ts.isVariableStatement)
        .flatMap((n) => [...n.declarationList.declarations])
        .filter((d) => rootCall(d.initializer))
        .map((d) => d.name.getText(source));
      const renders = source.statements
        .filter(ts.isExpressionStatement)
        .map((n) => n.expression)
        .filter(
          (c) =>
            ts.isCallExpression(c) &&
            ts.isPropertyAccessExpression(c.expression) &&
            c.expression.name.text === "render" &&
            (rootCall(c.expression.expression) ||
              vars.includes(c.expression.expression.getText(source))),
        );
      const render = one(renders, "Expected one top-level createRoot render");
      const child = one(render.arguments, "Expected one React render argument");
      if (
        !ts.isJsxElement(child) &&
        !ts.isJsxSelfClosingElement(child) &&
        !ts.isJsxFragment(child)
      )
        throw Error("Expected JSX in render");
      start = child.getStart(source);
      end = child.end;
    }
    edits.push([start, open], [end, close]);
  }
  const first =
    imports[0] ??
    source.statements.find(
      (n) => !(ts.isExpressionStatement(n) && ts.isStringLiteral(n.expression)),
    );
  if (!first) throw Error("Missing entry point");
  edits.push([first.getStart(source), statement]);
  let next = text;
  for (const [pos, insert] of edits.sort((a, b) => b[0] - a[0]))
    next = next.slice(0, pos) + insert + next.slice(pos);
  parse(file, next);
  return { state: "absent", next };
}
function replace(root, name, before, next) {
  const temp = before.file + ".traceora-" + randomUUID();
  writeFileSync(temp, next, { flag: "wx", mode: before.mode & 0o777 });
  try {
    if (read(root, name)?.text !== before.text)
      throw Error("File changed during setup");
    renameSync(temp, before.file);
  } finally {
    if (existsSync(temp)) unlinkSync(temp);
  }
}
function main() {
  const [action, ...args] = process.argv.slice(2);
  const command = action === "init" ? "setup" : action;
  if (!command || command === "--help") {
    console.log(help);
    return;
  }
  const selector = args.indexOf("--framework");
  const framework = selector < 0 ? undefined : args.splice(selector, 2)[1];
  if (selector >= 0 && !["react", "express", "next"].includes(framework))
    throw Error(help);
  const apply = args.includes("--apply"),
    dirs = args.filter((a) => a !== "--apply");
  if (
    !["setup", "doctor", "status", "remove", "rollback"].includes(command) ||
    dirs.length > 1 ||
    dirs[0]?.startsWith("-") ||
    (apply && ["doctor", "status"].includes(command))
  )
    throw Error(help);
  const root = realpathSync(resolve(dirs[0] ?? "."));
  const manifest = read(root, "package.json");
  if (!manifest)
    throw Error("Choose the directory containing the app package.json");
  const pkg = JSON.parse(manifest.text);
  const declared = { ...pkg.dependencies, ...pkg.devDependencies };
  const require = createRequire(manifest.file);
  function installed(name) {
    try {
      require.resolve(name);
      return true;
    } catch {
      return false;
    }
  }
  console.log("Project", root);
  for (const name of names)
    if (declared[name])
      console.log(
        name,
        declared[name],
        installed(name) ? "installed" : "missing",
      );
  const kinds = [
    ...(declared.next ? ["next"] : []),
    ...(declared.react && (!declared.next || framework === "react")
      ? ["react"]
      : []),
    ...(declared.express ? ["express"] : []),
  ];
  const kind = one(
    framework ? kinds.filter((kind) => kind === framework) : kinds,
    "Choose a declared app with --framework react, --framework next or --framework express",
  );
  const spec = specs[kind];
  const candidates = spec.files
    .flatMap((file) => spec.ext.map((ext) => file + "." + ext))
    .filter((name) => existsSync(join(root, name)));
  const name = one(
    candidates,
    "Expected one conventional entry. Found " +
      (candidates.join(", ") || "none"),
  );
  const before = read(root, name);
  if (!before || relative(root, before.file).startsWith(".." + sep))
    throw Error("Invalid entry");
  const { state, next } = plan(kind, spec, before.file, before.text);
  const ready = !!declared[spec.pkg] && installed(spec.entry ?? spec.pkg);
  console.log("Entry", name, "·", state);
  if (!ready)
    console.log(
      "Install",
      spec.pkg,
      "in this app before applying setup. No install was run.",
    );
  if (kind !== "express" && declared.vite && !declared["@traceora/vite-plugin"])
    console.log(
      "Optional: Vite plugin for component tracing and editor links.",
    );
  if (
    declared.zustand ||
    declared["@reduxjs/toolkit"] ||
    declared["@tanstack/react-query"] ||
    declared["@tanstack/query-core"]
  )
    console.log(
      "Optional: subscribe to your store or query client using https://traceora-web.vercel.app/docs/state.",
    );
  if (kind === "react" && ready && installed("react")) {
    const linked = createRequire(require.resolve(spec.pkg));
    if (linked.resolve("react") !== require.resolve("react"))
      console.log(
        'Linked packages resolve different React copies. For Vite use resolve.dedupe = ["react", "react-dom"] and verify a single React instance in the browser.',
      );
  }
  if (command === "status") return;
  if (command === "doctor") {
    const missing = names.filter((n) => declared[n] && !installed(n));
    if (
      !ready ||
      missing.length ||
      state === "absent" ||
      Number(process.versions.node.split(".")[0]) < 22
    )
      throw Error("Check dependencies, Node 22+ and setup above.");
    console.log(
      "Static checks passed. Start the development app and verify a trace.",
    );
    return;
  }
  if (state === "manual") {
    console.log("Existing manual integration left untouched.");
    return;
  }
  if ((command === "setup") === (state === "managed")) {
    console.log("No changes needed.");
    return;
  }
  const old = before.text.split(/\r?\n/),
    updated = next.split(/\r?\n/);
  console.log("---", name);
  console.log("+++", name);
  for (const [sign, lines, other] of [
    ["-", old, updated],
    ["+", updated, old],
  ]) {
    const rest = new Map();
    for (const line of other) rest.set(line, (rest.get(line) ?? 0) + 1);
    for (const line of lines) {
      if (rest.get(line)) rest.set(line, rest.get(line) - 1);
      else console.log(sign + line);
    }
  }
  if (!apply) {
    console.log("Preview only. Repeat with --apply to write.");
    return;
  }
  if (command === "setup" && !ready) throw Error("Missing Traceora dependency");
  if (
    command === "setup" &&
    plan(kind, spec, before.file, next).next !== before.text
  )
    throw Error("Setup cannot be reversed safely");
  replace(root, name, before, next);
  console.log(
    command === "setup"
      ? "Applied. Run your development server and trigger a request."
      : "Removed managed integration.",
  );
}
try {
  if (process.argv[2] === "mcp")
    await (await import("./setup.mjs")).run(process.argv.slice(3));
  else if (process.argv[2] === "collector" && process.argv.length === 3)
    await import("@traceora/mcp/collector");
  else main();
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
