#!/usr/bin/env node
/* Collect the files that actually ship into dist/.
   The game has no build step — this is just a copy that leaves tests, the
   Tauri crate and other repo furniture out of the bundle. */
"use strict";

var fs = require("fs");
var path = require("path");

var ROOT = path.join(__dirname, "..");
var OUT = path.join(ROOT, "dist");

// `web` also gets the service worker; the desktop bundle does not need it.
var SHARED = ["index.html", "manifest.json", "css", "js", "icons"];
var WEB_ONLY = ["sw.js"];

var target = process.argv[2] === "web" ? "web" : "app";
var items = SHARED.concat(target === "web" ? WEB_ONLY : []);

function rm(p) { fs.rmSync(p, { recursive: true, force: true }); }
function copy(src, dst) {
  var st = fs.statSync(src);
  if (st.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    fs.readdirSync(src).forEach(function (f) { copy(path.join(src, f), path.join(dst, f)); });
  } else {
    fs.copyFileSync(src, dst);
  }
}

rm(OUT);
fs.mkdirSync(OUT, { recursive: true });

var missing = items.filter(function (f) { return !fs.existsSync(path.join(ROOT, f)); });
if (missing.length) {
  console.error("missing: " + missing.join(", "));
  process.exit(1);
}
items.forEach(function (f) { copy(path.join(ROOT, f), path.join(OUT, f)); });

function size(p) {
  var st = fs.statSync(p);
  if (!st.isDirectory()) return st.size;
  return fs.readdirSync(p).reduce(function (n, f) { return n + size(path.join(p, f)); }, 0);
}
console.log("dist/ built for " + target + " — " + items.length + " entries, " + Math.round(size(OUT) / 1024) + " KB");
