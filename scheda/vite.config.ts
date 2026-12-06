import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// base relativa: funziona su GitHub Pages (/Eryda_GDR/) e in locale
export default defineConfig({
  base: "./",
  plugins: [react()],
  server: { fs: { allow: [".."] } },
});
