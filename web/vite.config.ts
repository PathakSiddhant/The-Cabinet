import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import Icons from "unplugin-icons/vite";

const API = `http://127.0.0.1:${process.env.CABINET_PORT ?? 4747}`;

export default defineConfig({
  plugins: [react(), tailwindcss(), Icons({ compiler: "jsx", jsx: "react", scale: 1 })],
  server: {
    port: 4748,
    strictPort: true,
    proxy: {
      "/api": { target: API, changeOrigin: false },
      "/oauth": { target: API, changeOrigin: false },
    },
  },
  build: {
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ["three", "@react-three/fiber", "@react-three/drei"],
        },
      },
    },
  },
});
