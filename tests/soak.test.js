/* Soak test — play the game for real and assert nothing drifts out of shape. */
"use strict";
var H = require("./harness");
var group = H.group, test = H.test, ok = H.ok, eq = H.eq;

var SOLID = { 1: 1, 2: 1, 3: 1 };   // brick, steel, water

function overlapsSolid(g, t) {
  var gx0 = Math.floor(t.x / 8), gy0 = Math.floor(t.y / 8);
  var gx1 = Math.ceil((t.x + 16) / 8) - 1, gy1 = Math.ceil((t.y + 16) / 8) - 1;
  for (var gy = gy0; gy <= gy1; gy++) {
    for (var gx = gx0; gx <= gx1; gx++) {
      if (gy < 0 || gx < 0 || gy >= 26 || gx >= 26) return true;
      if (SOLID[g.map[gy][gx]]) return true;
    }
  }
  return false;
}

function randomInput(inp, frame) {
  if (frame % 7 === 0) {
    var r = Math.random();
    inp.up = r < 0.25; inp.down = r >= 0.25 && r < 0.5;
    inp.left = r >= 0.5 && r < 0.75; inp.right = r >= 0.75;
  }
  if (frame % 5 === 0) inp.fire = Math.random() < 0.6;
}

function solidCount(g) {
  var n = 0;
  for (var y = 0; y < 26; y++) for (var x = 0; x < 26; x++) if (SOLID[g.map[y][x]]) n++;
  return n;
}

// Randomly-flailing players shoot their own eagle within seconds (which is
// authentic — you can destroy your own base in Battle City). Restart on game
// over so the run covers the full requested duration instead of two seconds.
function soak(stage, seconds, dt) {
  var sb = H.loadEngine();
  var g = new sb.Game();
  g.playersCount = 2;
  g.start({ mode: "classic", players: 2, stage: stage });
  var frames = Math.round(seconds / dt);
  var report = { stage: stage, frames: 0, embedded: 0, bad: 0, maxBullets: 0, kills: 0, broken: 0, restarts: 0 };
  var solidAtStart = solidCount(g);
  for (var f = 0; f < frames; f++) {
    randomInput(g.input.p1, f);
    randomInput(g.input.p2, f + 3);
    g.update(dt);
    report.frames++;
    var all = g.players.concat(g.enemies);
    for (var i = 0; i < all.length; i++) {
      var t = all[i];
      if (!t.alive || t.spawning) continue;
      if (!isFinite(t.x) || !isFinite(t.y)) { report.bad++; continue; }
      if (t.x < 0 || t.y < 0 || t.x > 192 || t.y > 192) { report.bad++; continue; }
      if (overlapsSolid(g, t)) report.embedded++;
    }
    for (var b = 0; b < g.bullets.length; b++) {
      if (!isFinite(g.bullets[b].x) || !isFinite(g.bullets[b].y)) report.bad++;
    }
    if (g.bullets.length > report.maxBullets) report.maxBullets = g.bullets.length;
    if (g.state !== "playing") {
      report.kills += g.destroyedCount;
      report.broken += Math.max(0, solidAtStart - solidCount(g));
      report.restarts++;
      g.start({ mode: "classic", players: 2, stage: stage });
      solidAtStart = solidCount(g);
    }
  }
  report.kills += g.destroyedCount;
  report.broken += Math.max(0, solidAtStart - solidCount(g));
  return report;
}

group("Soak · invariants under randomised play");

[1, 4, 5, 8, 11].forEach(function (stage) {
  test("stage " + stage + ": 40s at 60fps stays clean", function () {
    var r = soak(stage, 40, 1 / 60);
    eq(r.frames, 2400, "full duration simulated");
    eq(r.bad, 0, "non-finite or out-of-bounds entities");
    eq(r.embedded, 0, "tank-frames spent inside a wall");
    ok(r.maxBullets < 60, "bullet list stayed bounded (" + r.maxBullets + ")");
  });
});

test("stage 3: 40s at a punishing 20fps stays clean", function () {
  var r = soak(3, 40, 0.05);
  eq(r.bad, 0);
  eq(r.embedded, 0, "low frame rate must not push tanks through walls");
});

test("the simulation is actually doing work, not idling", function () {
  // Kill counts swing wildly with random input (the players regularly shoot
  // their own eagle), so assert on wall damage, which happens continuously.
  var r = soak(1, 40, 1 / 60);
  ok(r.broken > 20, "walls destroyed over 40s: " + r.broken);
  ok(r.restarts > 0, "games ran to a conclusion and restarted: " + r.restarts);
});

group("Soak · combat details");

test("armour tanks take four hits", function () {
  var g = H.blankGame({ noBase: true });
  var e = g.makeEnemy("armor", 80); e.spawning = false; e.y = 100;
  g.enemies = [e];
  for (var shot = 0; shot < 3; shot++) {
    g.bullets = [g.makeBullet(84, 40, 2, 280, "player", 0, 80)];
    for (var i = 0; i < 60 && g.bullets.length; i++) g.updateBullets(1 / 60);
    ok(e.alive, "still alive after " + (shot + 1) + " hit(s), hp=" + e.hp);
  }
  g.bullets = [g.makeBullet(84, 40, 2, 280, "player", 0, 80)];
  for (var j = 0; j < 60 && g.bullets.length; j++) g.updateBullets(1 / 60);
  eq(e.alive, false, "dead on the fourth");
});

test("a shielded player shrugs off a hit", function () {
  var g = H.blankGame({ noBase: true });
  var p = g.players[0];
  p.x = 80; p.y = 100; p.invincibleUntil = 0;
  g.applyPowerup(p, "shield");
  g.bullets = [g.makeBullet(84, 40, 2, 180, "enemy", 0, 80)];
  for (var i = 0; i < 60 && g.bullets.length; i++) g.updateBullets(1 / 60);
  eq(p.alive, true);
  eq(p.lives, 3);
});

test("a player bullet cannot hurt the other player", function () {
  var g = H.blankGame({ players: 2, noBase: true });
  var p2 = g.players[1];
  p2.x = 80; p2.y = 100;
  g.bullets = [g.makeBullet(84, 40, 2, 280, "player", 0, 80)];
  for (var i = 0; i < 60 && g.bullets.length; i++) g.updateBullets(1 / 60);
  eq(p2.alive, true);
});

test("the timer power-up actually stops enemies", function () {
  var g = H.blankGame({ noBase: true });
  var e = g.makeEnemy("basic", 80); e.spawning = false; e.y = 40;
  g.enemies = [e];
  g.applyPowerup(g.players[0], "timer");
  var x0 = e.x, y0 = e.y;
  for (var i = 0; i < 120; i++) g.updateEnemies(1 / 60);
  eq(e.x, x0); eq(e.y, y0);
});

module.exports = true;
