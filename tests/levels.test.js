/* Level tests — every stage must be winnable, hand-made or generated. */
"use strict";
var H = require("./harness");
var group = H.group, test = H.test, ok = H.ok, eq = H.eq;

var SPAWNS = [[0, 0], [0, 6], [0, 12]];
var BASE = [12, 6];
var PLAYERS = [[12, 4], [12, 8]];

function grid(rows) { return rows.map(function (r) { return r.split(""); }); }

// Tanks are 16px and align to 16px lanes, so reachability lives on the 13x13
// tile lattice. Brick counts as passable — it can be shot away.
function reachable(g, from) {
  var seen = {}, q = [from];
  seen[from[0] + "," + from[1]] = true;
  var DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (q.length) {
    var cur = q.shift();
    for (var k = 0; k < 4; k++) {
      var r = cur[0] + DIRS[k][0], c = cur[1] + DIRS[k][1];
      if (r < 0 || c < 0 || r > 12 || c > 12) continue;
      var key = r + "," + c;
      if (seen[key]) continue;
      var ch = g[r][c];
      if (ch === "S" || ch === "W") continue;
      seen[key] = true;
      q.push([r, c]);
    }
  }
  return seen;
}

function checkStage(sb, stage) {
  var g = grid(sb.Levels.getMap(stage));
  var problems = [];
  SPAWNS.forEach(function (s, i) {
    if (g[s[0]][s[1]] === "S" || g[s[0]][s[1]] === "W") { problems.push("spawn " + i + " is buried"); return; }
    if (!reachable(g, s)[BASE[0] + "," + BASE[1]]) problems.push("spawn " + i + " cannot reach the base");
  });
  PLAYERS.forEach(function (p, i) {
    if (!reachable(g, p)[SPAWNS[1][0] + "," + SPAWNS[1][1]]) problems.push("player " + i + " is boxed in");
  });
  return problems;
}

var HAND_MADE = 20;

group("Levels · every hand-made stage is winnable");

for (var s = 1; s <= HAND_MADE; s++) {
  (function (stage) {
    test("stage " + stage, function () {
      var sb = H.loadEngine();
      var problems = checkStage(sb, stage);
      eq(problems.join("; "), "", "stage " + stage);
    });
  })(s);
}

group("Levels · generated stages");

test("stages 21-70 are all winnable", function () {
  var sb = H.loadEngine();
  var broken = [];
  for (var stage = 21; stage <= 70; stage++) {
    var p = checkStage(sb, stage);
    if (p.length) broken.push(stage + ": " + p.join("; "));
  }
  eq(broken.length, 0, broken.slice(0, 5).join(" | "));
});

test("generated stages are deterministic for a given stage number", function () {
  var sb = H.loadEngine();
  eq(sb.Levels.getMap(37).join("|"), sb.Levels.getMap(37).join("|"));
});

test("generated stages actually contain terrain", function () {
  var sb = H.loadEngine();
  for (var stage = 21; stage <= 40; stage++) {
    var solid = sb.Levels.getMap(stage).join("").replace(/\./g, "").length;
    ok(solid > 12, "stage " + stage + " only has " + solid + " terrain tiles");
  }
});

group("Levels · the connectivity guarantee itself");

test("a deliberately sealed map gets carved open", function () {
  var sb = H.loadEngine();
  var sealed = [];
  for (var r = 0; r < 13; r++) sealed.push(r === 3 ? "SSSSSSSSSSSSS" : ".............");
  var out = grid(sb.Levels.normalizeRows(sealed));
  SPAWNS.forEach(function (s, i) {
    ok(reachable(out, s)[BASE[0] + "," + BASE[1]], "spawn " + i + " reaches the base after carving");
  });
});

test("a fully solid map is still made playable", function () {
  var sb = H.loadEngine();
  var solid = [];
  for (var r = 0; r < 13; r++) solid.push("SSSSSSSSSSSSS");
  var out = grid(sb.Levels.normalizeRows(solid));
  SPAWNS.forEach(function (s, i) {
    ok(reachable(out, s)[BASE[0] + "," + BASE[1]], "spawn " + i + " reaches the base");
  });
});

test("carving leaves an already-connected map untouched", function () {
  var sb = H.loadEngine();
  var open = [];
  for (var r = 0; r < 13; r++) open.push(".............");
  eq(sb.Levels.ensureConnected(grid(open)), 0, "nothing carved");
});

test("editor maps get the same guarantee", function () {
  var sb = H.loadEngine();
  var rows = [];
  for (var r = 0; r < 13; r++) rows.push(r === 6 ? "WWWWWWWWWWWWW" : ".............");
  sb.Levels.setOverride(rows);
  var out = grid(sb.Levels.getMap(1));
  SPAWNS.forEach(function (s, i) {
    ok(reachable(out, s)[BASE[0] + "," + BASE[1]], "spawn " + i + " reaches the base");
  });
  sb.Levels.setOverride(null);
});

test("unknown characters in a custom map degrade to empty ground", function () {
  var sb = H.loadEngine();
  var out = sb.Levels.normalizeRows(["XYZ<script>!!", "", "", "", "", "", "", "", "", "", "", "", ""]);
  eq(out.length, 13);
  ok(/^[.BSWTI]{13}$/.test(out[0]), "row 0 sanitised: " + out[0]);
});

module.exports = true;
