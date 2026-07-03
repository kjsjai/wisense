import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

// Local dev: the /api proxy forwards to the NestJS API on :3000 (which runs
// in mock data mode). On the VPS, Nginx performs the same routing, so the
// frontend code is identical in both environments.
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "WiSense Monitoring System",
        short_name: "WiSense",
        description:
          "Privacy-preserving Wi-Fi based sensing and analytics — no cameras.",
        theme_color: "#0f172a",
        background_color: "#0f172a",
        display: "standalone",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
        ],
      },
    }),
  ],
  // @wisense/shared is a linked workspace package compiled to CommonJS;
  // Vite only applies CJS->ESM named-export interop to pre-bundled deps,
  // so it must be listed explicitly (dev) and included for rollup (build).
  optimizeDeps: {
    include: ["@wisense/shared"],
  },
  build: {
    commonjsOptions: {
      include: [/packages[\\/]shared/, /node_modules/],
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },
    },
  },
});
