/* Test runner: node tests/run.js [engine|audio|app|storage] */
"use strict";
var H = require("./harness");

var only = process.argv[2];
var suites = ["levels", "engine", "combat", "audio", "app", "saves", "soak"];

suites.filter(function (s) { return !only || s === only; })
      .forEach(function (s) { require("./" + s + ".test.js"); });

process.exit(H.summary() ? 0 : 1);
