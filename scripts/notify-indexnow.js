/**
 * GENERATED FILE -- do not edit.
 *
 * Copied from scrappers. Edit the source in ../scrappers/src/shared and run
 * `node scripts/sync-static-sites.mjs` there.
 */
// Tells IndexNow (Bing, Yandex, Seznam, Naver) which URLs a site publishes.
//
// Shared by the GeekNite web repos, which each commit a generated copy: the only
// source is scrappers/src/shared/. Everything site-specific lives next to the
// copy, in scripts/indexnow.config.js:
//
//   host         the host the URLs belong to
//   key          the IndexNow key. It is *meant* to be public, which is why it is
//                committed and served by the site itself
//   keyPath      optional folder the key file is served from (default: the root)
//   sitemap      where the URL list comes from:
//                  "dist-index"  dist/sitemap-index.xml and its children, as
//                                written by @astrojs/sitemap (needs a build)
//                  "flat"        dist/sitemap.xml, else public/sitemap.xml
//                  "root"        sitemap.xml at the repo root (static sites)
//   checkKeyFile optional: check <key>.txt at the repo root before submitting
//
// The URL list is read from the same files the crawlers read, because a list
// built from anything else can disagree with what is published.
//
// Usage:
//   node scripts/notify-indexnow.js --dry-run   # parse and report, submit nothing
//   node scripts/notify-indexnow.js             # submit
import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, basename } from "node:path";

import config from "./indexnow.config.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

export const HOST = config.host;
export const KEY = config.key;
export const KEY_LOCATION = `https://${HOST}${config.keyPath ?? ""}/${KEY}.txt`;

const ENDPOINT = "https://api.indexnow.org/indexnow";
const BATCH_SIZE = 100;
const DELAY_MS = 3000;

const XML_ENTITIES = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
};

export function decodeXmlEntities(text) {
  return text.replace(/&(amp|lt|gt|quot|apos);/g, (entity) => XML_ENTITIES[entity]);
}

export function isSitemapIndex(xml) {
  return /<sitemapindex[\s>]/.test(xml);
}

export function extractLocs(xml) {
  const locs = [];
  const pattern = /<loc>\s*([^<]+?)\s*<\/loc>/g;
  let match;
  while ((match = pattern.exec(xml)) !== null) {
    locs.push(decodeXmlEntities(match[1]));
  }
  return locs;
}

// IndexNow answers 422 for a list that mixes hosts, and it rejects the whole
// batch rather than the stray URL, so the filter is not cosmetic. Duplicates
// go for the same reason a batch is capped: the quota is counted per URL.
export function selectOwnUrls(locs, host) {
  const seen = new Set();
  const urls = [];
  for (const loc of locs) {
    let parsed;
    try {
      parsed = new URL(loc);
    } catch {
      continue;
    }
    if (parsed.host !== host) continue;
    if (seen.has(parsed.href)) continue;
    seen.add(parsed.href);
    urls.push(parsed.href);
  }
  return urls;
}

// `@astrojs/sitemap` always writes an index (`sitemap-index.xml`) plus one
// child per 45k URLs, so the entry point never holds a URL itself and the list
// is one hop away. The children are read from disk by file name rather than
// fetched over the network: the run that builds them is the run that submits
// them, and Cloudflare's Bot Fight Mode refuses a fetch from a datacentre IP
// anyway, so fetching would make this red on a runner for a reason that has
// nothing to do with the sitemap. A flat sitemap is still accepted in case the
// integration is ever swapped for a hand-written one.
export function collectUrls(distDir) {
  const entry = join(distDir, "sitemap-index.xml");
  const xml = readFileSync(entry, "utf-8");
  if (!isSitemapIndex(xml)) return selectOwnUrls(extractLocs(xml), HOST);

  const locs = [];
  for (const child of extractLocs(xml)) {
    let name;
    try {
      name = basename(new URL(child).pathname);
    } catch {
      throw new Error(`${entry} lists a child sitemap that is not a URL: ${child}`);
    }
    locs.push(...extractLocs(readFileSync(join(distDir, name), "utf-8")));
  }
  return selectOwnUrls(locs, HOST);
}

function loadDistIndex() {
  const distDir = join(ROOT, "dist");
  try {
    return { from: distDir, urls: collectUrls(distDir) };
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error(`No sitemap in ${distDir}. Run \`pnpm run build\` first.`);
    }
    throw error;
  }
}

