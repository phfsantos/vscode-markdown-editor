#!/usr/bin/env node
// Inventory of the Vditor surface packages/media depends on, checked against
// two Vditor package trees (unpacked npm tarballs):
//   node scripts/vditor-inventory.mjs <old-package-dir> <new-package-dir> [--json out.json]
// Collects, from the TypeScript AST (not grep):
//   - member chains through a Vditor instance's internals: `<x>.vditor.<a>.<b>`
//     (ir, wysiwyg, sv, currentMode, options, lute, toolbar, hint, ...);
//   - Lute method calls: `<x>.lute.<Method>(`;
//   - `vditor-*` CSS class names in string/template literals;
// and from packages/media/src/**/*.css, every `.vditor-*` class in a selector.
// Each hit is looked up in both trees' src/ and dist/ and gets a presence verdict.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ts = createRequire(path.join(repo, "package.json"))("typescript");
const [oldDir, newDir] = process.argv.slice(2);
if (!oldDir || !newDir) {
  console.error("usage: node scripts/vditor-inventory.mjs <old-package-dir> <new-package-dir> [--json out.json]");
  process.exit(2);
}
const jsonOut = process.argv.includes("--json") ? process.argv[process.argv.indexOf("--json") + 1] : null;
const mediaSrc = path.join(repo, "packages/media/src");
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const full = path.join(dir, entry.name);
  return entry.isDirectory() ? walk(full) : [full];
});
const files = walk(mediaSrc);
const rel = (file) => path.relative(repo, file);

/** key -> { kind, key, sites: Set<"file:line"> } */
const hits = new Map();
const add = (kind, key, file, line) => {
  const id = `${kind}:${key}`;
  if (!hits.has(id)) hits.set(id, { kind, key, sites: new Set() });
  hits.get(id).sites.add(`${rel(file)}:${line}`);
};
const CLASS = /\bvditor-[a-z0-9][a-z0-9_-]*/g;

// Type-aware pass: members read off anything typed IVditor (Vditor's internal
// state) or Lute. A name-based pass covers the `any`-typed window.vditor paths.
const configPath = path.join(repo, "packages/media/tsconfig.json");
const parsed = ts.parseJsonConfigFileContent(ts.readConfigFile(configPath, ts.sys.readFile).config, ts.sys, path.dirname(configPath));
const program = ts.createProgram(parsed.fileNames, { ...parsed.options, allowJs: true });
const checker = program.getTypeChecker();
// Member names of Vditor's internal IVditor interface, read from its declarations.
const ivditorMembers = new Set();
for (const sf of program.getSourceFiles().filter((f) => f.fileName.includes("/vditor/dist/types/"))) {
  ts.forEachChild(sf, (node) => {
    if (ts.isInterfaceDeclaration(node) && node.name.text === "IVditor") {
      for (const m of node.members) if (m.name && ts.isIdentifier(m.name)) ivditorMembers.add(m.name.text);
    }
  });
}
if (!ivditorMembers.size) throw new Error("IVditor declaration not found in vditor/dist/types");
const PUBLIC_API = new Set(["getValue", "setValue", "getHTML", "destroy", "focus", "blur", "insertValue", "getCurrentMode", "disabled", "enable", "setTheme", "getSelection", "updateValue", "deleteValue", "tip", "clearCache", "version", "vditor"]);

