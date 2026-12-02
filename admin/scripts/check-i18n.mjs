// Fails when en.json and hi.json differ in keys or {{placeholders}}, or contain empty strings.
import { readFileSync } from 'node:fs';

const load = (lang) =>
  JSON.parse(readFileSync(new URL(`../src/i18n/locales/${lang}.json`, import.meta.url), 'utf8'));

function flatten(tree, prefix = '', out = {}) {
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') out[path] = value;
    else flatten(value, path, out);
  }
  return out;
}

const placeholders = (s) =>
  [...s.matchAll(/\{\{(\w+)\}\}/g)]
    .map((m) => m[1])
    .sort()
    .join(',');
const en = flatten(load('en'));
const hi = flatten(load('hi'));
const problems = [];

for (const key of new Set([...Object.keys(en), ...Object.keys(hi)])) {
  if (!(key in en)) problems.push(`missing in en: ${key}`);
  else if (!(key in hi)) problems.push(`missing in hi: ${key}`);
  else {
    if (!en[key].trim() || !hi[key].trim()) problems.push(`empty: ${key}`);
    if (placeholders(en[key]) !== placeholders(hi[key]))
      problems.push(`placeholders differ: ${key}`);
  }
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`i18n OK: ${Object.keys(en).length} keys in en and hi`);
