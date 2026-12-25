import { defineConfig } from "vite";

export default defineConfig({
  base: process.env.SAYL_BASE ?? "/",
  build: { target: "es2023", outDir: "dist" },
  worker: { format: "es" },
});
