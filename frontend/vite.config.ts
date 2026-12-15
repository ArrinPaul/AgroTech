import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // convex/_generated lives one level above frontend/
    fs: { allow: [".."] },
  },
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks: {
          // React core
          "vendor-react": ["react", "react-dom", "react-router-dom"],
          // Convex
          "vendor-convex": ["convex", "convex/react", "convex/browser"],
          // Charts
          "vendor-recharts": ["recharts"],
          // Icons
          "vendor-lucide": ["lucide-react"],
          // PDF export (heaviest — keep isolated)
          "vendor-pdf": ["jspdf", "jspdf-autotable"],
        },
      },
    },
  },
});
