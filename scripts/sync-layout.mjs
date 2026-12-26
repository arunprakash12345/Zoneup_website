// Copies partials/header.html and partials/footer.html into every page, and
// stamps local CSS/JS links with a content hash so browsers fetch new versions.
//
//   npm run sync    update the pages
//   npm run check   exit 1 if any page is out of date (changes nothing)
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PAGES = [
  'index.html',
  'neighbors.html',
  'post-guidance.html',
  'privacy-policy.html',
  'terms-of-service.html',
  'delete-account.html',
];

const root = new URL('../', import.meta.url);
const path = (file) => fileURLToPath(new URL(file, root));
const read = (file) => readFileSync(path(file), 'utf8');
const checkOnly = process.argv.includes('--check');

const partials = {
  header: read('partials/header.html').trim(),
  footer: read('partials/footer.html').trim(),
};

function replaceBlock(html, tag, page) {
  const pattern = new RegExp(`<${tag} class="${tag}"[^>]*>[\\s\\S]*?</${tag}>`, 'g');
  const count = (html.match(pattern) || []).length;
  if (count !== 1) throw new Error(`${page}: expected one <${tag} class="${tag}">, found ${count}`);
  return html.replace(pattern, () => partials[tag]);
}

const hashes = new Map();
function hash(file) {
  if (!hashes.has(file)) {
    hashes.set(file, createHash('sha256').update(readFileSync(path(file))).digest('hex').slice(0, 8));
  }
  return hashes.get(file);
}

function stampAssets(html) {
  return html.replace(
    /(<(?:link|script)\b[^>]*?\b(?:href|src)=")(?!https?:|\/\/)([^"?]+\.(?:css|js))(?:\?[^"]*)?"/g,
    (_, start, file) => `${start}${file}?v=${hash(file)}"`,
  );
}

// Work out every page before writing any, so an error leaves nothing half-updated.
const stale = PAGES.map((page) => {
  const before = read(page);
  let after = replaceBlock(before, 'header', page);
  after = replaceBlock(after, 'footer', page);
  return { page, before, after: stampAssets(after) };
}).filter(({ before, after }) => before !== after);

for (const { page, after } of stale) {
  if (!checkOnly) writeFileSync(path(page), after);
  console.log(`${checkOnly ? 'out of date' : 'updated'}: ${page}`);
}
if (!stale.length) console.log('All pages are up to date.');
if (checkOnly && stale.length) {
  console.log('Run "npm run sync" to fix.');
  process.exitCode = 1;
}