function readFirstAvailable(paths) {
  for (const path of paths) {
    try {
      return { path, xml: readFileSync(path, "utf-8") };
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  throw new Error(`No sitemap found. Looked in:\n  ${paths.join("\n  ")}`);
}

// `dist/` first so a local run after a build submits what was just built, and
// the committed `public/` copy as the fallback that always exists in a fresh
// checkout.
function loadFlat() {
  const { path, xml } = readFirstAvailable([
    join(ROOT, "dist", "sitemap.xml"),
    join(ROOT, "public", "sitemap.xml"),
  ]);
  if (isSitemapIndex(xml)) {
    throw new Error(`${path} is a sitemap index; this site is expected to publish a flat sitemap.`);
  }
  return { from: path, urls: selectOwnUrls(extractLocs(xml), HOST) };
}

// A repo with no build step serves its committed sitemap verbatim.
function loadRoot() {
  const path = join(ROOT, "sitemap.xml");
  let xml;
  try {
    xml = readFileSync(path, "utf-8");
  } catch (error) {
    if (error.code === "ENOENT") throw new Error(`No sitemap at ${path}.`);
    throw error;
  }
  return { from: path, urls: selectOwnUrls(extractLocs(xml), HOST) };
}

const LOADERS = { "dist-index": loadDistIndex, flat: loadFlat, root: loadRoot };

export function loadUrls() {
  const load = LOADERS[config.sitemap];
  if (!load) throw new Error(`Unknown sitemap mode in indexnow.config.js: ${config.sitemap}`);
  return load();
}

// For the repos with no test runner: a renamed or deleted key file turns every
// submission into a 403 and changes nothing else visible, and this message names
// the file, which a 403 does not.
export function checkKeyFile() {
  const keyFile = join(ROOT, `${KEY}.txt`);
  let contents;
  try {
    contents = readFileSync(keyFile, "utf-8");
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error(
        `${keyFile} is missing. IndexNow fetches it from ${KEY_LOCATION} to authenticate, so without it every submission answers 403.`,
      );
    }
    throw error;
  }
  if (contents.trim() !== KEY) {
    throw new Error(`${keyFile} does not hold the key this script submits (${KEY}).`);
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The status codes are the API's own and each one means something different
// about what to fix; collapsing them into "failed" is how a broken key survives
// for weeks. 403 in particular is not about the URLs: it means the endpoint
// could not read the key at KEY_LOCATION, which on a Cloudflare-proxied host
// can also be the edge challenging that fetch rather than a missing file.
function describeStatus(status) {
  switch (status) {
    case 400:
      return "bad request -- the JSON body or the key format is wrong";
    case 403:
      return `key not valid -- ${KEY_LOCATION} did not answer with the key`;
    case 422:
      return "unprocessable -- a URL does not belong to the host, or the key does not match";
    case 429:
      return "too many requests -- submitting less often is the fix";
    default:
      return "unexpected status";
  }
}

async function submit(urls) {
  let submitted = 0;
  for (let i = 0; i < urls.length; i += BATCH_SIZE) {
    const batch = urls.slice(i, i + BATCH_SIZE);
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host: HOST,
        key: KEY,
        keyLocation: KEY_LOCATION,
        urlList: batch,
      }),
    });

    if (!response.ok && response.status !== 202) {
      const body = await response.text().catch(() => "");
      throw new Error(
        `IndexNow refused ${batch.length} URLs with ${response.status}: ${describeStatus(response.status)}` +
          (body ? `\n${body}` : ""),
      );
    }

    submitted += batch.length;
    console.log(`Batch ${Math.floor(i / BATCH_SIZE) + 1}: ${batch.length} URLs accepted (${response.status}).`);
    if (i + BATCH_SIZE < urls.length) await sleep(DELAY_MS);
  }
  return submitted;
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  if (config.checkKeyFile) checkKeyFile();
  const { from, urls } = loadUrls();
  console.log(`${urls.length} URLs for ${HOST} from ${from}`);
  if (urls.length === 0) {
    throw new Error("The sitemap yielded no URL for this host. Nothing would be submitted.");
  }

  if (dryRun) {
    for (const url of urls.slice(0, 5)) console.log(`  ${url}`);
    if (urls.length > 5) console.log(`  ... and ${urls.length - 5} more`);
    console.log(`Dry run: nothing submitted. Key would be read from ${KEY_LOCATION}`);
    return;
  }

  const submitted = await submit(urls);
  console.log(`Done. ${submitted}/${urls.length} URLs submitted to IndexNow.`);
}

// Only when run directly, so the tests can import the parsing without posting.
// Both sides go through realpath because `E:\Repository\geeknite` is a junction
// to `F:\dev\geeknite`: reached through it, the two spellings of the same file
// compare unequal and the script would exit silently having done nothing, which
// is indistinguishable from a successful run.
function isDirectRun() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    return false;
  }
}

if (isDirectRun()) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
