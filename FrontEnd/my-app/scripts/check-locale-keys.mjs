import fs from "node:fs";
import path from "node:path";

const messagesDir = path.join(process.cwd(), "messages");
const baselineLocale = "en";
const compareLocales = ["ar", "es"];

const flatten = (value, prefix = "") => {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return prefix ? { [prefix]: value } : {};
  }
  return Object.entries(value).reduce((acc, [key, child]) => {
    const next = prefix ? `${prefix}.${key}` : key;
    return { ...acc, ...flatten(child, next) };
  }, {});
};

const readLocale = (locale) => {
  const file = path.join(messagesDir, `${locale}.json`);
  return flatten(JSON.parse(fs.readFileSync(file, "utf8")));
};

const baseline = readLocale(baselineLocale);
const baselineKeys = new Set(Object.keys(baseline));

let hadMissing = false;

for (const locale of compareLocales) {
  const keys = new Set(Object.keys(readLocale(locale)));
  const missing = [...baselineKeys].filter((key) => !keys.has(key));
  const extra = [...keys].filter((key) => !baselineKeys.has(key));
  if (missing.length) {
    hadMissing = true;
    console.error(`[${locale}] missing ${missing.length} keys`);
    for (const key of missing.slice(0, 20)) {
      console.error(`  missing: ${key}`);
    }
    if (missing.length > 20) console.error(`  ... ${missing.length - 20} more missing`);
  }
  if (extra.length) {
    console.warn(`[${locale}] ${extra.length} keys not present in ${baselineLocale} (allowed)`);
  }
}

if (hadMissing) {
  process.exit(1);
}

console.log(
  `Locale key parity OK (${baselineLocale} vs ${compareLocales.join(", ")}; ${baselineKeys.size} keys)`,
);