/* Engine tests — js/game.js physics, combat, power-ups. */
"use strict";
var H = require("./harness");
var group = H.group, test = H.test, ok = H.ok, eq = H.eq, near = H.near;

var UP = 0, RIGHT = 1, DOWN = 2, LEFT = 3;
var EMPTY = 0, BRICK = 1, STEEL = 2, WATER = 3, TREE = 4, ICE = 5;
var DT = 1 / 60;

function hold(g, dirKey, frames, dt) {
  g.input.p1 = { up: false, down: false, left: false, right: false, fire: false };
  if (dirKey) g.input.p1[dirKey] = true;
  for (var i = 0; i < (frames || 1); i++) g.updatePlayers(dt || DT);
}
function fillRow(g, gy, cell) { for (var x = 0; x < 26; x++) g.map[gy][x] = cell; }
function rowCells(g, gy, from, to) {
  var out = []; for (var x = from; x <= to; x++) out.push(g.map[gy][x]); return out;
}

// ────────────────────────────────────────────────────────────────
group("Movement · turning");

test("tank faces a direction even when that direction is blocked", function () {
  var g = H.blankGame();
  var p = g.players[0];
  p.x = 64; p.y = 96; p.dir = UP;
  g.map[12][7] = BRICK; g.map[13][7] = BRICK;      // wall flush against the left side
  ok(g.blocked(p.x - 1, p.y, p), "precondition: left is blocked");
  hold(g, "left", 5);
  eq(p.dir, LEFT, "dir after pressing into a wall");
});

test("tank can turn to face either side when boxed in on both sides", function () {
  var g = H.blankGame();
  var p = g.players[0];
  p.x = 64; p.y = 96; p.dir = UP;
  g.map[12][7] = BRICK; g.map[13][7] = BRICK;      // left
  g.map[12][10] = BRICK; g.map[13][10] = BRICK;    // right
  hold(g, "left", 3);
  eq(p.dir, LEFT, "faces left");
  hold(g, "right", 3);
  eq(p.dir, RIGHT, "faces right");
  eq(p.x, 64, "and does not slip through");
});

test("turning never teleports — displacement per frame stays within speed*dt", function () {
  var g = H.blankGame();
  var p = g.players[0];
  p.x = 70; p.y = 96; p.dir = RIGHT;               // off-lane by 6px
  fillRow(g, 11, BRICK); fillRow(g, 10, BRICK);    // wall above
  var max = p.speed * DT + 0.001;
  for (var i = 0; i < 30; i++) {
    var bx = p.x, by = p.y;
    hold(g, "up", 1);
    var d = Math.hypot(p.x - bx, p.y - by);
    ok(d <= max, "frame " + i + " moved " + d.toFixed(2) + "px, max " + max.toFixed(2));
  }
});

test("turning into a corridor glides onto the 16px lane", function () {
  var g = H.blankGame();
  var p = g.players[0];
  p.x = 70; p.y = 96; p.dir = RIGHT;               // 6px off the lane at x=64
  fillRow(g, 11, BRICK);
  g.map[11][8] = EMPTY; g.map[11][9] = EMPTY;      // a 16px gap at x=64..80
  fillRow(g, 10, BRICK);
  g.map[10][8] = EMPTY; g.map[10][9] = EMPTY;
  hold(g, "up", 20);
  near(p.x, 64, 0.01, "glided onto the lane");
  ok(p.y < 96, "and then moved up through the gap");
});

// ────────────────────────────────────────────────────────────────
group("Movement · collision");

test("tank cannot overlap a wall by even a sub-pixel", function () {
  var g = H.blankGame();
  var t = { x: 0, y: 80, dir: RIGHT, speed: 96, alive: true, moved: false };
  g.map[10][12] = STEEL;                            // px 96..104
  ok(g.blocked(80.5, 80, t), "80.5 spans 80.5..96.5 and must be blocked");
  ok(!g.blocked(80, 80, t), "80 spans 80..96 and must be free");
});

test("moving into a wall leaves the tank flush, never inside it", function () {
  var g = H.blankGame();
  var p = g.players[0];
  p.x = 32; p.y = 80;
  g.map[10][12] = STEEL; g.map[11][12] = STEEL;     // wall starts at px 96
  hold(g, "right", 120);
  ok(p.x + 16 <= 96, "tank right edge " + (p.x + 16) + " must not pass 96");
  ok(p.x + 16 > 88, "but should get close (got " + (p.x + 16) + ")");
});

