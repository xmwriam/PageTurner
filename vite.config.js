import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const page = (file) => fileURLToPath(new URL(file, import.meta.url));

/** Injects the exact built HTML/JS/CSS bundle URLs and a build hash into dist/sw.js so offline works on first visit. */
function precacheServiceWorker() {
  let outDir = "dist";
  return {
    name: "precache-service-worker",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    writeBundle(_options, bundle) {
      const swPath = path.resolve(outDir, "sw.js");
      let sw;
      try {
        sw = readFileSync(swPath, "utf8");
      } catch {
        return;
      }
      const builtAssets = Object.keys(bundle)
        .filter((file) => /\.(html|js|css)$/.test(file) && !/pdf\.worker|pdfjs-browser|pdf-cover/.test(file))
        .map((file) => `/${file}`);
      const urls = [...new Set(["/", "/index.html", "/reader.html", "/remote.html", "/logo.svg", "/manifest.webmanifest", ...builtAssets])];
      const version = createHash("sha256").update(urls.join("|")).digest("hex").slice(0, 10);

      sw = sw
        .replace(/const CACHE_NAME = "[^"]+";/, `const CACHE_NAME = "pageturner-shell-${version}";`)
        .replace(/const APP_SHELL = \[[^\]]*\];/, `const APP_SHELL = ${JSON.stringify(urls)};`);
      writeFileSync(swPath, sw);
    },
  };
}

export default defineConfig({
  plugins: [precacheServiceWorker()],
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
