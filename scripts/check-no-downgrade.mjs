#!/usr/bin/env node
// Fails when a lockfile change resolves any dependency to a LOWER version than
// the base ref, or when @types/vscode is newer than engines.vscode allows.
// Usage: yarn deps:check [--base <git-ref>]   (default base: origin/master)

/** Parse a yarn v1 lockfile into Map<"name@range", resolvedVersion>. */
export function parseYarnLock(text) {
  const resolved = new Map();
  let selectors = null;
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    if (!line.startsWith(" ") && line.endsWith(":")) {
      selectors = line.slice(0, -1).split(/,\s*/).map((s) => s.trim().replace(/^"|"$/g, ""));
      continue;
    }
    const match = /^ {2}version "?([^"\s]+)"?$/.exec(line);
    if (match && selectors) {
      for (const selector of selectors) resolved.set(selector, match[1]);
      selectors = null;
    }
  }
  return resolved;
}

/**
 * Who requests each selector: Map<"name@range", requester entries>, where a
 * requester entry is the selector list of a lockfile entry whose
 * dependencies/optionalDependencies name that range. Selectors no entry
 * requests are direct (manifest) dependencies.
 */
export function parseYarnLockRequesters(text) {
  const requesters = new Map();
  let selectors = null;
  let inDeps = false;
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    if (!line.startsWith(" ") && line.endsWith(":")) {
      selectors = line.slice(0, -1).split(/,\s*/).map((s) => s.trim().replace(/^"|"$/g, ""));
      inDeps = false;
      continue;
    }
    if (/^ {2}\S/.test(line)) {
      inDeps = /^ {2}(dependencies|optionalDependencies):$/.test(line);
      continue;
    }
    const dep = inDeps && selectors ? /^ {4}"?([^"\s]+)"? "?([^"]*)"?$/.exec(line) : null;
    if (dep) {
      const requested = `${dep[1]}@${dep[2]}`;
      if (!requesters.has(requested)) requesters.set(requested, []);
      requesters.get(requested).push(selectors);
    }
  }
  return requesters;
}

function splitVersion(version) {
  const [core, pre] = version.split("+")[0].split(/-(.*)/s);
  return { core: core.split(".").map(Number), pre: pre ? pre.split(".") : [] };
}

