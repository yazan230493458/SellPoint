import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,

  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "lib/single-flight.js",
    "lib/single-flight.d.ts",
    "lib/single-flight.js.map",
    "lib/single-flight.d.ts.map",
    "scripts/**",
  ]),
]);

export default eslintConfig;
