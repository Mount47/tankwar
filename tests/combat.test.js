/* Combat tests — bullet duels, hit effects, enemy classes. */
"use strict";
var H = require("./harness");
var group = H.group, test = H.test, ok = H.ok, eq = H.eq;

var UP = 0, RIGHT = 1, DOWN = 2, LEFT = 3;
var BRICK = 1;

function run(g, frames, dt) {
  for (var i = 0; i < (frames || 60); i++) g.updateBullets(dt || 1 / 60);
}

group("Bullets · opposing shots cancel");

[[60, 1 / 60], [30, 1 / 30], [20, 0.05]].forEach(function (fps) {
  test("a head-on duel annihilates both rounds at " + fps[0] + "fps", function () {
    var g = H.blankGame({ noBase: true });
    g.bullets = [
      g.makeBullet(96, 40, DOWN, 280, "player", 0, 96),
      g.makeBullet(96, 160, UP, 180, "enemy", 0, 96)
    ];
    run(g, 200, fps[1]);
    eq(g.bullets.length, 0, "both gone");
  });
});

test("cancelling leaves a spark where they met", function () {
  var g = H.blankGame({ noBase: true });
  g.explosions = [];
  g.bullets = [
    g.makeBullet(96, 40, DOWN, 280, "player", 0, 96),
    g.makeBullet(96, 160, UP, 180, "enemy", 0, 96)
  ];
  run(g, 200);
  eq(g.explosions.length, 1);
  eq(g.explosions[0].kind, "spark");
  ok(g.explosions[0].cy > 44 && g.explosions[0].cy < 164, "spark between the two muzzles");
});

test("blocking a shot protects the wall behind you", function () {
  var g = H.blankGame({ noBase: true });
  for (var x = 0; x < 26; x++) g.map[24][x] = BRICK;   // wall low down
  g.bullets = [
    g.makeBullet(96, 40, DOWN, 280, "player", 0, 96),
    g.makeBullet(96, 160, UP, 180, "enemy", 0, 96)
  ];
  run(g, 200);
  eq(g.map[24][12], BRICK, "enemy round never reached it");
});

test("two player bullets pass through each other", function () {
  var g = H.blankGame({ noBase: true });
  g.bullets = [
    g.makeBullet(96, 40, DOWN, 280, "player", 0, 96),
    g.makeBullet(96, 160, UP, 280, "player", 0, 96)
  ];
  g.updateBullets(1 / 60);
  g.updateBullets(1 / 60);
  eq(g.bullets.length, 2, "friendly fire does not disarm your team-mate");
});

test("two enemy bullets pass through each other", function () {
  var g = H.blankGame({ noBase: true });
  g.bullets = [
    g.makeBullet(96, 40, DOWN, 180, "enemy", 0, 96),
    g.makeBullet(96, 160, UP, 180, "enemy", 0, 96)
  ];
  g.updateBullets(1 / 60);
  g.updateBullets(1 / 60);
  eq(g.bullets.length, 2);
});

test("bullets on different lanes do not cancel", function () {
  var g = H.blankGame({ noBase: true });
  g.bullets = [
    g.makeBullet(96, 40, DOWN, 280, "player", 0, 96),
    g.makeBullet(128, 160, UP, 180, "enemy", 0, 128)
  ];
  g.updateBullets(1 / 60);
  g.updateBullets(1 / 60);
  eq(g.bullets.length, 2, "they are 32px apart");
});

test("a cancelled round no longer kills the shooter behind it", function () {
  var g = H.blankGame({ noBase: true });
  var p = g.players[0];
  p.x = 96; p.y = 176; p.invincibleUntil = 0;
  g.bullets = [
    g.makeBullet(96, 100, UP, 280, "player", 0, 96),
    g.makeBullet(96, 60, DOWN, 180, "enemy", 0, 96)
  ];
  run(g, 200);
  eq(p.alive, true);
});

group("Hit effects");

test("a tank kill produces one compact blast, not a lingering blob", function () {
  var g = H.blankGame({ noBase: true });
  var e = g.makeEnemy("basic", 80); e.spawning = false; e.y = 120;
  g.enemies = [e];
  g.explosions = [];
  g.bullets = [g.makeBullet(84, 40, DOWN, 280, "player", 0, 80)];
  run(g, 120);
  eq(g.explosions.length, 1);
  eq(g.explosions[0].kind, "tank");
  eq(g.explosions[0].cx, 88, "centred on the tank");
  eq(g.explosions[0].cy, 128);
});

test("effects clear promptly", function () {
  var g = H.blankGame({ noBase: true });
  g.explode(50, 50, "tank");
  g.explode(70, 70, "spark");
  for (var i = 0; i < 6; i++) g.updateExplosions(1 / 60);
  eq(g.explosions.length, 2, "both still visible at 0.1s");
  for (var j = 0; j < 6; j++) g.updateExplosions(1 / 60);
  eq(g.explosions.length, 1, "the spark is done by 0.2s, the blast is not");
  for (var k = 0; k < 20; k++) g.updateExplosions(1 / 60);
  eq(g.explosions.length, 0, "all gone by 0.5s");
});

