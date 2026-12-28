import { collectorBridge } from "@traceora/node";
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { traceoraPlugin } from "@traceora/vite-plugin";

const api = "http://127.0.0.1:" + Number(process.env.TRACEORA_API_PORT ?? 4000);
export default defineConfig({
  resolve: { dedupe: ["react", "react-dom"] },
  server: {
    proxy: {
      "/api": api,
      "/graphql": api,
    },
  },
  plugins: [
    traceoraPlugin({
      collector: process.env.TRACEORA_ORIGIN
        ? collectorBridge(
            process.env.TRACEORA_PROJECT ?? resolve(process.cwd(), "../.."),
            process.env.TRACEORA_ORIGIN,
          )
        : undefined,
    }),
    react(),
  ],
});
