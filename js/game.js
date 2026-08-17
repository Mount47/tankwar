/* Battle City clone - core game engine */
(function () {
  var TILE = 16, FIELD = 13, GRID = 26, HALF = 8, SCALE = 3;
  var FIELD_W = FIELD * TILE, FIELD_H = FIELD * TILE;
  var UP = 0, RIGHT = 1, DOWN = 2, LEFT = 3;
  var DIRS = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }];
  var CELL = { EMPTY: 0, BRICK: 1, STEEL: 2, WATER: 3, TREE: 4, ICE: 5 };

  // Four enemy classes with clearly separated roles, as in the original:
  // a plain scout, a sprinter, a gun tank that fires fast and often, and a
  // four-hit heavy. Each has its own silhouette in sprites.js.
  var TYPES = {
    basic: { speed: 45,  hp: 1, score: 100, palette: "basic",  shootInterval: 2.4, bulletSpeed: 180 },
    fast:  { speed: 105, hp: 1, score: 200, palette: "fast",   shootInterval: 2.0, bulletSpeed: 180 },
    power: { speed: 60,  hp: 1, score: 300, palette: "power",  shootInterval: 1.0, bulletSpeed: 265 },
    armor: { speed: 42,  hp: 4, score: 400, palette: "armor4", shootInterval: 2.2, bulletSpeed: 190 },
    bonus: { speed: 60,  hp: 1, score: 500, palette: "bonusA", shootInterval: 1.6, bulletSpeed: 180 }
  };

  var PLAYER_SPEED = 96;
  var PLAYER_BULLET_SPEED = 280;
  var ENEMY_BULLET_SPEED = 180;
  var BASE_WALL_TILES = [[5, 11], [6, 11], [7, 11], [5, 12], [7, 12]];
  var POWERUP_SCHEDULE = [4, 11, 18];

  // Longest distance a bullet may advance between collision probes. Must stay
  // below the 8px cell size or fast bullets tunnel through walls on slow frames.
  var BULLET_STEP = 4;
  // How far off-lane a tank may be and still get nudged into a corridor.
  var ALIGN_RANGE = 8;
  // Seconds a blocked respawn waits before it shoves whatever is in the way.
  var RESPAWN_FORCE = 2;
  // Seconds an enemy keeps drifting after turning on ice.
  var ICE_SLIDE = 0.35;
  // Lives drawn as tank icons in the HUD before falling back to "x N".
  var LIVES_ICON_MAX = 10;
  // Hit-effect lifetimes. Short and punchy — the old blast lingered 0.6s.
  var EXPLOSION_TANK = 0.36;
  var EXPLOSION_SPARK = 0.15;

  // Stable objects so the sprite atlas can cache by identity.
  var BULLET_PAL_PLAYER = { P: "#ffffff" };
  var BULLET_PAL_ENEMY = { P: "#ff9a8a" };

  function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }
  function pointInRect(px, py, r) {
    return px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h;
  }

  function Game() {
    this.state = "idle";
    this.input = {
      p1: { up: false, down: false, left: false, right: false, fire: false },
      p2: { up: false, down: false, left: false, right: false, fire: false }
    };
    this.spawnCols = [0, 96, 192];
    this.mode = "classic";
    this.playersCount = 1;
    this.stage = 1;
    this.score = 0;
    this.hiScore = 0;
    this.time = 0;
    this.onStageClear = null;
    this.onGameOver = null;
  }

  Game.prototype = {
    baseRect: function () { return { x: 96, y: 192, w: 16, h: 16 }; },

    charToCell: function (ch) {
      if (ch === "B") return CELL.BRICK;
      if (ch === "S") return CELL.STEEL;
      if (ch === "W") return CELL.WATER;
      if (ch === "T") return CELL.TREE;
      if (ch === "I") return CELL.ICE;
      return CELL.EMPTY;
    },

    buildMap: function (charRows) {
      var map = [];
      for (var gy = 0; gy < GRID; gy++) { map.push([]); for (var gx = 0; gx < GRID; gx++) map[gy].push(CELL.EMPTY); }
      for (var r = 0; r < 13; r++) {
        for (var c = 0; c < 13; c++) {
          var code = this.charToCell(charRows[r][c]);
          for (var dy = 0; dy < 2; dy++) for (var dx = 0; dx < 2; dx++) map[r * 2 + dy][c * 2 + dx] = code;
        }
      }
      this.baseWallSet = {};
      this.baseWallCells = [];
      for (var i = 0; i < BASE_WALL_TILES.length; i++) {
        var t = BASE_WALL_TILES[i];
        for (var wy = 0; wy < 2; wy++) for (var wx = 0; wx < 2; wx++) {
          var bx = t[0] * 2 + wx, by = t[1] * 2 + wy;
          map[by][bx] = CELL.BRICK;
          this.baseWallSet[bx + "," + by] = true;
          this.baseWallCells.push([bx, by]);
        }
      }
      return map;
    },

    isBaseWall: function (gx, gy) { return this.baseWallSet[gx + "," + gy] === true; },

    makePlayer: function (id, col) {
      return {
        id: id, x: col * 16, y: 12 * 16, spawnX: col * 16, spawnY: 12 * 16,
        dir: UP, moveDir: UP, speed: PLAYER_SPEED, alive: true, lives: 3, upgrade: 0,
        cooldown: 0, shieldUntil: 0, invincibleUntil: 0, autoDir: -1,
        respawnTimer: 0, respawnBlocked: 0, moved: false
      };
    },

    makeEnemy: function (type, x) {
      var t = TYPES[type];
      return {
        type: type, x: x, y: 0, dir: DOWN, moveDir: DOWN, speed: t.speed, hp: t.hp, maxHp: t.hp,
        score: t.score, palette: t.palette, shootInterval: t.shootInterval, bulletSpeed: t.bulletSpeed,
        turnTimer: 1 + Math.random() * 2, shootTimer: 0.5 + Math.random() * 1.5,
        iceDir: -1, iceTimer: 0,
        spawning: true, spawnTimer: 1.0, alive: true, moved: false
      };
    },

    makeBullet: function (x, y, dir, speed, owner, power, lane) {
      return { x: x, y: y, dir: dir, speed: speed, owner: owner, power: power, lane: lane || 0, alive: true };
    },

    start: function (opts) {
      this.mode = opts.mode || "classic";
      this.playersCount = opts.players || 1;
      this.stage = opts.stage || 1;
      this.score = opts.score || 0;
      // Keep whatever hi-score the session already knows about unless the
      // caller deliberately supplies one.
      this.hiScore = opts.hiScore !== undefined && opts.hiScore !== null ? opts.hiScore : (this.hiScore || 0);
      if (this.score > this.hiScore) this.hiScore = this.score;
      this.loadStage(this.stage);
      this.state = "playing";
    },

    // `carry` optionally restores per-player state (lives, upgrade) from the
    // previous stage.
    loadStage: function (stage, carry) {
      this.stage = stage;
      this.map = this.buildMap(Levels.getMap(stage));
      this.baseAlive = true;
      this.players = [];
      for (var i = 0; i < this.playersCount; i++) {
        var p = this.makePlayer(i, Levels.PLAYER_COLS[i]);
        var c = carry && carry[i];
        if (c) {
          if (typeof c.lives === "number") p.lives = c.lives;
          if (typeof c.upgrade === "number") p.upgrade = c.upgrade;
          if (p.lives <= 0) { p.alive = false; p.respawnTimer = 1e9; }
        }
        this.players.push(p);
      }
      this.enemies = [];
      this.bullets = [];
      this.powerups = [];
      this.explosions = [];
      this.spawnQueue = Levels.makeEnemyQueue(stage);
      this.maxActive = Math.min(6, 4 + Math.floor(stage / 6));
      this.spawnTimer = 1.5;
      this.destroyedCount = 0;
      this.powerupMilestone = 0;
      this.shovelUntil = 0;
      this.freezeUntil = 0;
      this.time = 0;
      this.state = "playing";
      SFX.play("stageStart");
    },

    // Snapshot of what should survive into the next stage.
    carryState: function () {
      var out = [];
      for (var i = 0; i < this.players.length; i++) {
        out.push({ lives: this.players[i].lives, upgrade: this.players[i].upgrade });
      }
      return out;
    },

    addScore: function (n) {
      this.score += n;
      if (this.score > this.hiScore) this.hiScore = this.score;
    },

    readPlayerInput: function (p) {
      var inp = p.id === 0 ? this.input.p1 : this.input.p2;
      if (inp.up) return UP;
      if (inp.down) return DOWN;
      if (inp.left) return LEFT;
      if (inp.right) return RIGHT;
      return -1;
    },

    blocked: function (x, y, self) {
      if (x < 0 || y < 0 || x + 16 > FIELD_W || y + 16 > FIELD_H) return true;
      // ceil(edge/8)-1 is the last cell the 16px body actually touches; using
      // floor((x+15)/8) would miss the final cell at fractional positions and
      // let tanks sink a pixel into walls.
      var gx0 = Math.floor(x / 8), gy0 = Math.floor(y / 8);
      var gx1 = Math.ceil((x + 16) / 8) - 1, gy1 = Math.ceil((y + 16) / 8) - 1;
      for (var gy = gy0; gy <= gy1; gy++) {
        for (var gx = gx0; gx <= gx1; gx++) {
          var c = this.map[gy][gx];
          if (c === CELL.BRICK || c === CELL.STEEL || c === CELL.WATER) return true;
        }
      }
      if (this.baseAlive && rectsOverlap(x, y, 16, 16, 96, 192, 16, 16)) return true;
      return this.tanksAt(x, y, self).length > 0;
    },

    tanksAt: function (x, y, self) {
      var out = [], all = this.players.concat(this.enemies);
      for (var i = 0; i < all.length; i++) {
        var t = all[i];
        if (t === self || !t.alive) continue;
        if (rectsOverlap(x, y, 16, 16, t.x, t.y, 16, 16)) out.push(t);
      }
      return out;
    },

    // Pure translation. Facing is the caller's business — on ice a tank moves
    // one way while pointing another.
    tryMove: function (obj, dir, dt) {
      var nx = obj.x + DIRS[dir].x * obj.speed * dt;
      var ny = obj.y + DIRS[dir].y * obj.speed * dt;
      if (this.blocked(nx, ny, obj)) return false;
      obj.x = nx; obj.y = ny; obj.moved = true; obj.moveDir = dir;
      return true;
    },

    // Grid assist. Driving into a wall while slightly off-lane glides the tank
    // onto the nearest 16px lane at its own speed, so doorways and corners can
    // be entered without pixel-perfect alignment. Never teleports: the step is
    // capped at speed*dt, same as ordinary movement.
    alignAssist: function (obj, dir, dt) {
      var perpIsY = (dir === LEFT || dir === RIGHT);
      var perp = perpIsY ? obj.y : obj.x;
      var lane = Math.round(perp / 16) * 16;
      var delta = lane - perp;
      if (delta === 0 || Math.abs(delta) > ALIGN_RANGE) return false;
      var step = Math.min(Math.abs(delta), obj.speed * dt) * (delta < 0 ? -1 : 1);
      var nx = perpIsY ? obj.x : obj.x + step;
      var ny = perpIsY ? obj.y + step : obj.y;
      if (this.blocked(nx, ny, obj)) return false;
      obj.x = nx; obj.y = ny; obj.moved = true;
      return true;
    },

    onIce: function (obj) {
      var gx = Math.floor((obj.x + 8) / 8), gy = Math.floor((obj.y + 8) / 8);
      if (gx < 0 || gy < 0 || gx >= GRID || gy >= GRID) return false;
      return this.map[gy][gx] === CELL.ICE;
    },

    updatePlayers: function (dt) {
      for (var i = 0; i < this.players.length; i++) {
        var p = this.players[i];
        if (!p.alive) { this.updateRespawn(p, dt); continue; }
        p.moved = false;
        p.cooldown -= dt;
        var dir = this.readPlayerInput(p);
        if (dir >= 0) {
          // Always face where the player pointed, even when the way is blocked —
          // otherwise you cannot turn to shoot a wall you are touching.
          p.dir = dir;
          if (!this.tryMove(p, dir, dt)) this.alignAssist(p, dir, dt);
          p.autoDir = this.onIce(p) ? dir : -1;
        } else if (p.autoDir >= 0 && this.onIce(p)) {
          if (!this.tryMove(p, p.autoDir, dt)) p.autoDir = -1;
        } else {
          p.autoDir = -1;
        }
        if (this.input[p.id === 0 ? "p1" : "p2"].fire && p.cooldown <= 0) this.playerShoot(p);
      }
    },

    updateRespawn: function (p, dt) {
      p.respawnTimer -= dt;
      if (p.lives <= 0 || p.respawnTimer > 0) return;
      var blockers = this.tanksAt(p.spawnX, p.spawnY, p);
      if (!blockers.length) { this.respawnPlayer(p); return; }
      // Something is parked on the pad. Wait for it to move; if it never does,
      // shove it aside rather than let both tanks lock each other in place.
      p.respawnBlocked += dt;
      if (p.respawnBlocked < RESPAWN_FORCE) return;
      for (var i = 0; i < blockers.length; i++) {
        var t = blockers[i];
        if (this.enemies.indexOf(t) < 0) continue;
        t.alive = false;
        this.explode(t.x + 8, t.y + 8, "tank");
      }
      SFX.play("explosion");
      this.respawnPlayer(p);
    },

    playerShoot: function (p) {
      var dx = DIRS[p.dir].x, dy = DIRS[p.dir].y;
      // Centred on the tank so the bullet's hit point is symmetric.
      var sx = p.x + 4 + dx * 10, sy = p.y + 4 + dy * 10;
      var vertical = (p.dir === UP || p.dir === DOWN);
      var lane = vertical ? p.x : p.y;
      var power = p.upgrade >= 3 ? 1 : 0;
      var speed = PLAYER_BULLET_SPEED + p.upgrade * 8;
      this.bullets.push(this.makeBullet(sx, sy, p.dir, speed, "player", power, lane));
      if (p.upgrade >= 2) {
        var px = -dy, py = dx;
        this.bullets.push(this.makeBullet(sx + px * 5, sy + py * 5, p.dir, speed, "player", power, lane));
        this.bullets.push(this.makeBullet(sx - px * 5, sy - py * 5, p.dir, speed, "player", power, lane));
      }
      p.cooldown = Math.max(0.16, 0.34 - p.upgrade * 0.05);
      SFX.play("shoot");
    },

    updateEnemies: function (dt) {
      for (var i = 0; i < this.enemies.length; i++) {
        var e = this.enemies[i];
        if (!e.alive) continue;
        e.moved = false;
        if (e.spawning) {
          e.spawnTimer -= dt;
          if (e.spawnTimer <= 0) e.spawning = false;
          continue;
        }
        if (this.freezeUntil > 0) continue;
        e.turnTimer -= dt;
        e.shootTimer -= dt;

        // Ice: a turn does not take effect immediately, the tank drifts on in
        // its old heading for a moment while already facing the new one.
        if (this.onIce(e)) {
          if (e.iceTimer <= 0 && e.moveDir !== e.dir) { e.iceDir = e.moveDir; e.iceTimer = ICE_SLIDE; }
        } else {
          e.iceTimer = 0;
        }
        var moveDir = e.iceTimer > 0 ? e.iceDir : e.dir;
        if (e.iceTimer > 0) e.iceTimer -= dt;

        if (!this.tryMove(e, moveDir, dt)) {
          if (e.iceTimer > 0) { e.iceTimer = 0; }
          else if (!this.alignAssist(e, e.dir, dt)) e.dir = this.chooseEnemyDir(e);
        }
        if (e.turnTimer <= 0) { e.dir = this.chooseEnemyDir(e); e.turnTimer = 0.8 + Math.random() * 2.2; }
        if (e.shootTimer <= 0) { this.enemyShoot(e); e.shootTimer = e.shootInterval * (0.7 + Math.random() * 0.6); }
      }
    },

    nearestPlayer: function (e) {
      var best = null, bd = 1e9;
      for (var i = 0; i < this.players.length; i++) {
        var p = this.players[i];
        if (!p.alive) continue;
        var cx = p.x + 8 - (e.x + 8), cy = p.y + 8 - (e.y + 8);
        var d = cx * cx + cy * cy;
        if (d < bd) { bd = d; best = p; }
      }
      return best;
    },

    chooseEnemyDir: function (e) {
      var r = Math.random();
      var target = this.nearestPlayer(e);
      if (target && r < 0.35) {
        var dx = (target.x + 8) - (e.x + 8), dy = (target.y + 8) - (e.y + 8);
        if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? RIGHT : LEFT;
        return dy > 0 ? DOWN : UP;
      }
      if (r < 0.6) return DOWN;
      return Math.floor(Math.random() * 4);
    },

    enemyShoot: function (e) {
      var dx = DIRS[e.dir].x, dy = DIRS[e.dir].y;
      var sx = e.x + 4 + dx * 10, sy = e.y + 4 + dy * 10;
      var vertical = (e.dir === UP || e.dir === DOWN);
      this.bullets.push(this.makeBullet(sx, sy, e.dir, e.bulletSpeed || ENEMY_BULLET_SPEED, "enemy", 0, vertical ? e.x : e.y));
      SFX.play("enemyShoot");
    },

    // All bullets advance in lockstep sub-steps. Stepping them one at a time
    // would let two shots closing head-on swap places inside a single frame
    // and miss each other entirely.
    updateBullets: function (dt) {
      if (!this.bullets.length) return;
      var maxDist = 0;
      for (var i = 0; i < this.bullets.length; i++) maxDist = Math.max(maxDist, this.bullets[i].speed * dt);
      var steps = Math.max(1, Math.ceil(maxDist / BULLET_STEP));
      for (var s = 0; s < steps; s++) {
        for (var j = this.bullets.length - 1; j >= 0; j--) {
          if (this.stepBullet(this.bullets[j])) this.bullets.splice(j, 1);
        }
        this.collideBullets();
        for (var k = 0; k < this.bullets.length; k++) {
          var b = this.bullets[k];
          var d = b.speed * dt / steps;
          b.x += DIRS[b.dir].x * d;
          b.y += DIRS[b.dir].y * d;
        }
      }
      this.collideBullets();
    },

    // Opposing shots annihilate on contact, as in the original — blocking an
    // incoming round is a real defensive move. Same-side bullets pass through
    // each other so a second player never disarms the first.
    collideBullets: function () {
      var bs = this.bullets, dead = null;
      for (var i = 0; i < bs.length; i++) {
        if (dead && dead[i]) continue;
        for (var j = i + 1; j < bs.length; j++) {
          if (dead && dead[j]) continue;
          var a = bs[i], b = bs[j];
          if (a.owner === b.owner) continue;
          if (!rectsOverlap(a.x + 1, a.y + 1, 6, 6, b.x + 1, b.y + 1, 6, 6)) continue;
          if (!dead) dead = {};
          dead[i] = true; dead[j] = true;
          this.explode((a.x + b.x) / 2 + 4, (a.y + b.y) / 2 + 4, "spark");
          SFX.play("steel");
          break;
        }
      }
      if (!dead) return;
      var keep = [];
      for (var k = 0; k < bs.length; k++) if (!dead[k]) keep.push(bs[k]);
      this.bullets = keep;
    },

    // Collision probe for the bullet's current position. Returns true when the
    // bullet is spent.
    stepBullet: function (b) {
      var dx = DIRS[b.dir].x, dy = DIRS[b.dir].y;
      if (b.x + 8 < 0 || b.y + 8 < 0 || b.x > FIELD_W || b.y > FIELD_H) return true;
      var tx = b.x + 4 + dx * 4, ty = b.y + 4 + dy * 4;   // leading edge
      var gx = Math.floor(tx / 8), gy = Math.floor(ty / 8);
      if (gx >= 0 && gy >= 0 && gx < GRID && gy < GRID) {
        var c = this.map[gy][gx];
        if (c === CELL.BRICK || c === CELL.STEEL) {
          var armored = (c === CELL.STEEL && !b.power) ||
                        (c === CELL.BRICK && this.isBaseWall(gx, gy) && this.shovelUntil > 0);
          if (armored) { this.spark(tx, ty); SFX.play("steel"); return true; }
          var broke = this.breakWall(b, gx, gy);
          this.spark(tx, ty);
          SFX.play(broke ? "brick" : "steel");
          return true;
        }
      }
      if (this.baseAlive && pointInRect(tx, ty, this.baseRect())) { this.destroyBase(); return true; }
      return this.hitTank(b, tx, ty);
    },

    // A hit removes a strip one cell deep and a full tank width (16px) across,
    // snapped to the tile lane the shot came from. That is what makes a single
    // shot open a gap you can actually drive through — destroying only the one
    // 8px cell under the bullet leaves a half-width hole.
    breakWall: function (b, gx, gy) {
      var vertical = (b.dir === UP || b.dir === DOWN);
      var lane = Math.max(0, Math.min(FIELD_W - 16, Math.round(b.lane / 16) * 16));
      var i0 = lane / 8, broke = false;
      for (var i = i0; i <= i0 + 1; i++) {
        var cx = vertical ? i : gx;
        var cy = vertical ? gy : i;
        if (cx < 0 || cy < 0 || cx >= GRID || cy >= GRID) continue;
        var c = this.map[cy][cx];
        if (c === CELL.BRICK) {
          if (this.isBaseWall(cx, cy) && this.shovelUntil > 0) continue;
          this.map[cy][cx] = CELL.EMPTY; broke = true;
        } else if (c === CELL.STEEL && b.power) {
          this.map[cy][cx] = CELL.EMPTY; broke = true;
        }
      }
      return broke;
    },

    hitTank: function (b, tx, ty) {
      var list = b.owner === "player" ? this.enemies : this.players;
      for (var i = 0; i < list.length; i++) {
        var t = list[i];
        if (!t.alive || t.spawning) continue;
        if (tx < t.x || tx >= t.x + 16 || ty < t.y || ty >= t.y + 16) continue;
        if (b.owner === "player") {
          t.hp--;
          if (t.hp <= 0) this.killEnemy(t);
          else { this.spark(tx, ty); SFX.play("steel"); }
        } else if (t.shieldUntil > this.time || t.invincibleUntil > this.time) {
          this.spark(tx, ty); SFX.play("steel");
        } else {
          this.killPlayer(t);
        }
        return true;
      }
      return false;
    },

    killEnemy: function (e) {
      e.alive = false;
      this.addScore(e.score);
      this.destroyedCount++;
      this.explode(e.x + 8, e.y + 8, "tank");
      SFX.play("explosion");
      if (e.type === "bonus") this.spawnPowerupAt(e.x, e.y);
      else this.maybeSpawnPowerup();
    },

    killPlayer: function (p) {
      p.alive = false;
      p.lives--;
      p.upgrade = 0;
      p.respawnBlocked = 0;
      this.explode(p.x + 8, p.y + 8, "tank");
      SFX.play("explosion");
      if (p.lives > 0) p.respawnTimer = 1.5;
      else this.checkAllPlayersDead();
    },

    respawnPlayer: function (p) {
      p.alive = true; p.x = p.spawnX; p.y = p.spawnY; p.dir = UP; p.moveDir = UP;
      p.upgrade = 0; p.invincibleUntil = this.time + 2.5; p.autoDir = -1; p.cooldown = 0.4;
      p.respawnBlocked = 0;
      SFX.play("spawn");
    },

    checkAllPlayersDead: function () {
      for (var i = 0; i < this.players.length; i++) if (this.players[i].lives > 0) return;
      this.finishGame("dead");
    },

    destroyBase: function () {
      if (!this.baseAlive) return;
      this.baseAlive = false;
      this.explode(104, 200, "tank");
      SFX.play("bigExplosion");
      this.finishGame("base");
    },

    finishGame: function (reason) {
      if (this.state === "gameover") return;
      this.state = "gameover";
      if (this.onGameOver) this.onGameOver(reason);
    },

    updateSpawning: function (dt) {
      this.spawnTimer -= dt;
      if (this.spawnQueue.length > 0) {
        var activeCount = 0;
        for (var i = 0; i < this.enemies.length; i++) if (this.enemies[i].alive) activeCount++;
        if (activeCount < this.maxActive && this.spawnTimer <= 0) {
          var type = this.spawnQueue[0];
          var sx = this.pickSpawnPoint();
          if (sx < 0) { this.spawnTimer = 0.3; return; }
          this.spawnQueue.shift();
          this.enemies.push(this.makeEnemy(type, sx));
          SFX.play("spawn");
          this.spawnTimer = 2.0;
        }
      }
    },

    pickSpawnPoint: function () {
      for (var i = 0; i < this.spawnCols.length; i++) {
        var x = this.spawnCols[i];
        if (!this.blocked(x, 0, null)) return x;
      }
      return -1;
    },

    aliveEnemyCount: function () {
      var n = 0;
      for (var i = 0; i < this.enemies.length; i++) if (this.enemies[i].alive) n++;
      return n;
    },

    // Milestone-based rather than an exact `=== n` match, so kills that arrive
    // in a batch (grenade) cannot skip a drop.
    maybeSpawnPowerup: function () {
      while (this.powerupMilestone < POWERUP_SCHEDULE.length &&
             this.destroyedCount >= POWERUP_SCHEDULE[this.powerupMilestone]) {
        this.powerupMilestone++;
        this.spawnPowerup();
      }
    },

    spawnPowerup: function () {
      var pos = this.randomPowerupPos();
      this.spawnPowerupAt(pos.x, pos.y);
    },

    spawnPowerupAt: function (x, y) {
      var type = this.pickPowerupType();
      this.powerups.push({ x: Math.max(0, Math.min(192, Math.round(x / 8) * 8)), y: Math.max(0, Math.min(192, Math.round(y / 8) * 8)), type: type, t: 15 });
      SFX.play("powerup");
    },

    randomPowerupPos: function () {
      for (var a = 0; a < 40; a++) {
        var cx = Math.floor(Math.random() * 13), cy = Math.floor(Math.random() * 12);
        if (cy >= 10) continue; // keep away from base area
        var empty = true;
        for (var dy = 0; dy < 2; dy++) for (var dx = 0; dx < 2; dx++) {
          if (this.map[cy * 2 + dy][cx * 2 + dx] !== CELL.EMPTY) empty = false;
        }
        if (empty) return { x: cx * 16, y: cy * 16 };
      }
      return { x: 8, y: 8 };
    },

    pickPowerupType: function () {
      var r = Math.random();
      if (r < 0.28) return "star";
      if (r < 0.44) return "shield";
      if (r < 0.58) return "timer";
      if (r < 0.72) return "shovel";
      if (r < 0.86) return "grenade";
      return "tank";
    },

    applyPowerup: function (p, type) {
      if (type === "star") p.upgrade = Math.min(3, p.upgrade + 1);
      else if (type === "grenade") this.killAllEnemies();
      else if (type === "tank") p.lives++;
      else if (type === "shovel") { this.rebuildBaseWalls(); this.shovelUntil = this.time + 20; }
      else if (type === "shield") p.shieldUntil = this.time + 12;
      else if (type === "timer") this.freezeUntil = this.time + 12;
    },

    // The shovel restores the fortress, it does not merely armour what is left.
    rebuildBaseWalls: function () {
      for (var i = 0; i < this.baseWallCells.length; i++) {
        var c = this.baseWallCells[i];
        this.map[c[1]][c[0]] = CELL.BRICK;
      }
    },

    killAllEnemies: function () {
      var n = 0;
      for (var i = 0; i < this.enemies.length; i++) {
        var e = this.enemies[i];
        if (!e.alive) continue;
        e.alive = false;
        this.addScore(e.score);
        this.destroyedCount++;
        this.explode(e.x + 8, e.y + 8, "tank");
        n++;
      }
      if (!n) return;
      SFX.play("bigExplosion");
      this.maybeSpawnPowerup();
    },

    updatePowerups: function (dt) {
      for (var i = this.powerups.length - 1; i >= 0; i--) {
        var pu = this.powerups[i];
        pu.t -= dt;
        if (pu.t <= 0) { this.powerups.splice(i, 1); continue; }
        for (var j = 0; j < this.players.length; j++) {
          var p = this.players[j];
          if (!p.alive) continue;
          if (rectsOverlap(p.x, p.y, 16, 16, pu.x, pu.y, 16, 16)) {
            this.applyPowerup(p, pu.type);
            this.addScore(500);
            SFX.play("pickup");
            this.powerups.splice(i, 1);
            break;
          }
        }
      }
    },

    // Centre-anchored so the flash lands exactly where the hit did. `spark` is
    // the small wall/bullet flash, `tank` the kill blast.
    explode: function (cx, cy, kind) {
      this.explosions.push({ cx: cx, cy: cy, t: 0, kind: kind || "spark" });
    },
    spark: function (x, y) { this.explode(x, y, "spark"); },

    updateExplosions: function (dt) {
      for (var i = this.explosions.length - 1; i >= 0; i--) {
        var e = this.explosions[i];
        e.t += dt;
        if (e.t > (e.kind === "tank" ? EXPLOSION_TANK : EXPLOSION_SPARK)) this.explosions.splice(i, 1);
      }
    },

    checkStageClear: function () {
      if (this.state !== "playing") return;
      if (this.spawnQueue.length === 0 && this.aliveEnemyCount() === 0) {
        this.state = "stageclear";
        if (this.onStageClear) this.onStageClear();
      }
    },

    update: function (dt) {
      if (this.state !== "playing") return;
      this.time += dt;
      if (this.shovelUntil > 0 && this.time >= this.shovelUntil) this.shovelUntil = 0;
      if (this.freezeUntil > 0 && this.time >= this.freezeUntil) this.freezeUntil = 0;
      this.updatePlayers(dt);
      this.updateEnemies(dt);
      this.updateBullets(dt);
      this.updatePowerups(dt);
      this.updateExplosions(dt);
      this.updateSpawning(dt);
      this.checkStageClear();
      var alive = [];
      for (var i = 0; i < this.enemies.length; i++) if (this.enemies[i].alive) alive.push(this.enemies[i]);
      this.enemies = alive;
    },

    // ---------- rendering ----------
    render: function (ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, 832, 624);
      ctx.save();
      ctx.scale(SCALE, SCALE);
      this.drawField(ctx);
      ctx.restore();
      this.drawHUD(ctx);
      this.drawBanner(ctx);
    },

    drawField: function (ctx) {
      var waterFrame = Math.floor(this.time * 2) % 2;
      for (var gy = 0; gy < GRID; gy++) {
        for (var gx = 0; gx < GRID; gx++) {
          var c = this.map[gy][gx];
          if (c === CELL.BRICK) {
            if (this.isBaseWall(gx, gy) && this.shovelUntil > 0) Sprites.draw(ctx, Sprites.STEEL, gx * 8, gy * 8, 1);
            else Sprites.draw(ctx, Sprites.BRICK, gx * 8, gy * 8, 1);
          } else if (c === CELL.STEEL) {
            Sprites.draw(ctx, Sprites.STEEL, gx * 8, gy * 8, 1);
          } else if ((c === CELL.WATER || c === CELL.ICE) && gx % 2 === 0 && gy % 2 === 0) {
            if (c === CELL.WATER) Sprites.draw(ctx, Sprites.WATER[waterFrame], gx * 8, gy * 8, 1);
            else Sprites.draw(ctx, Sprites.ICE, gx * 8, gy * 8, 1);
          }
        }
      }
      // base
      Sprites.draw(ctx, this.baseAlive ? Sprites.EAGLE : Sprites.EAGLE_DEAD, 96, 192, 1);
      // power-ups
      for (var i = 0; i < this.powerups.length; i++) {
        var pu = this.powerups[i];
        if (Math.floor(this.time * 6) % 2 === 0) Sprites.draw(ctx, Sprites.POWERUPS[pu.type], pu.x, pu.y, 1);
      }
      // tanks
      this.drawTanks(ctx);
      // bullets
      for (var b = 0; b < this.bullets.length; b++) this.drawBullet(ctx, this.bullets[b]);
      // trees (on top)
      for (var gy2 = 0; gy2 < GRID; gy2 += 2) {
        for (var gx2 = 0; gx2 < GRID; gx2 += 2) {
          if (this.map[gy2][gx2] === CELL.TREE) Sprites.draw(ctx, Sprites.TREE, gx2 * 8, gy2 * 8, 1);
        }
      }
      // explosions
      for (var e = 0; e < this.explosions.length; e++) this.drawExplosion(ctx, this.explosions[e]);
    },

    tankSet: function (key) { return Sprites.TANK_SETS[key] || Sprites.TANK_FRAMES; },

    drawTanks: function (ctx) {
      var movingFrame = Math.floor(this.time * 10) % 2;
      for (var i = 0; i < this.players.length; i++) {
        var p = this.players[i];
        if (!p.alive) continue;
        var frame = p.moved ? movingFrame : 0;
        var pkey = p.id === 0 ? "player" : "player2";
        Sprites.draw(ctx, this.tankSet(pkey)[frame][p.dir], p.x, p.y, 1, Sprites.PALETTES[pkey]);
        if ((p.shieldUntil > this.time || p.invincibleUntil > this.time) && Math.floor(this.time * 10) % 2 === 0) {
          ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1; ctx.strokeRect(p.x + 0.5, p.y + 0.5, 15, 15);
        }
      }
      for (var j = 0; j < this.enemies.length; j++) {
        var e = this.enemies[j];
        if (!e.alive) continue;
        var pal = e.palette;
        if (e.spawning) pal = Math.floor(this.time * 10) % 2 === 0 ? "bonusA" : "bonusB";
        else if (e.type === "bonus") pal = Math.floor(this.time * 8) % 2 === 0 ? "bonusA" : "bonusB";
        // The heavy reads its remaining hits through colour.
        else if (e.type === "armor") pal = "armor" + Math.max(1, Math.min(4, e.hp));
        var frame2 = e.moved ? movingFrame : 0;
        Sprites.draw(ctx, this.tankSet(e.type)[frame2][e.dir], e.x, e.y, 1, Sprites.PALETTES[pal]);
      }
    },

    drawBullet: function (ctx, b) {
      Sprites.draw(ctx, Sprites.BULLETS[b.dir], b.x, b.y, 1, b.owner === "player" ? BULLET_PAL_PLAYER : BULLET_PAL_ENEMY);
    },

    drawExplosion: function (ctx, e) {
      var tank = e.kind === "tank";
      var frames = tank ? Sprites.EXPLOSION : Sprites.SPARK;
      var dur = tank ? EXPLOSION_TANK : EXPLOSION_SPARK;
      var idx = Math.min(frames.length - 1, Math.floor((e.t / dur) * frames.length));
      var half = tank ? 8 : 4;
      Sprites.draw(ctx, frames[idx], e.cx - half, e.cy - half, 1, Sprites.EXPLOSION_PAL);
    },

    drawMiniTank: function (ctx, x, y, paletteKey) {
      Sprites.draw(ctx, Sprites.TANK_FRAMES[0][UP], x, y, 0.5, Sprites.PALETTES[paletteKey]);
    },

    drawHUD: function (ctx) {
      var px = 624;
      ctx.fillStyle = "#0a0a0a"; ctx.fillRect(px, 0, 208, 624);
      ctx.fillStyle = "#2a2a2a"; ctx.fillRect(px, 0, 2, 624);
      var gold = "#ffd23f", white = "#e8e8e8", gray = "#8a909a";
      var fx = px + 12;
      Sprites.drawText(ctx, T("hud.hiscore"), fx, 14, 2, gray);
      Sprites.drawText(ctx, String(this.hiScore), fx, 34, 2, gold);
      Sprites.drawText(ctx, T("hud.stage"), fx, 66, 2, gray);
      Sprites.drawText(ctx, String(this.stage), fx, 86, 2, white);
      Sprites.drawText(ctx, T("hud.score"), fx, 118, 2, gray);
      Sprites.drawText(ctx, String(this.score), fx, 138, 2, white);
      var py = 178;
      for (var i = 0; i < this.players.length; i++) {
        var p = this.players[i];
        Sprites.drawText(ctx, i === 0 ? T("hud.ip") : T("hud.iip"), fx, py, 2, gold);
        var lives = Math.max(0, p.lives);
        var pal = i === 0 ? "player" : "player2";
        // Beyond a couple of rows the icons would run into the next block, so
        // large counts collapse to "<icon> Xn".
        if (lives <= LIVES_ICON_MAX) {
          for (var l = 0; l < lives; l++) {
            this.drawMiniTank(ctx, px + 64 + (l % 5) * 15, py + 6 + Math.floor(l / 5) * 15, pal);
          }
        } else {
          this.drawMiniTank(ctx, px + 64, py + 6, pal);
          Sprites.drawText(ctx, "X" + lives, px + 78, py + 6, 2, white);
        }
        py += 56;
      }
      var remaining = this.spawnQueue.length + this.aliveEnemyCount();
      Sprites.drawText(ctx, "ENEMY", fx, py + 2, 2, gray);
      for (var k = 0; k < remaining; k++) {
        var col = k % 2, row = Math.floor(k / 2);
        this.drawMiniTank(ctx, px + 14 + col * 20, py + 28 + row * 14, "basic");
      }
    },

    drawBanner: function (ctx) {
      if (this.state === "playing" && this.time < 2.2) {
        var txt = "STAGE " + this.stage;
        var scale = 3, w = txt.length * 6 * scale;
        Sprites.drawText(ctx, txt, Math.round((624 - w) / 2), 280, scale, "#ffd23f");
      }
    }
  };

  window.Game = Game;
})();