test("moved flag clears when the player stops", function () {
  var g = H.blankGame();
  var p = g.players[0];
  p.x = 64; p.y = 96;
  hold(g, "up", 1);
  eq(p.moved, true, "moving");
  hold(g, null, 3);
  eq(p.moved, false, "idle");
});

test("moved flag clears for enemies that are frozen", function () {
  var g = H.blankGame();
  var e = g.makeEnemy("basic", 64); e.spawning = false; e.y = 96;
  g.enemies = [e];
  g.updateEnemies(DT);
  eq(e.moved, true, "moving");
  g.freezeUntil = g.time + 5;
  g.updateEnemies(DT);
  eq(e.moved, false, "frozen");
});

// ────────────────────────────────────────────────────────────────
group("Bullets · wall destruction");

test("one shot opens a hole as wide as the tank (16px), tile-aligned", function () {
  var g = H.blankGame();
  var p = g.players[0];
  p.x = 64; p.y = 176; p.dir = UP;                  // tile col 4, flush under the wall
  fillRow(g, 20, BRICK); fillRow(g, 21, BRICK);     // 16px-thick wall, px y 160..176
  g.playerShoot(p);
  for (var i = 0; i < 30 && g.bullets.length; i++) g.updateBullets(DT);
  eq(rowCells(g, 21, 7, 10).join(","), [BRICK, EMPTY, EMPTY, BRICK].join(","), "near layer: exactly cells 8-9 cleared");
  eq(g.map[20][8], BRICK, "far layer untouched by the first shot");
});

test("second shot clears the far layer and the tank drives through", function () {
  var g = H.blankGame();
  var p = g.players[0];
  p.x = 64; p.y = 176; p.dir = UP;
  fillRow(g, 20, BRICK); fillRow(g, 21, BRICK);
  for (var s = 0; s < 2; s++) {
    p.cooldown = 0;
    g.playerShoot(p);
    for (var i = 0; i < 30 && g.bullets.length; i++) g.updateBullets(DT);
  }
  eq(g.map[21][8], EMPTY); eq(g.map[21][9], EMPTY);
  eq(g.map[20][8], EMPTY); eq(g.map[20][9], EMPTY);
  hold(g, "up", 60);
  ok(p.y < 160, "tank passed through the hole (y=" + p.y + ")");
});

test("hole is tile-aligned even when the shooter is off-lane", function () {
  var g = H.blankGame();
  var p = g.players[0];
  p.x = 70; p.y = 176; p.dir = UP;
  fillRow(g, 21, BRICK);
  g.playerShoot(p);
  for (var i = 0; i < 30 && g.bullets.length; i++) g.updateBullets(DT);
  eq(rowCells(g, 21, 7, 10).join(","), [BRICK, EMPTY, EMPTY, BRICK].join(","), "snapped to the x=64 tile");
});

test("horizontal shots open a 16px-tall hole", function () {
  var g = H.blankGame();
  var p = g.players[0];
  p.x = 32; p.y = 64; p.dir = RIGHT;
  for (var y = 0; y < 26; y++) g.map[y][7] = BRICK;
  g.playerShoot(p);
  for (var i = 0; i < 30 && g.bullets.length; i++) g.updateBullets(DT);
  eq(g.map[7][7], BRICK, "above stays");
  eq(g.map[8][7], EMPTY); eq(g.map[9][7], EMPTY);
  eq(g.map[10][7], BRICK, "below stays");
});

test("normal bullets bounce off steel, power bullets cut a tank-wide hole", function () {
  var g = H.blankGame();
  var p = g.players[0];
  p.x = 64; p.y = 176; p.dir = UP;
  fillRow(g, 21, STEEL);
  g.playerShoot(p);
  for (var i = 0; i < 30 && g.bullets.length; i++) g.updateBullets(DT);
  eq(g.map[21][8], STEEL, "steel survives an unupgraded shot");

  p.upgrade = 3; p.cooldown = 0;
  g.playerShoot(p);
  for (var j = 0; j < 30 && g.bullets.length; j++) g.updateBullets(DT);
  eq(rowCells(g, 21, 7, 10).join(","), [STEEL, EMPTY, EMPTY, STEEL].join(","), "power shot cuts 16px");
});