for (const file of files.filter((f) => /\.(ts|js)$/.test(f))) {
  const source = program.getSourceFile(file) ?? ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  const lineOf = (node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
  const typeName = (node) => {
    try { return checker.getTypeAtLocation(node)?.getSymbol()?.getName(); } catch { return undefined; }
  };
  const chain = (node) => {
    const names = [];
    while (ts.isPropertyAccessExpression(node)) { names.unshift(node.name.text); node = node.expression; }
    while (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node)) node = node.expression;
    if (ts.isIdentifier(node)) names.unshift(node.text);
    while (ts.isPropertyAccessExpression(node)) { names.unshift(node.name.text); node = node.expression; }
    return names;
  };
  const visit = (node) => {
    if (ts.isPropertyAccessExpression(node)) {
      const owner = typeName(node.expression);
      const member = node.name.text;
      const next = ts.isPropertyAccessExpression(node.parent) && node.parent.expression === node ? node.parent.name.text : null;
      const receiverIsAny = (() => { try { return (checker.getTypeAtLocation(node.expression).flags & ts.TypeFlags.Any) !== 0; } catch { return false; } })();
      if (owner === "IVditor" || (receiverIsAny && next && ivditorMembers.has(member) && member !== "element")) {
        add("internal", next ? `${member}.${next}` : member, file, lineOf(node));
      }
      if (owner === "Lute" && ts.isCallExpression(node.parent)) add("lute", member, file, lineOf(node));
      if (!ts.isPropertyAccessExpression(node.parent)) {
        // Name-based: `<anything>.vditor.<member>` where the Vditor instance is untyped.
        const names = chain(node);
        for (let i = 1; i < names.length - 1; i += 1) {
          if (names[i] === "vditor" && names[i - 1] === "vditor" && !PUBLIC_API.has(names[i + 1])) {
            add("internal", names.slice(i + 1, i + 3).join("."), file, lineOf(node));
          }
        }
        const luteAt = names.lastIndexOf("lute");
        if (luteAt >= 0 && luteAt === names.length - 2 && ts.isCallExpression(node.parent)) add("lute", names[luteAt + 1], file, lineOf(node));
      }
    }
    const isModuleSpecifier = ts.isStringLiteral(node) && (ts.isImportDeclaration(node.parent) || ts.isExportDeclaration(node.parent) || (ts.isCallExpression(node.parent) && node.parent.expression.kind === ts.SyntaxKind.ImportKeyword));
    if (!isModuleSpecifier && (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node))) {
      for (const match of node.text.matchAll(CLASS)) add("class", match[0], file, lineOf(node));
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}

for (const file of files.filter((f) => f.endsWith(".css"))) {
  const text = fs.readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
  text.split("\n").forEach((line, index) => {
    // Selector text only: strip declaration blocks on the same line.
    const selector = line.replace(/\{[^}]*\}?/g, "").replace(/[^{]*:[^;{]*;/g, "");
    for (const match of selector.matchAll(/\.(vditor-[a-z0-9][a-z0-9_-]*)/g)) add("class", match[1], file, index + 1);
  });
}

function corpus(dir) {
  const roots = ["src", "dist"].map((sub) => path.join(dir, sub)).filter((d) => fs.existsSync(d));
  // dist/js holds third-party renderers; Lute (which emits IR/WYSIWYG markup classes) is the one we need.
  return roots.flatMap(walk).filter((f) => /\.(ts|js|css|less)$/.test(f) && (!f.includes("/dist/js/") || f.includes("/dist/js/lute/")))
    .map((f) => fs.readFileSync(f, "utf8")).join("\n");
}
const oldText = corpus(oldDir);
const newText = corpus(newDir);
const present = (text, hit) => {
  if (hit.kind === "class") return new RegExp(`(^|[^a-z0-9_-])${hit.key}(?![a-z0-9_-])`).test(text);
  const last = hit.key.split(".").pop();
  return new RegExp(`\\b${last}\\b`).test(text);
};
// Declared type of an internal member in a Vditor tree: `a` from IVditor in
// dist/types/index.d.ts, `a.b` from dist/ts/<a>/index.d.ts (class) or the
// IVditor block. Returns the declaration text, or null when undeclared.
function declaration(dir, key) {
  const [head, member] = key.split(".");
  const read = (file) => (fs.existsSync(path.join(dir, file)) ? fs.readFileSync(path.join(dir, file), "utf8") : "");
  const types = read("dist/types/index.d.ts");
  const ivditor = /interface IVditor \{([\s\S]*?)\n\}/.exec(types)?.[1] ?? "";
  const find = (text, name) => new RegExp(`\\n\\s*(?:public\\s+|readonly\\s+)?${name}\\??\\s*[:(][^\\n]*`).exec(text)?.[0].trim() ?? null;
  if (!member) return find(ivditor, head);
  const block = new RegExp(`\\n\\s*${head}\\??:\\s*\\{([\\s\\S]*?)\\n\\s{4}\\};?`).exec(ivditor)?.[1] ?? "";
  return find(read(`dist/ts/${head}/index.d.ts`), member) ?? find(block, member) ?? (head === "options" ? find(types, member) : null);
}

const version = (dir) => JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")).version;
const rows = [...hits.values()]
  .map((hit) => {
    const inOld = present(oldText, hit);
    const inNew = present(newText, hit);
    let verdict = inOld && inNew ? "present in both" : !inOld && !inNew ? "absent in both (ours)" : inOld ? "REMOVED in new" : "added in new";
    const declared = hit.kind === "internal" ? { old: declaration(oldDir, hit.key), new: declaration(newDir, hit.key) } : undefined;
    if (declared && declared.old !== declared.new) verdict = declared.new === null ? "DECLARATION REMOVED in new" : "TYPE CHANGED";
    return { kind: hit.kind, key: hit.key, verdict, ...(declared ? { declared } : {}), sites: [...hit.sites].sort() };
  })
  .sort((a, b) => a.kind.localeCompare(b.kind) || a.key.localeCompare(b.key));

const summary = { old: version(oldDir), new: version(newDir), total: rows.length, byVerdict: {} };
for (const row of rows) summary.byVerdict[row.verdict] = (summary.byVerdict[row.verdict] ?? 0) + 1;
if (jsonOut) fs.writeFileSync(jsonOut, `${JSON.stringify({ summary, rows }, null, 2)}\n`);
console.log(JSON.stringify(summary));
for (const row of rows.filter((r) => /REMOVED|CHANGED/.test(r.verdict))) {
  console.log(`${row.kind}\t${row.key}\t${row.sites.slice(0, 4).join(", ")}${row.sites.length > 4 ? ` (+${row.sites.length - 4})` : ""}`);
}
