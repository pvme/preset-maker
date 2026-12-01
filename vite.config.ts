import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import dns from "dns";
import path from "path";
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));

dns.setDefaultResultOrder("verbatim");

export default defineConfig({
  base: "/preset-maker/",
  plugins: [react()],
  resolve: {
    alias: {
      fs: path.resolve(root, "utility/empty-module.js"),
      path: path.resolve(root, "utility/empty-module.js"),
      url: path.resolve(root, "utility/empty-module.js"),
      "source-map-js": path.resolve(root, "utility/empty-module.js"),
    },
  },
  server: {
    host: "localhost",
    port: 3000,
  },
});