test("explosion and spark art is well-formed", function () {
  var S = H.loadSprites();
  ok(S.EXPLOSION.length >= 3, "several blast frames");
  ok(S.SPARK.length >= 3, "several spark frames");
  S.EXPLOSION.forEach(function (f, i) {
    eq(f.length, 16, "blast frame " + i + " height");
    f.forEach(function (row, r) { eq(row.length, 16, "blast frame " + i + " row " + r); });
  });
  S.SPARK.forEach(function (f, i) {
    eq(f.length, 8, "spark frame " + i + " height");
    f.forEach(function (row, r) { eq(row.length, 8, "spark frame " + i + " row " + r); });
  });
  var chars = {};
  S.EXPLOSION.concat(S.SPARK).forEach(function (f) {
    f.forEach(function (row) { row.split("").forEach(function (c) { chars[c] = true; }); });
  });
  Object.keys(chars).forEach(function (c) {
    if (c === ".") return;
    ok(S.EXPLOSION_PAL[c], "colour '" + c + "' is defined in the effect palette");
  });
});

test("the blast stays compact — under 16px across", function () {
  var S = H.loadSprites();
  var widest = 0;
  S.EXPLOSION.forEach(function (f) {
    f.forEach(function (row) {
      var first = row.search(/[^.]/);
      if (first < 0) return;
      var last = row.length - 1 - row.split("").reverse().join("").search(/[^.]/);
      widest = Math.max(widest, last - first + 1);
    });
  });
  ok(widest <= 16 && widest >= 8, "widest blast row is " + widest + "px");
});

group("Enemy classes");

test("the four classes are ordered by durability and reward", function () {
  var g = H.blankGame();
  var basic = g.makeEnemy("basic", 0), fast = g.makeEnemy("fast", 0);
  var power = g.makeEnemy("power", 0), armor = g.makeEnemy("armor", 0);
  eq(basic.hp, 1); eq(fast.hp, 1); eq(power.hp, 1); eq(armor.hp, 4);
  ok(fast.speed > basic.speed, "the sprinter is faster");
  ok(armor.speed < basic.speed, "the heavy is slower");
  ok(power.shootInterval < basic.shootInterval, "the gun tank fires more often");
  ok(power.bulletSpeed > basic.bulletSpeed, "and its rounds fly faster");
  ok(basic.score < fast.score && fast.score < power.score && power.score < armor.score, "reward scales");
});

test("each class fires at its own muzzle velocity", function () {
  var g = H.blankGame({ noBase: true });
  ["basic", "fast", "power", "armor"].forEach(function (type) {
    g.bullets = [];
    var e = g.makeEnemy(type, 80); e.spawning = false; e.y = 80; e.dir = DOWN;
    g.enemyShoot(e);
    eq(g.bullets[0].speed, e.bulletSpeed, type);
  });
});

test("the heavy survives exactly four hits and shows damage as it goes", function () {
  var g = H.blankGame({ noBase: true });
  var e = g.makeEnemy("armor", 80); e.spawning = false; e.y = 120;
  g.enemies = [e];
  var seen = [];
  for (var shot = 0; shot < 4; shot++) {
    seen.push(e.hp);
    g.bullets = [g.makeBullet(84, 40, DOWN, 280, "player", 0, 80)];
    run(g, 120);
  }
  eq(seen.join(","), "4,3,2,1", "hp steps down, driving the damage palette");
  eq(e.alive, false);
});

test("each class is drawn with its own body sprite", function () {
  var g = H.blankGame({ noBase: true });
  var types = ["basic", "fast", "power", "armor"];
  g.enemies = types.map(function (t, i) {
    var e = g.makeEnemy(t, i * 16); e.spawning = false; e.y = 64; return e;
  });
  g._sb._drawn.length = 0;
  g.drawTanks({ strokeRect: function () {} });
  var sprites = g._sb._drawn.map(function (d) { return String(d.sprite).split(":")[0]; });
  types.forEach(function (t) { ok(sprites.indexOf(t) >= 0, "drew the " + t + " body, got " + sprites.join(",")); });
});

test("the heavy's palette tracks its remaining hits", function () {
  var g = H.blankGame({ noBase: true });
  g.players = [];                       // isolate the enemy draw
  var e = g.makeEnemy("armor", 32); e.spawning = false; e.y = 64;
  g.enemies = [e];
  var seen = [];
  for (var hp = 4; hp >= 1; hp--) {
    e.hp = hp;
    g._sb._drawn.length = 0;
    g.drawTanks({ strokeRect: function () {} });
    seen.push(g._sb._drawn[0].palette);
  }
  eq(seen.join(","), "armor4,armor3,armor2,armor1");
});

test("the two players are visually distinct", function () {
  var g = H.blankGame({ players: 2, noBase: true });
  g._sb._drawn.length = 0;
  g.drawTanks({ strokeRect: function () {} });
  var pals = g._sb._drawn.slice(0, 2).map(function (d) { return d.palette; });
  eq(pals.join(","), "player,player2");
});

module.exports = true;
