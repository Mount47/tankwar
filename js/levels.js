/* Battle City clone - level data + procedural generator */
(function () {
  // 13x13 char grids. Chars: . empty, B brick, S steel, W water, T tree, I ice.
  //
  // Hand-designed in the style of the NES original (not pixel-exact copies of
  // its 35 stages). Every layout is run through normalizeRows + ensureConnected
  // below, so the enemy spawns can always reach the base.
  var MAPS = [
    [ // 1  classic brick lanes
      ".............",
      ".BB.BB.BB.BB.",
      ".............",
      "B.BB.BBB.BB.B",
      "B.B.....B.B.B",
      "B.B.BBB.B.B.B",
      "B...B.B.B...B",
      "B.B.B.B.B.B.B",
      "B.B.B.B.B.B.B",
      "B.BBB.B.BBB.B",
      ".............",
      "B.B..B.B..B.B",
      "B.B..B.B..B.B"
    ],
    [ // 2  steel caps and a river
      ".............",
      ".SS.SS.SS.SS.",
      ".BB.BB.BB.BB.",
      "B..SS...SS..B",
      "B..BB...BB..B",
      "WWWW.BBB.WWWW",
      "B..BB.B.BB..B",
      "B..SS.B.SS..B",
      "BBBB.B.B.BBBB",
      "B..........B.",
      "B...BBB.....B",
      ".B..B.B..B.B.",
      "............."
    ],
    [ // 3  forest ambush
      ".............",
      ".BB.TT.TT.BB.",
      ".BB.TT.TT.BB.",
      "B..BB.T.BB..B",
      "B..TT...TT..B",
      "TTTT.BBB.TTTT",
      "B..TT.B.TT..B",
      "B..BB.B.BB..B",
      "BBBB.B.B.BBBB",
      "B..........B.",
      "B...BBB.....B",
      ".B..B.B..B.B.",
      "............."
    ],
    [ // 4  ice fields and rivers
      ".............",
      ".BB.BB.BB.BB.",
      ".II.II.II.II.",
      "B..II...II..B",
      "WWWW.BBB.WWWW",
      "B..II...II..B",
      "WWWW.BBB.WWWW",
      "B..II...II..B",
      "B..BB.B.BB..B",
      "B..........B.",
      "B...BBB.....B",
      ".B..B.B..B.B.",
      "............."
    ],
    [ // 5  steel fortress — three lanes down, brick core
      ".............",
      ".SS.BB.BB.SS.",
      ".SS.BB.BB.SS.",
      ".............",
      "S.SS.BBB.SS.S",
      "..SS.B.B.SS..",
      ".....B.B.....",
      "..SS.B.B.SS..",
      "S.SS.BBB.SS.S",
      ".............",
      ".SS.BB.BB.SS.",
      "..S.B...B.S..",
      "............."
    ],
    [ // 6  brick labyrinth
      ".............",
      ".BB.BB.BB.BB.",
      ".BB.BB.BB.BB.",
      "B.B.B.B.B.B.B",
      "B.B.B.B.B.B.B",
      "B.BBB.B.BBB.B",
      "B.....B.....B",
      "B.BBB.B.BBB.B",
      "B.B.B.B.B.B.B",
      "B.B.B.B.B.B.B",
      ".............",
      "BBBB..B..BBBB",
      "............."
    ],
    [ // 7  the keep
      ".............",
      ".BB.BB.BB.BB.",
      ".............",
      "B....BBB....B",
      "B....BBB....B",
      "B....BBB....B",
      "B....B.B....B",
      "B....B.B....B",
      "B....BBB....B",
      "B....BBB....B",
      ".............",
      "B.BB..B..BB.B",
      "............."
    ],
    [ // 8  armoured corridors
      ".............",
      ".SS.BB.BB.SS.",
      "..S.BB.BB.S..",
      ".............",
      "SS.B.SSS.B.SS",
      "...B.S.S.B...",
      "BB.B.S.S.B.BB",
      "...B.S.S.B...",
      "SS.B.SSS.B.SS",
      ".............",
      ".SS.BBBBB.SS.",
      "..S.B...B.S..",
      "............."
    ],
    [ // 9  the moat
      ".............",
      ".BB.BB.BB.BB.",
      ".WW.WW.WW.WW.",
      ".............",
      "BB.WWW.WWW.BB",
      "...W.....W...",
      "SS.W.BBB.W.SS",
      "...W.B.B.W...",
      "BB.WWW.WWW.BB",
      ".............",
      ".BB.BB.BB.BB.",
      "..B.......B..",
      "............."
    ],
    [ // 10  frozen crossroads
      ".............",
      ".II.II.II.II.",
      ".BB.BB.BB.BB.",
      "III.......III",
      ".I.SS.S.SS.I.",
      ".I.........I.",
      "BB..IIIII..BB",
      ".I.........I.",
      ".I.SS.S.SS.I.",
      "III.......III",
      ".BB.BB.BB.BB.",
      "..I.......I..",
      "............."
    ],
    [ // 11  deep forest
      ".............",
      ".TT.TT.TT.TT.",
      ".TT.BB.BB.TT.",
      "TT.........TT",
      ".T.BB.T.BB.T.",
      ".T.BB.T.BB.T.",
      "TT....T....TT",
      ".T.BB.T.BB.T.",
      ".T.BB.T.BB.T.",
      "TT.........TT",
      ".TT.BB.BB.TT.",
      "..T.......T..",
      "............."
    ],
    [ // 12  the delta
      ".............",
      ".BB.SS.SS.BB.",
      ".BB.SS.SS.BB.",
      ".............",
      "WW.BBB.BBB.WW",
      "W...........W",
      "W.SS.WWW.SS.W",
      "W...........W",
      "WW.BBB.BBB.WW",
      ".............",
      ".BB.BB.BB.BB.",
      "..B...B...B..",
      "............."
    ],
    [ // 13  chequerboard
      ".............",
      ".BS.BS.BS.BS.",
      ".SB.SB.SB.SB.",
      ".............",
      "BS.BS.BS.BS.B",
      "SB.SB.SB.SB.S",
      ".............",
      "BS.BS.BS.BS.B",
      "SB.SB.SB.SB.S",
      ".............",
      ".BS.BS.BS.BS.",
      "..B.......B..",
      "............."
    ],
    [ // 14  bunkers on ice
      ".............",
      ".SS.II.II.SS.",
      ".SS.II.II.SS.",
      ".............",
      "II.SBS.SBS.II",
      "II.B...B...II",
      "...S.III.S...",
      "II.B...B...II",
      "II.SBS.SBS.II",
      ".............",
      ".SS.BB.BB.SS.",
      "..S.B...B.S..",
      "............."
    ],
    [ // 15  the gauntlet
      ".............",
      ".BB.BB.BB.BB.",
      ".TT.SS.SS.TT.",
      ".............",
      "BBB.WWWWW.BBB",
      "....W...W....",
      "SS..W.B.W..SS",
      "....W...W....",
      "BBB.WWWWW.BBB",
      ".............",
      ".TT.BB.BB.TT.",
      "..B.......B..",
      "............."
    ],
    [ // 16  steel rain
      ".............",
      ".SS.SS.SS.SS.",
      ".BB.BB.BB.BB.",
      ".............",
      "S.S.S.S.S.S.S",
      "B.B.B.B.B.B.B",
      ".............",
      "S.S.S.S.S.S.S",
      "B.B.B.B.B.B.B",
      ".............",
      ".SS.BB.BB.SS.",
      "..S.B...B.S..",
      "............."
    ],
    [ // 17  the spiral
      ".............",
      ".BB.BB.BB.BB.",
      ".............",
      "BBBBBBBBB.BB.",
      "B.......B.BB.",
      "B.SSSSS.B....",
      "B.S...S.BBBBB",
      "B.S.B.S.....B",
      "B.SSS.SSSSS.B",
      "B...........B",
      ".BBBBBBBBBBB.",
      "..B.......B..",
      "............."
    ],
    [ // 18  archipelago
      ".............",
      ".TT.WW.WW.TT.",
      ".BB.WW.WW.BB.",
      ".............",
      "WW.TT.S.TT.WW",
      "W..BB.S.BB..W",
      ".............",
      "W..BB.S.BB..W",
      "WW.TT.S.TT.WW",
      ".............",
      ".BB.WW.WW.BB.",
      "..T.......T..",
      "............."
    ],
    [ // 19  the vault
      ".............",
      ".SS.SS.SS.SS.",
      ".SS.SS.SS.SS.",
      ".............",
      "SS.SSS.SSS.SS",
      "S...........S",
      "S.BB.SSS.BB.S",
      "S...........S",
      "SS.SSS.SSS.SS",
      ".............",
      ".SS.BBBBB.SS.",
      "..S.B...B.S..",
      "............."
    ],
    [ // 20  last stand
      ".............",
      ".SS.BB.BB.SS.",
      ".II.BB.BB.II.",
      ".............",
      "WW.SBS.SBS.WW",
      "W..I.....I..W",
      "T..I.BBB.I..T",
      "W..I.B.B.I..W",
      "WW.SBS.SBS.WW",
      ".............",
      ".TT.BBBBB.TT.",
      "..S.B...B.S..",
      "............."
    ]
  ];

  var BASE_COL = 6, BASE_ROW = 12;
  var SPAWN_COLS = [0, 6, 12];
  var PLAYER_COLS = [4, 8];
  var PLAYER_ROW = 12;

  // Tiles a tank can never clear by shooting. Brick is destructible, so a wall
  // of brick is a fair obstacle; steel and water are permanent.
  function isHardBlock(ch) { return ch === "S" || ch === "W"; }

  var SOURCES = [[0, 0], [0, 6], [0, 12], [12, 4], [12, 8]];
  var TARGET = [BASE_ROW, BASE_COL];

  // 0-1 BFS: stepping onto open ground is free, cutting through steel/water
  // costs 1. If the cheapest route costs anything, that route is carved open.
  // Stage 5 shipped with all three enemy spawns sealed behind steel, which made
  // it unwinnable; this makes that class of bug impossible, including for maps
  // built in the level editor.
  function carvePath(grid, from) {
    var N = 13, INF = 1e9;
    var dist = [], prev = [];
    for (var r = 0; r < N; r++) {
      dist.push([]); prev.push([]);
      for (var c = 0; c < N; c++) { dist[r].push(INF); prev[r].push(null); }
    }
    dist[from[0]][from[1]] = 0;
    var deque = [from];
    var DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (deque.length) {
      var cur = deque.shift();
      var r0 = cur[0], c0 = cur[1], d0 = dist[r0][c0];
      for (var k = 0; k < 4; k++) {
        var nr = r0 + DIRS[k][0], nc = c0 + DIRS[k][1];
        if (nr < 0 || nc < 0 || nr >= N || nc >= N) continue;
        var w = isHardBlock(grid[nr][nc]) ? 1 : 0;
        if (d0 + w < dist[nr][nc]) {
          dist[nr][nc] = d0 + w;
          prev[nr][nc] = [r0, c0];
          if (w === 0) deque.unshift([nr, nc]); else deque.push([nr, nc]);
        }
      }
    }
    if (dist[TARGET[0]][TARGET[1]] === 0) return 0;
    var carved = 0, node = TARGET;
    while (node) {
      if (isHardBlock(grid[node[0]][node[1]])) { grid[node[0]][node[1]] = "."; carved++; }
      node = prev[node[0]][node[1]];
    }
    return carved;
  }

  function ensureConnected(grid) {
    var carved = 0;
    for (var i = 0; i < SOURCES.length; i++) carved += carvePath(grid, SOURCES[i]);
    return carved;
  }

  function normalizeRows(rows) {
    var out = [];
    for (var r = 0; r < 13; r++) {
      var s = (rows[r] || "") + ".............";
      s = s.slice(0, 13).replace(/[^BSWTI]/g, ".");
      out.push(s.split(""));
    }
    // Enemies drop in along the top; players and the eagle own the bottom row.
    for (var r2 = 0; r2 < 2; r2++) {
      for (var c = 0; c < SPAWN_COLS.length; c++) out[r2][SPAWN_COLS[c]] = ".";
    }
    out[12][4] = "."; out[12][8] = "."; out[12][6] = ".";
    ensureConnected(out);
    var result = [];
    for (var r3 = 0; r3 < 13; r3++) result.push(out[r3].join(""));
    return result;
  }

  function setChar(s, i, ch) { return s.slice(0, i) + ch + s.slice(i + 1); }

  function makeRand(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Beyond the hand-made set, stages are generated. Symmetric so they read as
  // designed rather than as noise, and always mirrored left/right like the
  // originals.
  function generateLevel(stage) {
    var rand = makeRand(stage * 7919 + 13);
    var rows = [];
    for (var r = 0; r < 13; r++) rows.push(".............");

    var clusters = 5 + Math.min(7, Math.floor(stage / 3));
    for (var i = 0; i < clusters; i++) {
      var cw = 1 + Math.floor(rand() * 3);
      var ch = 1 + Math.floor(rand() * 3);
      var cx = Math.floor(rand() * 6);          // left half only, then mirror
      var cy = 1 + Math.floor(rand() * 11);
      var type = pickTile(stage, rand);
      for (var y = cy; y < cy + ch && y < 13; y++) {
        for (var x = cx; x < cx + cw && x < 6; x++) {
          rows[y] = setChar(rows[y], x, type);
          rows[y] = setChar(rows[y], 12 - x, type);
        }
      }
    }
    // A centre feature so the middle lane is not always empty.
    var featureRow = 4 + Math.floor(rand() * 5);
    var feature = pickTile(stage, rand);
    for (var f = 0; f < 3; f++) {
      var fr = featureRow + f;
      if (fr < 12) rows[fr] = setChar(rows[fr], 6, f === 1 ? "." : feature);
    }
    return normalizeRows(rows);
  }

  function pickTile(stage, rand) {
    var r = rand();
    if (r < 0.34) return "B";
    if (r < 0.46 + Math.min(0.2, stage * 0.015)) return "S";
    if (r < 0.6) return "T";
    if (r < 0.68) return "W";
    if (r < 0.76) return "I";
    return "B";
  }

  // When a custom map is being played, every stage load resolves to it.
  // An explicit override beats monkey-patching getMap from the outside, which
  // left the game one stray call away from loading a built-in stage instead.
  var override = null;
  function setOverride(rows) { override = rows ? normalizeRows(rows) : null; }
  function getOverride() { return override; }

  function getMap(stage) {
    if (override) return override.slice();
    var idx = stage - 1;
    if (idx < MAPS.length) return normalizeRows(MAPS[idx]);
    return generateLevel(stage);
  }

  function makeEnemyQueue(stage) {
    var q = [];
    for (var i = 0; i < 20; i++) q.push(pickType(stage, i));
    return q;
  }
  function pickType(stage, i) {
    if (i < 3) return "basic";
    if (stage >= 5 && Math.random() < 0.06) return "bonus";
    var basicW = Math.max(0.15, 0.62 - stage * 0.04);
    var fastW = stage >= 2 ? 0.2 : 0;
    var powerW = stage >= 3 ? 0.15 : 0;
    var armorW = stage >= 4 ? 0.12 : 0;
    var sum = basicW + fastW + powerW + armorW;
    var rr = Math.random() * sum;
    if ((rr -= basicW) < 0) return "basic";
    if ((rr -= fastW) < 0) return "fast";
    if ((rr -= powerW) < 0) return "power";
    return "armor";
  }

  window.Levels = {
    BASE_COL: BASE_COL,
    BASE_ROW: BASE_ROW,
    SPAWN_COLS: SPAWN_COLS,
    PLAYER_COLS: PLAYER_COLS,
    PLAYER_ROW: PLAYER_ROW,
    HAND_MADE_COUNT: MAPS.length,
    getMap: getMap,
    setOverride: setOverride,
    getOverride: getOverride,
    normalizeRows: normalizeRows,
    ensureConnected: ensureConnected,
    makeEnemyQueue: makeEnemyQueue
  };
})();
