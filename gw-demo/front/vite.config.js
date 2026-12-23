import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 만든 결과를 Spring 의 static 으로 바로 떨어뜨린다.
// 개발 중에는 5273 에서 돌리고 /api 는 8912 로 넘긴다.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5273,
    proxy: {
      "/api": "http://localhost:8912",
      "/wopi": "http://localhost:8912",
    },
  },
  build: {
    outDir: "../src/main/resources/static",
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
  },
});
