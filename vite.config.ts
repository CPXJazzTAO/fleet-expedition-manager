import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { readFileSync } from "node:fs";
const assets: Record<string, string> = {
  "worker.min.js": "tesseract.js/dist/worker.min.js",
};
for (const lang of ["chi_sim", "eng"])
  assets[lang + ".traineddata.gz"] =
    "@tesseract.js-data/" +
    lang +
    (lang === "chi_sim" ? "/4.0.0/" : "/4.0.0_best_int/") +
    lang +
    ".traineddata.gz";
for (const mode of ["lstm", "simd-lstm"]) {
  const file = "tesseract-core-" + mode + ".wasm.js";
  assets[file] = "tesseract.js-core/" + file;
}
const load = (name: string) => readFileSync("node_modules/" + assets[name]);
export default defineConfig({
  base: "./",
  plugins: [
    react(),
    tailwind(),
    {
      name: "local-ocr",
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const key = req.url?.split("?")[0].split("/").pop();
          if (!key || !Object.hasOwn(assets, key)) return next();
          res.setHeader(
            "Content-Type",
            key.endsWith(".js")
              ? "text/javascript"
              : "application/octet-stream",
          );
          res.end(load(key));
        });
      },
      generateBundle() {
        for (const name of Object.keys(assets))
          this.emitFile({
            type: "asset",
            fileName: "ocr/" + name,
            source: load(name),
          });
      },
    },
  ],
});
