import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    headers: {
      // Allow Privy's auth iframe to request fullscreen in dev
      'Permissions-Policy': 'fullscreen=(self "https://auth.privy.io")',
    },
    proxy: {
      "/dev-proxy": {
        target: process.env.VITE_API_BASE_URL || "https://speedrun-lockin-production.up.railway.app",
        changeOrigin: true,
        secure: false,
        rewrite: (p) => p.replace(/^\/dev-proxy/, ""),
      },
    },
  },
  plugins: [
    react(),
    mode === 'development' &&
    componentTagger(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      buffer: 'buffer',
    },
  },
  define: {
    global: 'globalThis',
  },
  optimizeDeps: {
    include: ['buffer'],
  },
}));
