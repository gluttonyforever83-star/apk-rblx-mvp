import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@shared": path.resolve(__dirname, "../shared") } },
  server: {
    host: true, // доступ с телефона по Wi-Fi
    fs: { allow: [".."] },
    proxy: { "/api": { target: "http://localhost:2567", rewrite: (p) => p.replace(/^\/api/, "") } },
  },
});
