import { defineConfig } from "@lovable.dev/vite-tanstack-config";

const explicitPreset =
  process.env["NITRO_PRESET"]?.trim() || (process.env["VERCEL"] ? "vercel" : undefined);

export default defineConfig({
  ...(explicitPreset ? { nitro: { preset: explicitPreset } } : {}),
  vite: {
    server: {
      proxy: {
        "/api": {
          target: process.env["VITE_BACKEND_ORIGIN"] ?? "http://localhost:8000",
          changeOrigin: true,
        },
      },
    },
  },
  tanstackStart: {
    server: { entry: "server" },
  },
});
