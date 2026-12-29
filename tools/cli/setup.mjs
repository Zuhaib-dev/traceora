import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, join, resolve, parse, delimiter } from "node:path";
import {
  readFileSync,
  lstatSync,
  realpathSync,
  existsSync,
  mkdirSync,
  renameSync,
  writeFileSync,
  unlinkSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { parseArgs, isDeepStrictEqual } from "node:util";
import { createInterface } from "node:readline/promises";
import { parse as toml } from "smol-toml";
import json from "jsonc-parser";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const require = createRequire(import.meta.url);
const help = `traceora mcp list
traceora mcp setup|doctor|remove [--client codex|cursor|claude|vscode|windsurf]
  --demo          try a bundled checkout failure
  --report FILE   open a reviewed JSON report
  default         live access for the current project
  --apply         write or remove only the selected entry after preview
  --yes           alias for --apply`;
const home = homedir();
const clients = {
  codex: [
    join(process.env.CODEX_HOME || join(home, ".codex"), "config.toml"),
    "codex",
    "mcp_servers",
  ],
  cursor: [".cursor/mcp.json", "cursor", "mcpServers"],
  claude: [".mcp.json", "claude", "mcpServers"],
  vscode: [".vscode/mcp.json", "code", "servers"],
  windsurf: [
    join(home, ".codeium/windsurf/mcp_config.json"),
    "windsurf",
    "mcpServers",
  ],
};
function list() {
  const detected = [];
  for (const [id, [file, bin]] of Object.entries(clients)) {
    const found =
      existsSync(file) ||
      existsSync(join(home, "." + id)) ||
      (process.env.PATH || "")
        .split(delimiter)
        .some((dir) => existsSync(join(dir, bin)));
    if (found) detected.push(id);
    console.log(id, found ? "· detected" : "· optional", resolve(file));
  }
  return detected;
}
function read(file) {
  const root = parse(file).root;
  let part = root;
  for (const name of file.slice(root.length).split(/[\\/]/)) {
    part = join(part, name);
    const stat = lstatSync(part, { throwIfNoEntry: false });
    if (!stat) return { text: "", mode: 0o600 };
    if (stat.isSymbolicLink())
      throw Error("Refusing linked configuration path");
    if (part === file) {
      if (!stat.isFile() || stat.size > 2 ** 20 || stat.nlink !== 1)
        throw Error("Expected a regular config under 1 MiB");
      return { text: readFileSync(file, "utf8"), mode: stat.mode & 0o777 };
    }
  }
}
function save(file, before, text) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const tmp = file + "." + randomUUID();
  writeFileSync(tmp, text, { mode: before.mode, flag: "wx" });
  try {
    if (!isDeepStrictEqual(read(file), before))
      throw Error("Configuration changed. Preview again.");
    renameSync(tmp, file);
  } finally {
    if (existsSync(tmp)) unlinkSync(tmp);
  }
}
function object(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function decode(text, isToml) {
  if (!text.trim()) return {};
  if (isToml) {
    try {
      return structuredClone(toml(text));
    } catch {
      throw Error("Invalid TOML. Check the client settings.");
    }
  }
  const errors = [];
  const tree = json.parseTree(text, errors, { allowTrailingComma: true });
  function unique(node) {
    if (node.type === "object") {
      const keys = node.children.map((p) => p.children[0].value);
      if (new Set(keys).size !== keys.length || keys.includes("__proto__"))
        throw Error("Unsafe or duplicate config key");
    }
    node.children?.forEach(unique);
  }
  if (errors.length || tree?.type !== "object")
    throw Error("Invalid MCP JSON configuration");
  unique(tree);
  return structuredClone(json.getNodeValue(tree));
}
function edit(text, id, group, key, entry, remove) {
  const isToml = id === "codex";
  const config = decode(text, isToml);
  if (Object.hasOwn(config, group) && !object(config[group]))
    throw Error("Invalid server table");
  const existing = config[group]?.[key];
  if (existing !== undefined && !isDeepStrictEqual(existing, entry))
    throw Error(
      "Conflicting Traceora entry. Check the source, project and installed paths. No changes made.",
    );
  if (remove ? !existing : existing) return text;
  let next;
  if (isToml) {
    const block = `# Traceora managed · ${key}\n[mcp_servers.${key}]\ncommand = ${JSON.stringify(entry.command)}\nargs = ${JSON.stringify(entry.args)}\n`;
    if (remove && !text.includes(block))
      throw Error("Managed TOML was edited. Review it manually.");
    next = remove
      ? text.replace(block, "")
      : text + (text && !text.endsWith("\n") ? "\n" : "") + block;
  } else {
    const source = text.trim() ? text : "{}\n";
    next = json.applyEdits(
      source,
      json.modify(source, [group, key], remove ? undefined : entry, {
        formattingOptions: {
          insertSpaces: true,
          tabSize: 2,
          eol: source.includes("\r\n") ? "\r\n" : "\n",
        },
      }),
    );
  }
  const expected = { ...config, [group]: { ...config[group], [key]: entry } };
  if (remove) delete expected[group][key];
  const actual = decode(next, isToml);
  if (remove && !Object.keys(expected[group]).length && !actual[group])
    delete expected[group];
  if (!isDeepStrictEqual(actual, expected))
    throw Error("Cannot preserve other settings. No changes made.");
  return next;
}
async function probe(entry, doctor) {
  const client = new Client({ name: "traceora-doctor", version: "1" });
  const transport = new StdioClientTransport({
    command: entry.command,
    args: entry.args,
    env: { TMPDIR: process.env.TMPDIR || "/tmp" },
    stderr: "ignore",
  });
  const options = { timeout: 5000 };
  try {
    await client.connect(transport, options);
    const { tools } = await client.listTools({}, options);
    if (tools.length !== 8 || !tools.every((t) => t.annotations?.readOnlyHint))
      throw Error();
    const live = entry.args[1] === "--connect";
    const name = live ? "traceora_sessions" : "traceora_status";
    const res = await client.callTool(
      { name, arguments: {} },
      undefined,
      options,
    );
    if (!live && !JSON.parse(res.content[0].text).rows?.[0]?.available)
      throw Error();
    console.log(
      "Verified 8 read-only tools.",
      live
        ? "Live access requires separate approval inside your assistant."
        : "Report loaded.",
    );
    if (live && doctor) {
      const { checkCollector } = await import("@traceora/mcp/health");
      const problem = await checkCollector(entry.args[2]);
      if (problem) {
        process.exitCode = 1;
        console.error(problem);
      } else
        console.log(
          "Collector paired. Check active grants in DevTools → AI connections.",
        );
    }
  } catch {
    throw Error(
      "MCP check failed. Build the tools and check the selected report.",
    );
  } finally {
    await client.close();
  }
}
export async function run(args) {
  const [action, ...flags] = args;
  if (!action || action === "--help") {
    console.log(help);
    return;
  }
  if (action === "list" && !flags.length) {
    list();
    return;
  }
  const { values: v } = parseArgs({
    args: flags,
    options: {
      client: { type: "string" },
      report: { type: "string" },
      demo: { type: "boolean" },
      apply: { type: "boolean" },
      yes: { type: "boolean" },
    },
  });
  const apply = v.apply || v.yes;
  if (
    !["setup", "remove", "doctor"].includes(action) ||
    (v.report !== undefined && (!v.report || v.demo)) ||
    (action === "doctor" && apply)
  )
    throw Error(help);
  const prompt =
    process.stdin.isTTY && process.stdout.isTTY
      ? createInterface({ input: process.stdin, output: process.stdout })
      : null;
  try {
    let id = v.client;
    const guided = !id && prompt && !v.report && !v.demo && action === "setup";
    if (!id) {
      const detected = list();
      if (!prompt) throw Error("Select a client with --client");
      id =
        (
          await prompt.question(
            "Choose a client [" + (detected[0] || "codex") + "] ",
          )
        ).trim() ||
        detected[0] ||
        "codex";
    }
    if (!Object.hasOwn(clients, id)) throw Error(help);
    const [path, , group] = clients[id],
      file = resolve(path);
    if (guided) {
      const mode =
        (
          await prompt.question(
            "Try the checkout demo or connect this live project? [demo/live] ",
          )
        )
          .trim()
          .toLowerCase() || "demo";
      if (!["demo", "live"].includes(mode)) throw Error("Choose demo or live.");
      v.demo = mode === "demo";
    }
    const demo = v.demo,
      report = v.report;
    const key = demo
      ? "traceora-demo"
      : report
        ? "traceora-report"
        : "traceora";
    const source = demo
      ? require.resolve("@traceora/mcp/demo")
      : report
        ? resolve(report)
        : realpathSync(".");
    if (!demo && !report && process.platform === "win32" && action !== "remove")
      throw Error("Use --demo or --report on Windows.");
    const entry = {
      command: process.execPath,
      args: [
        require.resolve("@traceora/mcp/server"),
        demo || report ? "--report" : "--connect",
        source,
      ],
    };
    if (["vscode", "claude"].includes(id)) entry.type = "stdio";
    if (!existsSync(entry.args[0]))
      throw Error(
        "MCP server missing. Run pnpm build in the development checkout or reinstall the CLI.",
      );
    const before = read(file);
    const remove = action === "remove";
    const next = edit(before.text, id, group, key, entry, remove);
    console.log(remove ? "Remove" : "Configure", key, "in", file);
    console.log(JSON.stringify(entry));
    if (action === "doctor" && next !== before.text)
      throw Error("Missing registration. Run mcp setup with the same options.");
    if (!remove) await probe(entry, action === "doctor");
    if (process.exitCode) return;
    if (next === before.text) {
      console.log(remove ? "Already absent." : "Already configured.");
      return;
    }
    if (id === "codex" || id === "windsurf")
      console.log(
        "User-wide registration. This source is visible to the client across workspaces.",
      );
    console.log(
      "Client may send summaries to its provider. Keep machine-specific paths out of Git.",
    );
    if (
      !apply &&
      (!prompt ||
        !/^y(es)?$/i.test(await prompt.question("Apply this change? [y/N] ")))
    ) {
      console.log("Preview only. Repeat with --apply to write.");
      return;
    }
    save(file, before, next);
    console.log(
      "Saved. Restart the client.",
      remove
        ? "Revoke existing grants in the collector."
        : demo || report
          ? "Ask it to call traceora_issues."
          : "Run traceora collector, pair DevTools and ask your client to call traceora_status.",
    );
  } finally {
    prompt?.close();
  }
}
