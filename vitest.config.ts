import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}", "tests/**/*.{test,spec}.{ts,tsx}"],
  },
  resolve: {
    alias: [
      { find: "@/lib/payrollDocuments", replacement: path.resolve(__dirname, "./src/lib/payrollDocumentsV3.ts") },
      { find: "@/lib/payrollPageDocuments", replacement: path.resolve(__dirname, "./src/lib/payrollPageDocumentsCompat.ts") },
      { find: "@/lib/pdfGenerator", replacement: path.resolve(__dirname, "./src/lib/pdfGeneratorPraia.ts") },
      { find: "@", replacement: path.resolve(__dirname, "./src") },
    ],
  },
});
