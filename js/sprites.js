/* Battle City clone - pixel sprites, palettes, bitmap font, atlas */
(function () {
  // Global color table (chars used by tile / bullet / eagle / power-up sprites)
  var COLORS = {
    "R": "#c06028", "r": "#7a3812", "L": "#e89050",   // brick
    "S": "#b8bcc4", "s": "#70747c", "x": "#eef0f4",   // steel
    "w": "#7ca0f0", "b": "#3a5ad0",                   // water light / dark
    "G": "#3c8c2c", "g": "#1c5214", "H": "#6cc04c",   // tree
    "I": "#c4dcf2", "i": "#8ab4d0",                   // ice
    "E": "#e0b23c", "e": "#8a6d14", "K": "#101010",   // gold / dark
    "F": "#c04030", "W": "#f0f0f0",                   // red / white
    "P": "#ffffff", "p": "#e0e0e0",                   // bullets
    "B": "#ffd23f"                                    // accent gold
  };

  // ---- tank body sprite (facing UP), 16x16, chars: m body, h highlight, o outline, t/u treads
  var TANK_BASE = [
    ".......mm.......",
    ".......mm.......",
    ".......mm.......",
    "tt.mmmmmmmmmm.tt",
    "uuommmmmmmmmmouu",
    "ttommhhhhhhmmott",
    "uuommhhhhhhmmouu",
    "ttommhhhhhhmmott",
    "uuommhhhhhhmmouu",
    "ttommmmmmmmmmott",
    "uuommmmmmmmmmouu",
    "ttommmmmmmmmmott",
    "uu.mmmmmmmmmm.uu",
    "tt..mmmmmmmm..tt",
    "................",
    "................"
  ];

  function rotateCW(s) {
    var N = s.length, out = [];
    for (var r = 0; r < N; r++) {
      var line = "";
      for (var c = 0; c < N; c++) line += s[N - 1 - c][r];
      out.push(line);
    }
    return out;
  }
  function shiftTreads(s, off) {
    var N = s.length;
    var grid = [];
    for (var r = 0; r < N; r++) grid.push(s[r].split(""));
    var cols = [0, 1, 14, 15];
    for (var ci = 0; ci < cols.length; ci++) {
      var c = cols[ci], col = [];
      for (var r = 0; r < N; r++) col.push(grid[r][c]);
      var rot = col.slice(N - off).concat(col.slice(0, N - off));
      for (var r = 0; r < N; r++) grid[r][c] = rot[r];
    }
    var out = [];
    for (var r = 0; r < N; r++) out.push(grid[r].join(""));
    return out;
  }
  function dirs(base) {
    var right = rotateCW(base);
    var down = rotateCW(right);
    var left = rotateCW(down);
    return [base, right, down, left];
  }

  // Each enemy class gets its own silhouette so strength reads at a glance
  // rather than only through colour: light scout, long-barrelled sprinter,
  // twin-barrelled gun tank, and a plated heavy.
  var TANK_FAST = [
    ".......mm.......",
    ".......mm.......",
    ".......mm.......",
    ".......mm.......",
    "tt..mmmmmmmm..tt",
    "uu.mmmmmmmmmm.uu",
    "ttommhhhhhhmmott",
    "uuommhhhhhhmmouu",
    "ttommhhhhhhmmott",
    "uuommmmmmmmmmouu",
    "ttommmmmmmmmmott",
    "uu.mmmmmmmmmm.uu",
    "tt..mmmmmmmm..tt",
    "................",
    "................",
    "................"
  ];
  var TANK_POWER = [
    "......m..m......",
    "......m..m......",
    "......mmmm......",
    "tt.mmmmmmmmmm.tt",
    "uuommmmmmmmmmouu",
    "ttommhhhhhhmmott",
    "uuomhhhhhhhhmouu",
    "ttomhhhhhhhhmott",
    "uuommhhhhhhmmouu",
    "ttommmmmmmmmmott",
    "uuommmmmmmmmmouu",
    "ttommmmmmmmmmott",
    "uu.mmmmmmmmmm.uu",
    "tt..mmmmmmmm..tt",
    "................",
    "................"
  ];
  var TANK_ARMOR = [
    ".......mm.......",
    ".......mm.......",
    "tt.mmmmmmmmmm.tt",
    "ttommmmmmmmmmott",
    "uuohhmmmmmmhhouu",
    "ttohhmhhhhmhhott",
    "uuohhmhhhhmhhouu",
    "ttohhmhhhhmhhott",
    "uuohhmhhhhmhhouu",
    "ttohhmmmmmmhhott",
    "uuommmmmmmmmmouu",
    "ttommmmmmmmmmott",
    "uuommmmmmmmmmouu",
    "tt.mmmmmmmmmm.tt",
    "................",
    "................"
  ];

  function tankFrames(base) { return [dirs(base), dirs(shiftTreads(base, 1))]; }

  var TANK_FRAMES = tankFrames(TANK_BASE); // [frame][dir]
  var TANK_SETS = {
    player: TANK_FRAMES,
    basic: TANK_FRAMES,
    bonus: TANK_FRAMES,
    fast: tankFrames(TANK_FAST),
    power: tankFrames(TANK_POWER),
    armor: tankFrames(TANK_ARMOR)
  };

  var PALETTES = {
    player: { m: "#e0b23c", h: "#ffe08a", o: "#7a5a10", t: "#4a3608", u: "#6a4e12" },
    player2:{ m: "#4f9e4f", h: "#8fe08f", o: "#275a27", t: "#142e14", u: "#1e441e" },
    basic:  { m: "#c8ccd2", h: "#eef2f6", o: "#5c6068", t: "#2a2c30", u: "#464a50" },
    fast:   { m: "#d8d4c0", h: "#f4f0dc", o: "#6a6650", t: "#3a3626", u: "#524c38" },
    power:  { m: "#c8503c", h: "#f08068", o: "#642418", t: "#34120c", u: "#4c1c14" },
    // The heavy shows its remaining hits through colour, like the original.
    armor4: { m: "#4f9e4f", h: "#7cc87c", o: "#275a27", t: "#142e14", u: "#1e441e" },
    armor3: { m: "#c8b83c", h: "#f0e480", o: "#645818", t: "#342c0c", u: "#4c4414" },
    armor2: { m: "#c87c30", h: "#f0b070", o: "#643c14", t: "#341e0a", u: "#4c2c10" },
    armor1: { m: "#a8a8b0", h: "#dcdce4", o: "#4c4c54", t: "#242428", u: "#3a3a40" },
    armor:  { m: "#4f9e4f", h: "#7cc87c", o: "#275a27", t: "#142e14", u: "#1e441e" },
    bonusA: { m: "#c8503c", h: "#f0c060", o: "#642418", t: "#34120c", u: "#4c1c14" },
    bonusB: { m: "#e8e8e8", h: "#ffffff", o: "#808080", t: "#404040", u: "#606060" }
  };

  // ---- tiles (8x8 quarter for brick / steel; 16x16 for water / tree / ice)
  var BRICK = [
    "RRRRRRRR",
    "RRRRrrRR",
    "RRRRrrRR",
    "rrrrrrrr",
    "RRRRRRRR",
    "rrRRRRRR",
    "rrRRRRRR",
    "rrrrrrrr"
  ];
  var STEEL = [
    "SSSSSSSS",
    "SxssssxS",
    "SssssssS",
    "SssssssS",
    "SssssssS",
    "SssssssS",
    "SxssssxS",
    "SSSSSSSS"
  ];
  function makeWater(offset) {
    var rows = [];
    for (var r = 0; r < 16; r++) {
      var band = Math.floor((r + offset) / 2) % 2;
      rows.push(band === 0 ? "wwwwwwwwwwwwwwww" : "bbbbbbbbbbbbbbbb");
    }
    return rows;
  }
  var WATER = [makeWater(0), makeWater(2)];
  var TREE = [
    ".....GGGGGG.....",
    "...GGGGggGGGG...",
    "..GGggGGGGggGG..",
    "..GggGGGGGGggG..",
    ".GGggGGGGGGggGG.",
    ".GGgGGGllGGGgGG.",
    ".GGgGGllllGGgGG.",
    "GGggGGllllGGggGG",
    "GGggGGllllGGggGG",
    ".GGgGGllllGGgGG.",
    ".GGgGGGllGGGgGG.",
    ".GGggGGGGGGggGG.",
    "..GggGGGGGGggG..",
    "..GGggGGGGggGG..",
    "...GGGGggGGGG...",
    ".....GGGGGG....."
  ];
  var ICE = [
    "iiiiiiiiiiiiiiii",
    "iIIIIIIIIIIIIIIi",
    "iIIIIIIIIIIIIIIi",
    "iIIIIIIIIIIIIIIi",
    "iIIIWWIIIIIIIIIi",
    "iIIIWWIIIIIIIIIi",
    "iIIIIIIIIIIIIIIi",
    "iIIIIIIIIIIIIIIi",
    "iIIIIIIIIIIIIIIi",
    "iIIIIIIIIIIIIIIi",
    "iIIIIIIIIIIIIIIi",
    "iIIIIIIIIIIIIIIi",
    "iIIIIIIIIIIIIIIi",
    "iIIIIIIIIIIIIIIi",
    "iIIIIIIIIIIIIIIi",
    "iiiiiiiiiiiiiiii"
  ];

  // ---- eagle (base)
  var EAGLE = [
    "KKKKKKKKKKKKKKKK",
    "KKKKEKKKKKKEKKKK",
    "KKKKEKKKKKKEKKKK",
    "KKEEKKEEEEKKEEKK",
    "KKEKEKEEEEKEKEKK",
    "KKKEKKEEEEKKEKKK",
    "KKKKEKEEEEKEKKKK",
    "KKKKKEEEEEEKKKKK",
    "KKKKKEEEEEEKKKKK",
    "KKKKKKEEEEKKKKKK",
    "KKKKKKKEEKKKKKKK",
    "KKKKKKKFFKKKKKKK",
    "KKKKKKKFFKKKKKKK",
    "KKKKKKKFFKKKKKKK",
    "KKKKKKKFFKKKKKKK",
    "KKKKKKKKKKKKKKKK"
  ];
  var EAGLE_DEAD = [
    "KKKKKKKKKKKKKKKK",
    "KKKKSKKKKKKSKKKK",
    "KKKKKSKKKKSKKKKK",
    "KKKKKKSSSSKKKKKK",
    "KKKKKSSSSSSKKKKK",
    "KKKKSSKKKKSSKKKK",
    "KKKKSKKKKKKSKKKK",
    "KKKKKKKKKKKKKKKK",
    "KKKKKKKKKKKKKKKK",
    "KKKKKKKKKKKKKKKK",
    "KKKKKKKKKKKKKKKK",
    "KKKKKKKKKKKKKKKK",
    "KKKKKKKKKKKKKKKK",
    "KKKKKKKKKKKKKKKK",
    "KKKKKKKKKKKKKKKK",
    "KKKKKKKKKKKKKKKK"
  ];

  // ---- bullet (up), 8x8. Rotations are built once, not per frame.
  var BULLET = [
    "........",
    "...PP...",
    "...PP...",
    "...PP...",
    "...PP...",
    "...PP...",
    "...PP...",
    "........"
  ];
  var BULLETS = dirs(BULLET);

  // ---- explosions
  // Sprite-based and deliberately compact: the old version was a pair of
  // filled circles up to 32px across, which read as a blob. These top out at
  // ~14px for a tank kill and 8px for a wall hit, with proper FC-style
  // starburst frames. Chars: w core, y flame, o edge, r embers.
  var EXPLOSION_PAL = { w: "#fffbe8", y: "#ffd23f", o: "#ff8c1a", r: "#d83018" };

  var EXPLOSION = [
    [
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "......oyyo......",
      "......ywwy......",
      "......ywwy......",
      "......oyyo......",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................"
    ],
    [
      "................",
      "................",
      "................",
      "................",
      ".......oo.......",
      "....o.oyyo.o....",
      "....oyywwyyo....",
      "..ooywwwwwwyoo..",
      "..ooywwwwwwyoo..",
      "....oyywwyyo....",
      "....o.oyyo.o....",
      ".......oo.......",
      "................",
      "................",
      "................",
      "................"
    ],
    [
      "................",
      "................",
      ".......oo.......",
      "...o..oyyo..o...",
      "....ooyyyyoo....",
      "..o.oyywwyyo.o..",
      "...oyywwwwyyo...",
      ".ooyywwwwwwyyoo.",
      ".ooyywwwwwwyyoo.",
      "...oyywwwwyyo...",
      "..o.oyywwyyo.o..",
      "....ooyyyyoo....",
      "...o..oyyo..o...",
      ".......oo.......",
      "................",
      "................"
    ],
    [
      "................",
      "................",
      ".......rr.......",
      "...r..r..r..r...",
      "....rroooorr....",
      "..r.roo..oor.r..",
      "...roo....oor...",
      ".rroo......oorr.",
      ".rroo......oorr.",
      "...roo....oor...",
      "..r.roo..oor.r..",
      "....rroooorr....",
      "...r..r..r..r...",
      ".......rr.......",
      "................",
      "................"
    ]
  ];

  var SPARK = [
    [
      "........",
      "........",
      "...oo...",
      "..oyyo..",
      "..oyyo..",
      "...oo...",
      "........",
      "........"
    ],
    [
      "...oo...",
      "..oyyo..",
      ".oywwyo.",
      "oywwwwyo",
      "oywwwwyo",
      ".oywwyo.",
      "..oyyo..",
      "...oo..."
    ],
    [
      "...rr...",
      "..r..r..",
      ".r.oo.r.",
      "..oyyo..",
      "..oyyo..",
      ".r.oo.r.",
      "..r..r..",
      "...rr..."
    ]
  ];

  // ---- power-ups, 16x16
  var POWERUPS = {
    star: [
      ".......EE.......",
      ".......EE.......",
      "......EEEE......",
      "......EEEE......",
      "..EEEEEEEEEEEE..",
      ".EEEEEEEEEEEEEE.",
      "EEEEEEEEEEEEEEEE",
      "EEEEEEWWEEEEEEEE",
      "EEEEEEWWEEEEEEEE",
      ".EEEEEEEEEEEEEE.",
      "..EEEEEEEEEEEE..",
      "...EEEEEEEEEE...",
      "....EEEEEEEE....",
      ".....EEEEEE.....",
      "......EEEE......",
      ".......EE......."
    ],
    grenade: [
      "......FF........",
      ".....FFFF.......",
      "......FF........",
      ".....KKKK.......",
      "....KKKKKK......",
      "...KKKKKKKK.....",
      "...KKKKKKKK.....",
      "..KKKKKKKKKK....",
      "..KKWWKKKKKK....",
      "..KKKKKKKKKK....",
      "..KKKKKKKKKK....",
      "...KKKKKKKK.....",
      "...KKKKKKKK.....",
      "....KKKKKK......",
      "....KKKKKK......",
      "................"
    ],
    tank: TANK_BASE,
    shovel: [
      ".......SS.......",
      ".......SS.......",
      ".......SS.......",
      ".......SS.......",
      ".......SS.......",
      ".......SS.......",
      ".......SS.......",
      "......SSSS......",
      "......SSSS......",
      ".....SSSSSS.....",
      "....SSSSSSSS....",
      "...SSSSSSSSSS...",
      "..SSSSSSSSSSSS..",
      ".SSSSSSSSSSSSSS.",
      "................",
      "................"
    ],
    shield: [
      "....SSSSSSSS....",
      "...SSSSSSSSSS...",
      "..SSSSSSSSSSSS..",
      "..SSWWSSSSSSSS..",
      "..SSWWSSSSSSSS..",
      "..SSSSSSSSSSSS..",
      "..SSSSSSSSSSSS..",
      "...SSSSSSSSSS...",
      "....SSSSSSSS....",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................"
    ],
    timer: [
      "....KKKKKKKK....",
      "...KKKKKKKKKK...",
      "..KKKKKKKKKKKK..",
      "..KKWWKKKKKKKK..",
      "..KKWWKKKKKKKK..",
      "..KKWWKKKKKKKK..",
      "..KKWWKKKKKKKK..",
      "..KKKKKKKKKKKK..",
      "..KKKKKKKKKKKK..",
      "..KKKKKKKKKKKK..",
      "...KKKKKKKKKK...",
      "....KKKKKKKK....",
      "................",
      "................",
      "................",
      "................"
    ]
  };

  // ---- bitmap font 5x7
  var FONT = {
    "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
    "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
    "2": [".###.", "#...#", "....#", "..##.", ".#...", "#....", "#####"],
    "3": ["#####", "...#.", "..#..", "...#.", "....#", "#...#", ".###."],
    "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
    "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
    "6": ["..##.", ".#...", "#....", "####.", "#...#", "#...#", ".###."],
    "7": ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
    "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
    "9": [".###.", "#...#", "#...#", ".####", "....#", "...#.", ".##.."],
    "A": [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
    "B": ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
    "C": [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."],
    "D": ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
    "E": ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
    "F": ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
    "G": [".###.", "#...#", "#....", "#.###", "#...#", "#...#", ".####"],
    "H": ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
    "I": [".###.", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
    "J": ["....#", "....#", "....#", "....#", "#...#", "#...#", ".###."],
    "K": ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
    "L": ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
    "M": ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
    "N": ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
    "O": [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
    "P": ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
    "Q": [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
    "R": ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
    "S": [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
    "T": ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
    "U": ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
    "V": ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
    "W": ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
    "X": ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
    "Y": ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
    "Z": ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
    ":": [".....", "..#..", ".....", "..#..", ".....", ".....", "....."],
    "-": [".....", ".....", ".....", ".###.", ".....", ".....", "....."],
    ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
    "!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
    "/": ["....#", "...#.", "...#.", "..#..", ".#...", ".#...", "#...."],
    " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."]
  };

  // ---- atlas cache + draw helpers
  // Sprites and palettes are stable objects, so tag each one with an id once
  // and build the cache key from those. Re-joining the pixel rows and
  // stringifying the palette on every draw was costing hundreds of string
  // allocations per frame.
  var cache = {};
  var nextId = 1;
  function idOf(obj) {
    if (!obj.__sid) {
      try { Object.defineProperty(obj, "__sid", { value: nextId++ }); }
      catch (e) { obj.__sid = nextId++; }
    }
    return obj.__sid;
  }
  function spriteCanvas(sprite, palette) {
    var key = idOf(sprite) + ":" + (palette ? idOf(palette) : 0);
    if (cache[key]) return cache[key];
    var w = sprite[0].length, h = sprite.length;
    var cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    var c2 = cv.getContext("2d");
    for (var r = 0; r < h; r++) {
      var row = sprite[r];
      for (var c = 0; c < w; c++) {
        var ch = row[c];
        if (ch === ".") continue;
        var col = palette ? (palette[ch] || COLORS[ch]) : COLORS[ch];
        if (!col) continue;
        c2.fillStyle = col;
        c2.fillRect(c, r, 1, 1);
      }
    }
    cache[key] = cv;
    return cv;
  }
  function draw(ctx, sprite, x, y, scale, palette) {
    var cv = spriteCanvas(sprite, palette);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cv, Math.round(x), Math.round(y), cv.width * scale, cv.height * scale);
  }
  function drawText(ctx, text, x, y, scale, color) {
    var s = String(text).toUpperCase();
    ctx.fillStyle = color;
    for (var i = 0; i < s.length; i++) {
      var g = FONT[s[i]] || FONT[" "];
      for (var r = 0; r < 7; r++) {
        for (var c = 0; c < 5; c++) {
          if (g[r][c] === "#") {
            ctx.fillRect(Math.round(x + i * 6 * scale + c * scale), Math.round(y + r * scale), scale, scale);
          }
        }
      }
    }
  }

  window.Sprites = {
    COLORS: COLORS,
    TANK_FRAMES: TANK_FRAMES,
    TANK_SETS: TANK_SETS,
    PALETTES: PALETTES,
    EXPLOSION: EXPLOSION,
    SPARK: SPARK,
    EXPLOSION_PAL: EXPLOSION_PAL,
    BRICK: BRICK,
    STEEL: STEEL,
    WATER: WATER,
    TREE: TREE,
    ICE: ICE,
    EAGLE: EAGLE,
    EAGLE_DEAD: EAGLE_DEAD,
    BULLET: BULLET,
    BULLETS: BULLETS,
    POWERUPS: POWERUPS,
    FONT: FONT,
    draw: draw,
    drawText: drawText
  };
})();