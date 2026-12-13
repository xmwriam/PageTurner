import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

const page = (file) => fileURLToPath(new URL(file, import.meta.url));

export default defineConfig({
  build: {
    target: "es2022", // pdf.js uses top-level await
    rollupOptions: {
      // Three separate pages: the library (home), the reader and the phone remote.
      input: {
        library: page("./index.html"),
        reader: page("./reader.html"),
        remote: page("./remote.html"),
      },
    },
  },
  optimizeDeps: { exclude: ["pdfjs-dist"] },
  test: {
    environment: "jsdom",
    include: ["tests/**/*.test.js"],
  },
});
