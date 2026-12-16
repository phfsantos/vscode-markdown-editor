#!/usr/bin/env node
// Opens a jquery-confirm dialog in jsdom under every jQuery copy given and
// reports whether it renders. Evidence for the jQuery 4 hold in
// docs/dependency-upgrades.md (jquery-confirm 3.3.4 calls $.trim, removed in jQuery 4).
//   node scripts/check-jquery-confirm-compat.cjs [<repo>] [<jquery-dir>...]
const path = require("path");
const fs = require("fs");
const repo = path.resolve(process.argv[2] || path.join(__dirname, ".."));
const requested = process.argv.slice(3).map((dir) => path.resolve(dir));
const { JSDOM, VirtualConsole } = require(require.resolve("jsdom", { paths: [path.join(repo, "packages/widgets")] }));
(async () => {
  const defaults = [path.join(repo, "node_modules/jquery"), path.join(repo, "node_modules/jquery-confirm/node_modules/jquery")].filter((dir) => fs.existsSync(dir));
  let failures = 0;
  for (const jq of requested.length ? requested : defaults) {
    const errors = [];
    const vc = new VirtualConsole();
    vc.on("jsdomError", (e) => errors.push(e.message + (e.detail ? " :: " + (e.detail.message || e.detail) : "")));
    const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only", virtualConsole: vc, pretendToBeVisual: true });
    const w = dom.window;
    w.eval(fs.readFileSync(path.join(jq, "dist/jquery.js"), "utf8"));
    w.eval(fs.readFileSync(path.join(repo, "node_modules/jquery-confirm/js/jquery-confirm.js"), "utf8"));
    let sync = "ok";
    try { w.jQuery.confirm({ title: "t", content: "c", buttons: { ok: () => {} } }); } catch (e) { sync = "THROWS " + e.message; }
    await new Promise((r) => setTimeout(r, 1500));
    const opened = w.document.querySelectorAll(".jconfirm-box").length;
    if (sync !== "ok" || errors.length || opened !== 1) failures += 1;
    console.log(`jquery ${w.jQuery.fn.jquery}: sync=${sync}; async errors=${JSON.stringify(errors.slice(0, 2))}; dialogs rendered=${opened}; jQuery.trim=${typeof w.jQuery.trim}`);
    w.close();
  }
  process.exit(failures ? 1 : 0);
})();
