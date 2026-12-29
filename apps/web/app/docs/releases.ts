import cli from "../../../../tools/cli/package.json";
import mcp from "../../../../tools/mcp/package.json";
import core from "../../../../packages/core/package.json";
import react from "../../../../packages/react/package.json";
import viteplugin from "../../../../packages/vite-plugin/package.json";
import express from "../../../../packages/express/package.json";
import node from "../../../../packages/node/package.json";
import next from "../../../../packages/next/package.json";
import playwright from "../../../../packages/playwright/package.json";

// Build the docs from package manifests. published.json records the last registry verification.
export const releaseVersion = core.version;
export const archiveVersion = "0.5.0";
export const packages = [
  core,
  react,
  viteplugin,
  express,
  node,
  next,
  playwright,
  cli,
  mcp,
].map(({ name, version, description }) => ({
  name,
  version,
  description,
  slug: name.split("/")[1],
}));
export const site = "https://traceora-web.vercel.app";
export const repo = "https://github.com/zuhaib-dev/traceora";
export const editions = ["stable", "previous", "archived"] as const;
export type Edition = (typeof editions)[number];
export const prefix: Record<Edition, string> = {
  stable: "",
  previous: "0.5.2",
  archived: archiveVersion,
};
export const versionLabel: Record<Edition, string> = {
  stable: releaseVersion,
  previous: prefix.previous,
  archived: archiveVersion,
};
export function url(slug = "", edition: Edition = "stable") {
  return ["", "docs", prefix[edition], slug]
    .filter((s, i) => !i || s)
    .join("/");
}
