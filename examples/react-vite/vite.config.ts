import { collectorBridge } from "@traceora/node";
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { traceoraPlugin } from "@traceora/vite-plugin";

// https://vite.dev/config/
export default defineConfig({
  resolve: { dedupe: ["react", "react-dom"] },
  server: {
    proxy: {
      "/api": "http://127.0.0.1:4000",
      "/graphql": "http://127.0.0.1:4000",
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
