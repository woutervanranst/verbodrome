#!/usr/bin/env node
/**
 * Add a background picture: `npm run background -w verbodrome -- <picture> <language> <name> "<description>"`.
 *
 * Converts the picture to WebP as `src/backgrounds/<language>/<name>.webp` and records the Dutch
 * description the (i) button shows in `src/backgrounds/descriptions.json`. Needs `cwebp` on the path
 * (https://developers.google.com/speed/webp/docs/cwebp).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';

const LANGUAGES = ['fr', 'en', 'la', 'es', 'it', 'de'];
const [picture, language, name, description] = process.argv.slice(2);

function stop(message) {
  console.error(message);
  process.exit(1);
}

if (!picture || !language || !name || !description) {
  stop('Usage: npm run background -w verbodrome -- <picture> <language> <name> "<Dutch description>"');
}
if (!existsSync(picture)) stop(`No such file: ${picture}`);
if (!LANGUAGES.includes(language)) stop(`Language must be one of: ${LANGUAGES.join(', ')}.`);
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) stop('Name the picture after what it shows, in lower case with dashes: seville-plaza-de-espana.');

const folder = new URL(`../src/backgrounds/${language}/`, import.meta.url);
const target = new URL(`${name}.webp`, folder);
const list = new URL('../src/backgrounds/descriptions.json', import.meta.url);
const descriptions = JSON.parse(readFileSync(list, 'utf8'));
const id = `${language}/${name}`;
if (existsSync(target) || descriptions[id]) stop(`${id} exists already.`);

mkdirSync(folder, { recursive: true });
try {
  execFileSync('cwebp', ['-quiet', '-q', '78', '-resize', '1680', '0', picture, '-o', target.pathname]);
} catch (error) {
  stop(`cwebp could not convert the picture: ${error.message}`);
}
descriptions[id] = description;
writeFileSync(list, `${JSON.stringify(descriptions, null, 2)}\n`);
console.log(`Added ${id} (${Math.round(statSync(target).size / 1000)} kB).`);
