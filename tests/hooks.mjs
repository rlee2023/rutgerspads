// Lets `node --test` run the app's TypeScript as-is: resolves the "@/" alias and extensionless
// relative imports the way Next does, and loads JSON imports without import attributes.
import { registerHooks } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SRC = new URL("../src/", import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) specifier = new URL(specifier.slice(2), SRC).href;
    const relative = specifier.startsWith(".") || specifier.startsWith("file:");
    if (relative && !/\.(m?[jt]sx?|json)$/.test(specifier)) {
      const base = specifier.startsWith("file:") ? specifier : new URL(specifier, context.parentURL).href;
      for (const ext of [".ts", ".tsx", "/index.ts"]) {
        if (existsSync(fileURLToPath(base + ext))) return next(base + ext, context);
      }
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url.endsWith(".json")) {
      return { format: "module", source: `export default ${readFileSync(fileURLToPath(url), "utf8")};`, shortCircuit: true };
    }
    return next(url, context);
  },
});
