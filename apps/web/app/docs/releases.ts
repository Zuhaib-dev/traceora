import release from "./published.json";
import core from "../../../../packages/core/package.json";
import react from "../../../../packages/react/package.json";
import viteplugin from "../../../../packages/vite-plugin/package.json";
import express from "../../../../packages/express/package.json";
import node from "../../../../packages/node/package.json";
import next from "../../../../packages/next/package.json";
import playwright from "../../../../packages/playwright/package.json";

// Update after all seven packages have shipped. Builds never depend on npm access.
export const published = release.version;
export const archiveVersion = "0.5.0";
export const packages = [
  core,
  react,
  viteplugin,
  express,
  node,
  next,
  playwright,
].map(({ name, version, description }) => ({
  name,
  version,
  description,
  slug: name.split("/")[1],
}));
export const site = "https://traceora-web.vercel.app";
export const repo = "https://github.com/zuhaib-dev/traceora";
export function url(slug = "", archived = false) {
  return (
    "/docs" + (archived ? "/" + archiveVersion : "") + (slug ? "/" + slug : "")
  );
}