/** Semver precedence: negative when a < b, positive when a > b, 0 when equal. */
export function compareVersions(a, b) {
  const left = splitVersion(a);
  const right = splitVersion(b);
  for (let i = 0; i < 3; i += 1) {
    const diff = (left.core[i] ?? 0) - (right.core[i] ?? 0);
    if (diff !== 0) return diff;
  }
  if (!left.pre.length || !right.pre.length) return right.pre.length - left.pre.length;
  for (let i = 0; i < Math.max(left.pre.length, right.pre.length); i += 1) {
    const x = left.pre[i];
    const y = right.pre[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const xNum = /^\d+$/.test(x);
    const yNum = /^\d+$/.test(y);
    if (xNum && yNum && Number(x) !== Number(y)) return Number(x) - Number(y);
    if (xNum !== yNum) return xNum ? -1 : 1;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

/** "@scope/name@^1" -> "@scope/name"; "alias@npm:real@^1" -> "alias". */
export function packageName(selector) {
  return selector.slice(0, selector.indexOf("@", 1));
}

function highestByPackage(lock) {
  const highest = new Map();
  for (const [selector, version] of lock) {
    const name = packageName(selector);
    const current = highest.get(name);
    if (current === undefined || compareVersions(version, current) > 0) highest.set(name, version);
  }
  return highest;
}

/**
 * Downgrades between two parsed lockfiles:
 * - kind "range": a selector in both whose resolved version went down;
 * - kind "package": an edited range — a package that lost selectors and gained
 *   new ones, where the highest new selector resolves lower than the highest
 *   removed one (a pin moved to an older release). Dropping a copy without a
 *   replacement, or a new consumer of an older major, is not a downgrade.
 *   With `baseRequesters` (parseYarnLockRequesters of the base lockfile), a
 *   removed selector left behind by a package that left the tree (an orphaned
 *   transitive chain) is left out of that comparison.
 */
export function findDowngrades(base, head, baseRequesters = new Map()) {
  const downgrades = [];
  const reported = new Set();
  for (const [selector, from] of base) {
    const to = head.get(selector);
    if (to !== undefined && compareVersions(to, from) < 0) {
      downgrades.push({ selector, from, to, kind: "range" });
      reported.add(packageName(selector));
    }
  }
  // A removed selector is orphaned when every entry that requested it is gone
  // and either its package left the tree or that entry was itself orphaned.
  // A requester whose package is still present (e.g. a bumped direct range)
  // keeps its old transitive selector in the comparison.
  const headPackages = new Set([...head.keys()].map(packageName));
  const memo = new Map();
  const orphaned = (selector) => {
    if (memo.has(selector)) return memo.get(selector);
    memo.set(selector, false); // cycles count as not orphaned
    const requestedBy = baseRequesters.get(selector);
    const result = Boolean(requestedBy?.length) && requestedBy.every((entry) =>
      entry.every((s) => !head.has(s)) &&
      (!headPackages.has(packageName(entry[0])) || entry.every((s) => orphaned(s))));
    memo.set(selector, result);
    return result;
  };
  const removed = highestByPackage(new Map([...base].filter(([selector]) => !head.has(selector) && !orphaned(selector))));
  const added = highestByPackage(new Map([...head].filter(([selector]) => !base.has(selector))));
  for (const [name, from] of removed) {
    const to = added.get(name);
    if (to !== undefined && !reported.has(name) && compareVersions(to, from) < 0) {
      downgrades.push({ selector: name, from, to, kind: "package" });
    }
  }
  return downgrades;
}

/** Errors for every @types/vscode resolution newer (major.minor) than the engines.vscode floor. */
export function checkTypesVscode(engineRange, lock) {
  const floor = /(\d+\.\d+)\.\d+/.exec(engineRange)?.[1];
  const errors = [];
  for (const [selector, version] of lock) {
    if (packageName(selector) !== "@types/vscode" || !floor) continue;
    const [major, minor] = version.split(".");
    if (compareVersions(`${major}.${minor}.0`, `${floor}.0`) > 0) {
      errors.push(`${selector} resolves to ${version}, newer than engines.vscode ${engineRange}`);
    }
  }
  return errors;
}

async function main(argv) {
  const { execFileSync } = await import("node:child_process");
  const { readFileSync } = await import("node:fs");
  const baseIndex = argv.indexOf("--base");
  const baseRef = baseIndex >= 0 ? argv[baseIndex + 1] : "origin/master";
  if (!baseRef) throw new Error("--base needs a git ref");
  const baseText = execFileSync("git", ["show", `${baseRef}:yarn.lock`], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const head = parseYarnLock(readFileSync("yarn.lock", "utf8"));
  const downgrades = findDowngrades(parseYarnLock(baseText), head, parseYarnLockRequesters(baseText));
  const engine = JSON.parse(readFileSync("package.json", "utf8")).engines?.vscode ?? "";
  const typeErrors = checkTypesVscode(engine, head);
  for (const d of downgrades) console.error(`DOWNGRADE ${d.selector}: ${d.from} -> ${d.to} (${d.kind})`);
  for (const message of typeErrors) console.error(`TYPES ${message}`);
  if (downgrades.length || typeErrors.length) {
    console.error(`deps:check failed against ${baseRef}: ${downgrades.length} downgrade(s), ${typeErrors.length} @types/vscode error(s).`);
    return 1;
  }
  console.log(`deps:check passed against ${baseRef}: ${head.size} lockfile selectors, no downgrades, @types/vscode within engines.vscode ${engine}.`);
  return 0;
}

const { pathToFileURL } = await import("node:url");
const { realpathSync } = await import("node:fs");
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (error) => {
    console.error(`deps:check error: ${error.message}`);
    process.exitCode = 2;
  });
}
