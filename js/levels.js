/* Battle City clone - level data + procedural generator */
(function () {
  // 13x13 char grids. Chars: . empty, B brick, S steel, W water, T tree, I ice.
  var MAPS = [
    [ // 1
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
    [ // 2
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
    [ // 3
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
    [ // 4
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
    [ // 5
      ".............",
      ".SS.SS.SS.SS.",
      ".SS.SS.SS.SS.",
      "S..SS.S.SS..S",
      "S..BB.B.BB..S",
      "SSSS.BBB.SSSS",
      "S..BB.B.BB..S",
      "S..SS.S.SS..S",
      "SSSS.B.B.SSSS",
      "S..........S.",
      "S...SSS.....S",
      ".S..S.S..S.S.",
      "............."
    ],
    [ // 6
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
    [ // 7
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
    [ // 8
      ".............",
      ".SS.SS.SS.SS.",
      ".SS.SS.SS.SS.",
      "S.SS.SSS.SS.S",
      "S.SS.BBB.SS.S",
      "SSSS.BBB.SSSS",
      "S.SS.BBB.SS.S",
      "S.SS.SSS.SS.S",
      "SSSS.B.B.SSSS",
      "S.SS.....SS.S",
      "S.SSS.SSS.S.S",
      ".S..S.S..S.S.",
      "............."
    ]
  ];

  var BASE_COL = 6, BASE_ROW = 12;
  var SPAWN_COLS = [0, 6, 12];
  var PLAYER_COLS = [4, 8];
  var PLAYER_ROW = 12;

  function normalizeRows(rows) {
    var out = [];
    for (var r = 0; r < 13; r++) {
      var s = (rows[r] || "") + ".............";
      out.push(s.slice(0, 13).split(""));
    }
    for (var r = 0; r < 2; r++) {
      for (var c = 0; c < SPAWN_COLS.length; c++) out[r][SPAWN_COLS[c]] = ".";
    }
    out[12][4] = "."; out[12][8] = "."; out[12][6] = ".";
    var result = [];
    for (var r = 0; r < 13; r++) result.push(out[r].join(""));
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

  function generateLevel(stage) {
    var rand = makeRand(stage * 7919 + 13);
    var rows = [];
    for (var r = 0; r < 13; r++) rows.push(".............");
    var clusters = 6 + Math.min(6, Math.floor(stage / 2));
    for (var i = 0; i < clusters; i++) {
      var cw = 1 + Math.floor(rand() * 3);
      var ch = 1 + Math.floor(rand() * 3);
      var cx = Math.floor(rand() * 13);
      var cy = Math.floor(rand() * 13);
      var type = pickTile(stage, rand);
      for (var y = cy; y < cy + ch && y < 13; y++) {
        for (var x = cx; x < cx + cw && x < 13; x++) {
          if (x >= 0 && y >= 0) rows[y] = setChar(rows[y], x, type);
        }
      }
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
    makeEnemyQueue: makeEnemyQueue
  };
})();