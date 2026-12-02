// main.ts — entrypoint for boost-x-daily-20261202-0600.
//
// Reads POSTS.json from $MAKEFUN_BOT_DIR (default "."), validates it
// strictly, and copies it byte-for-byte to $MAKEFUN_OUTPUT_DIR/POSTS.json
// (default "./out/POSTS.json"). Node 22, standard library only, no network.
// Prints nothing on success and exits 0; on any validation failure it
// prints a clear error to stderr and exits non-zero.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const botDir = process.env.MAKEFUN_BOT_DIR ?? ".";
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "./out";
const inputPath = join(botDir, "POSTS.json");
const outputPath = join(outDir, "POSTS.json");

function fail(message: string): never {
  process.stderr.write(`error: ${message}\n`);
  process.exit(1);
}

let raw: Buffer;
try {
  raw = readFileSync(inputPath);
} catch {
  fail(`cannot read ${inputPath}`);
}

let data: unknown;
try {
  data = JSON.parse(raw.toString("utf8"));
} catch {
  fail("POSTS.json is not valid JSON");
}

if (typeof data !== "object" || data === null || Array.isArray(data)) {
  fail('POSTS.json must be a JSON object of the form {"posts": [...]}');
}

const posts = (data as Record<string, unknown>).posts;
if (!Array.isArray(posts)) {
  fail('POSTS.json must be a JSON object of the form {"posts": [...]}');
}
if (posts.length > 4) {
  fail(`POSTS.json lists ${posts.length} posts; at most 4 are allowed`);
}

const urlPattern =
  /^https:\/\/(?:www\.|mobile\.)?(x\.com|twitter\.com)\/([A-Za-z0-9_]{1,15})\/status\/(\d+)$/;

let handle: string | null = null;
const seenIds = new Set<string>();

for (const entry of posts) {
  if (typeof entry !== "string") {
    fail("every entry in posts must be a URL string");
  }
  let url: URL;
  try {
    url = new URL(entry);
  } catch {
    fail(`malformed post URL: ${entry}`);
  }
  // Read past any query string or fragment, as the house does.
  const bare = `${url.protocol}//${url.host}${url.pathname}`;
  const match = urlPattern.exec(bare);
  if (match === null) {
    fail(
      `post URL must look like https://x.com/<handle>/status/<digits>: ${entry}`,
    );
  }
  const entryHandle = match[2].toLowerCase();
  // Normalise the id so "0123" and "123" count as the same post.
  const entryId = match[3].replace(/^0+(?=\d)/, "");
  if (entryHandle === "makefunai") {
    fail(`post must not be from @makefunai: ${entry}`);
  }
  if (handle === null) {
    handle = entryHandle;
  } else if (entryHandle !== handle) {
    fail(
      `all posts must come from the same X account (@${handle}); found @${match[2]}: ${entry}`,
    );
  }
  if (seenIds.has(entryId)) {
    fail(`duplicate post id in POSTS.json: ${entry}`);
  }
  seenIds.add(entryId);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(outputPath, raw);
