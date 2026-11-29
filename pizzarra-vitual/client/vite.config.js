import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const backend = "http://localhost:3000";

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "../public",
    emptyOutDir: false,
  },
  server: {
    proxy: {
      "/js": backend,
      "/peerjs": { target: backend, ws: true },
      "/rtc-config": backend,
      "/socket.io": { target: backend, ws: true },
    },
  },
});