test("a bullet stops at the first wall it meets", function () {
  var g = H.blankGame();
  var p = g.players[0];
  p.x = 64; p.y = 176; p.dir = UP;
  fillRow(g, 21, BRICK);
  fillRow(g, 18, BRICK);
  g.playerShoot(p);
  for (var i = 0; i < 40 && g.bullets.length; i++) g.updateBullets(DT);
  eq(g.map[21][8], EMPTY, "first wall breaks");
  eq(g.map[18][8], BRICK, "the wall behind it does not");
});

// ────────────────────────────────────────────────────────────────
group("Bullets · tunneling");

[[60, 1 / 60], [30, 1 / 30], [20, 0.05]].forEach(function (fps) {
  test("bullet cannot pass through a wall at " + fps[0] + "fps", function () {
    var g = H.blankGame({ noBase: true });
    g.map[10][10] = BRICK; g.map[10][11] = BRICK;
    var b = g.makeBullet(80, 40, DOWN, 304, "player", 0, 80);
    g.bullets = [b];
    for (var i = 0; i < 400 && g.bullets.length; i++) g.updateBullets(fps[1]);
    eq(g.map[10][10], EMPTY, "brick was hit, not skipped");
  });
});

test("fast bullet still registers a tank hit at 20fps", function () {
  var g = H.blankGame({ noBase: true });
  var e = g.makeEnemy("basic", 80); e.spawning = false; e.y = 120;
  g.enemies = [e];
  g.bullets = [g.makeBullet(84, 20, DOWN, 304, "player", 0, 80)];
  for (var i = 0; i < 400 && g.bullets.length; i++) g.updateBullets(0.05);
  eq(e.alive, false, "enemy was hit");
});

// ────────────────────────────────────────────────────────────────
group("Power-ups");

test("shovel rebuilds base walls that were already destroyed", function () {
  var g = H.blankGame({ clear: false });
  eq(g.map[22][10], BRICK, "precondition");
  g.map[22][10] = EMPTY; g.map[22][11] = EMPTY;     // shot away earlier
  g.applyPowerup(g.players[0], "shovel");
  eq(g.map[22][10], BRICK, "rebuilt");
  eq(g.map[22][11], BRICK, "rebuilt");
  ok(g.shovelUntil > g.time, "and armored for a while");
});

test("shovel-armored walls resist bullets, and revert to brick when it lapses", function () {
  var g = H.blankGame({ clear: false });
  g.applyPowerup(g.players[0], "shovel");
  g.bullets = [g.makeBullet(84, 170, DOWN, 200, "enemy", 0, 80)];
  for (var i = 0; i < 60 && g.bullets.length; i++) g.updateBullets(DT);
  eq(g.map[22][10], BRICK, "armored wall survives");
  g.time = g.shovelUntil + 1;
  g.update(0.001);
  eq(g.shovelUntil, 0, "protection lapsed");
  eq(g.map[22][10], BRICK, "wall is still there, just brick again");
});

test("grenade kills count toward the power-up schedule", function () {
  var g = H.blankGame();
  g.destroyedCount = 2;
  g.enemies = [g.makeEnemy("basic", 0), g.makeEnemy("basic", 96)];
  g.enemies.forEach(function (e) { e.spawning = false; });
  g.killAllEnemies();
  eq(g.destroyedCount, 4, "counter advanced");
  eq(g.powerups.length, 1, "the 4-kill power-up dropped");
});

test("power-up schedule survives kills that land out of order", function () {
  var g = H.blankGame();
  g.destroyedCount = 3;
  for (var i = 0; i < 6; i++) {                      // jump straight past the 4-kill mark
    var e = g.makeEnemy("basic", 0); e.spawning = false; g.enemies.push(e);
  }
  g.killAllEnemies();
  eq(g.destroyedCount, 9);
  eq(g.powerups.length, 1, "exactly one drop for the milestone crossed");
});

// ────────────────────────────────────────────────────────────────
group("Players · death and respawn");

