import fs from "node:fs";
import path from "node:path";

const messagesDir = path.join(process.cwd(), "messages");
const baselineLocale = "en";
const targets = ["es", "ar"];

const read = (locale) =>
  JSON.parse(fs.readFileSync(path.join(messagesDir, `${locale}.json`), "utf8"));

const setDeep = (obj, keyPath, value) => {
  const parts = keyPath.split(".");
  let current = obj;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const part = parts[i];
    if (typeof current[part] !== "object" || current[part] === null) {
      current[part] = {};
    }
    current = current[part];
  }
  current[parts[parts.length - 1]] = value;
};

const flatten = (value, prefix = "") => {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return prefix ? { [prefix]: value } : {};
  }
  return Object.entries(value).reduce((acc, [key, child]) => {
    const next = prefix ? `${prefix}.${key}` : key;
    return { ...acc, ...flatten(child, next) };
  }, {});
};

const baseline = read(baselineLocale);
const flatBaseline = flatten(baseline);

for (const locale of targets) {
  const data = read(locale);
  const flat = flatten(data);
  let added = 0;
  for (const [key, value] of Object.entries(flatBaseline)) {
    if (!(key in flat)) {
      setDeep(data, key, value);
      added += 1;
    }
  }
  if (added > 0) {
    fs.writeFileSync(
      path.join(messagesDir, `${locale}.json`),
      `${JSON.stringify(data, null, 2)}\n`,
      "utf8",
    );
    console.log(`[${locale}] added ${added} keys from ${baselineLocale}`);
  } else {
    console.log(`[${locale}] already complete`);
  }
}