test("player never respawns on top of another tank", function () {
  var g = H.blankGame();
  var p = g.players[0];
  var e = g.makeEnemy("basic", 0); e.spawning = false;
  e.x = p.spawnX; e.y = p.spawnY;
  g.enemies = [e];
  p.alive = false; p.lives = 2; p.respawnTimer = 0;
  for (var i = 0; i < 10; i++) g.updatePlayers(DT);
  if (p.alive) {
    var overlapping = g.enemies.some(function (t) {
      return t.alive && Math.abs(t.x - p.x) < 16 && Math.abs(t.y - p.y) < 16;
    });
    ok(!overlapping, "respawned clear of enemies");
  }
});

test("a blocked spawn eventually clears instead of deadlocking", function () {
  var g = H.blankGame();
  var p = g.players[0];
  var e = g.makeEnemy("basic", 0); e.spawning = false;
  e.x = p.spawnX; e.y = p.spawnY; e.speed = 0;       // parked forever
  g.enemies = [e];
  p.alive = false; p.lives = 2; p.respawnTimer = 0;
  for (var i = 0; i < 60 * 6; i++) { g.updatePlayers(DT); g.time += DT; }
  ok(p.alive, "player got back in");
  var stuck = g.enemies.some(function (t) {
    return t.alive && Math.abs(t.x - p.x) < 16 && Math.abs(t.y - p.y) < 16;
  });
  ok(!stuck, "not embedded in the blocker");
});

test("respawned player can actually move", function () {
  var g = H.blankGame();
  var p = g.players[0];
  p.alive = false; p.lives = 2; p.respawnTimer = 0;
  g.updatePlayers(DT);
  var x0 = p.x;
  hold(g, "left", 30);
  ok(p.x < x0, "moved left from " + x0 + " to " + p.x);
});

// ────────────────────────────────────────────────────────────────
group("Ice");

test("player slides on ice and stops when leaving it", function () {
  var g = H.blankGame();
  var p = g.players[0];
  p.x = 32; p.y = 96;
  for (var x = 4; x < 12; x++) { g.map[12][x] = ICE; g.map[13][x] = ICE; }
  hold(g, "right", 10);
  hold(g, null, 3);
  ok(p.moved, "still sliding while on ice");
  hold(g, null, 240);
  eq(p.moved, false, "stops after leaving the ice");
});

test("enemies are affected by ice too", function () {
  var g = H.blankGame();
  for (var x = 0; x < 26; x++) for (var y = 10; y < 16; y++) g.map[y][x] = ICE;
  var e = g.makeEnemy("basic", 96); e.spawning = false; e.y = 96;
  e.dir = RIGHT; e.moveDir = RIGHT;                  // already driving right
  g.enemies = [e];
  for (var i = 0; i < 6; i++) g.updateEnemies(DT);
  var x0 = e.x;
  e.dir = UP;                                        // force a turn while on ice
  g.chooseEnemyDir = function () { return UP; };
  for (var j = 0; j < 4; j++) g.updateEnemies(DT);
  ok(e.x > x0, "kept sliding right for a moment after turning up");
});

// ────────────────────────────────────────────────────────────────
group("Score & stage flow");

test("start() keeps an existing hi-score when none is supplied", function () {
  var sb = H.loadEngine();
  var g = new sb.Game();
  g.hiScore = 24500;
  g.start({ mode: "classic", players: 1, stage: 1 });
  eq(g.hiScore, 24500);
});

test("hi-score tracks the running score", function () {
  var g = H.blankGame();
  g.hiScore = 100; g.score = 0;
  g.addScore(450);
  eq(g.hiScore, 450);
});

test("stage clears only once the queue and the field are both empty", function () {
  var g = H.blankGame();
  var cleared = 0;
  g.onStageClear = function () { cleared++; };
  g.spawnQueue = ["basic"];
  g.checkStageClear();
  eq(cleared, 0, "queue still has tanks");
  g.spawnQueue = [];
  g.checkStageClear();
  eq(cleared, 1);
  g.checkStageClear();
  eq(cleared, 1, "fires once");
});

test("destroying the base ends the game exactly once", function () {
  var g = H.blankGame({ clear: false });
  var overs = [];
  g.onGameOver = function (r) { overs.push(r); };
  g.destroyBase(); g.destroyBase();
  eq(overs.length, 1);
  eq(overs[0], "base");
});

module.exports = true;
