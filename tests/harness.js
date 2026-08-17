/* Shared test harness: tiny runner + sandboxed loaders for each layer. */
"use strict";

var fs = require("fs");
var vm = require("vm");
var path = require("path");
var dom = require("./dom");

var ROOT = path.join(__dirname, "..");
function src(f) { return fs.readFileSync(path.join(ROOT, f), "utf8"); }

// ---------------- runner ----------------
var results = { pass: 0, fail: 0, failures: [] };
var currentGroup = "";

function group(name) { currentGroup = name; console.log("\n\x1b[1m" + name + "\x1b[0m"); }

function test(name, fn) {
  try {
    fn();
    results.pass++;
    console.log("  \x1b[32m✓\x1b[0m " + name);
  } catch (e) {
    results.fail++;
    results.failures.push(currentGroup + " › " + name + "\n      " + e.message);
    console.log("  \x1b[31m✗\x1b[0m " + name + "\n      \x1b[31m" + e.message + "\x1b[0m");
  }
}

function fail(msg) { throw new Error(msg); }
function ok(cond, msg) { if (!cond) fail(msg || "expected truthy"); }
function eq(actual, expected, msg) {
  if (actual !== expected) fail((msg ? msg + ": " : "") + "expected " + JSON.stringify(expected) + ", got " + JSON.stringify(actual));
}
function near(actual, expected, tol, msg) {
  if (Math.abs(actual - expected) > tol) fail((msg ? msg + ": " : "") + "expected ~" + expected + " (±" + tol + "), got " + actual);
}

function summary() {
  console.log("\n" + "─".repeat(60));
  if (results.fail) {
    console.log("\x1b[31m" + results.fail + " failing\x1b[0m, \x1b[32m" + results.pass + " passing\x1b[0m\n");
    results.failures.forEach(function (f) { console.log("  \x1b[31m✗\x1b[0m " + f); });
    console.log("");
  } else {
    console.log("\x1b[32m" + results.pass + " passing\x1b[0m, 0 failing\n");
  }
  return results.fail === 0;
}

// ---------------- canvas stubs ----------------
function ctx2d() {
  var c = {
    fillStyle: "", strokeStyle: "", lineWidth: 1, imageSmoothingEnabled: true, font: "",
    calls: []
  };
  ["setTransform", "fillRect", "save", "restore", "scale", "translate", "drawImage",
   "beginPath", "arc", "fill", "stroke", "strokeRect", "clearRect", "closePath", "moveTo", "lineTo"]
    .forEach(function (m) { c[m] = function () { c.calls.push(m); }; });
  return c;
}
function attachCanvas(el) {
  el.width = el.width || 0; el.height = el.height || 0;
  el._ctx = el._ctx || ctx2d();
  el.getContext = function () { return el._ctx; };
  return el;
}

// ---------------- fake timers ----------------
function makeTimers() {
  var id = 1, timers = [], now = 0, intervals = [];
  return {
    now: function () { return now; },
    setTimeout: function (fn, ms) { var t = { id: id++, fn: fn, at: now + (ms || 0) }; timers.push(t); return t.id; },
    clearTimeout: function (i) { timers = timers.filter(function (t) { return t.id !== i; }); },
    setInterval: function (fn, ms) { var t = { id: id++, fn: fn, every: ms || 1, next: now + (ms || 1) }; intervals.push(t); return t.id; },
    clearInterval: function (i) { intervals = intervals.filter(function (t) { return t.id !== i; }); },
    intervalCount: function () { return intervals.length; },
    advance: function (ms) {
      var target = now + ms;
      while (true) {
        var due = timers.filter(function (t) { return t.at <= target; }).sort(function (a, b) { return a.at - b.at; });
        var dueI = intervals.filter(function (t) { return t.next <= target; }).sort(function (a, b) { return a.next - b.next; });
        if (!due.length && !dueI.length) break;
        if (due.length && (!dueI.length || due[0].at <= dueI[0].next)) {
          var t = due[0]; now = t.at; timers = timers.filter(function (x) { return x !== t; }); t.fn();
        } else {
          var iv = dueI[0]; now = iv.next; iv.next += iv.every; iv.fn();
        }
      }
      now = target;
    }
  };
}

// ---------------- loaders ----------------
function baseSandbox(extra) {
  var sb = {};
  sb.window = sb;
  sb.self = sb;
  sb.globalThis = sb;
  sb.Math = Math; sb.JSON = JSON; sb.Date = Date; sb.console = console;
  sb.Object = Object; sb.Array = Array; sb.String = String; sb.Number = Number;
  sb.isNaN = isNaN; sb.parseInt = parseInt; sb.parseFloat = parseFloat; sb.Error = Error;
  for (var k in extra) sb[k] = extra[k];
  vm.createContext(sb);
  return sb;
}

/* Engine only: Levels + Game, with recording stubs for its collaborators. */
function loadEngine() {
  var drawn = [];
  var sb = baseSandbox({
    SFX: {
      calls: [],
      play: function (n) { this.calls.push(n); },
      ensure: function () {}, startMusic: function () {}, stopMusic: function () {}
    },
    // Enough of the sprite module for render paths to run and be observed.
    Sprites: (function () {
      var sets = {};
      ["player", "player2", "basic", "fast", "power", "armor", "bonus"].forEach(function (k) {
        sets[k] = [[k + ":0:0", k + ":0:1", k + ":0:2", k + ":0:3"], [k + ":1:0", k + ":1:1", k + ":1:2", k + ":1:3"]];
      });
      return {
        drawn: drawn,
        TANK_FRAMES: sets.basic,
        TANK_SETS: sets,
        PALETTES: new Proxy({}, { get: function (t, k) { return { __pal: String(k) }; } }),
        EXPLOSION: ["e0", "e1", "e2", "e3"],
        SPARK: ["s0", "s1", "s2"],
        EXPLOSION_PAL: { __pal: "explosion" },
        BRICK: "brick", STEEL: "steel", WATER: ["w0", "w1"], TREE: "tree", ICE: "ice",
        EAGLE: "eagle", EAGLE_DEAD: "eagle_dead", BULLETS: ["b0", "b1", "b2", "b3"],
        POWERUPS: new Proxy({}, { get: function (t, k) { return "pu:" + String(k); } }),
        draw: function (ctx, sprite, x, y, scale, palette) {
          drawn.push({ sprite: sprite, x: x, y: y, scale: scale, palette: palette && palette.__pal });
        },
        drawText: function () {}
      };
    })(),
    T: function (k) { return k; }
  });
  vm.runInContext(src("js/levels.js"), sb, { filename: "levels.js" });
  vm.runInContext(src("js/game.js"), sb, { filename: "game.js" });
  sb._drawn = drawn;
  return sb;
}

/* The real sprite module, with a canvas stub so the atlas can be built. */
function loadSprites() {
  var sb = baseSandbox({
    document: {
      createElement: function () {
        return attachCanvas({ width: 0, height: 0 });
      }
    }
  });
  vm.runInContext(src("js/sprites.js"), sb, { filename: "sprites.js" });
  return sb.Sprites;
}

/* Fresh game already started on a blank field — handy for isolating physics. */
function blankGame(opts) {
  var sb = loadEngine();
  var g = new sb.Game();
  g.playersCount = (opts && opts.players) || 1;
  g.start({ mode: "classic", players: g.playersCount, stage: (opts && opts.stage) || 1 });
  if (!opts || opts.clear !== false) {
    for (var y = 0; y < 26; y++) for (var x = 0; x < 26; x++) g.map[y][x] = 0;
    g.enemies = [];
    if (opts && opts.noBase) g.baseAlive = false;
  }
  g._sb = sb;
  return g;
}

/* audio.js with a fake AudioContext + fake timers. */
function loadAudio() {
  var timers = makeTimers();
  var state = { created: 0, resumed: 0, contextState: "running" };
  function FakeCtx() {
    state.created++;
    var self = this;
    this.state = state.contextState;
    this.sampleRate = 44100;
    this.currentTime = 0;
    this.destination = {};
    this.resume = function () { state.resumed++; self.state = "running"; };
    this.createOscillator = function () {
      return { type: "", frequency: { setValueAtTime: function () {}, exponentialRampToValueAtTime: function () {} },
               connect: function () {}, start: function () {}, stop: function () {} };
    };
    this.createGain = function () {
      return { gain: { setValueAtTime: function () {}, exponentialRampToValueAtTime: function () {} }, connect: function () {} };
    };
    this.createBuffer = function (ch, len) { return { getChannelData: function () { return new Float32Array(len); } }; };
    this.createBufferSource = function () { return { buffer: null, connect: function () {}, start: function () {} }; };
    this.createBiquadFilter = function () { return { type: "", frequency: { value: 0 }, connect: function () {} }; };
  }
  var sb = baseSandbox({
    AudioContext: FakeCtx,
    setInterval: timers.setInterval, clearInterval: timers.clearInterval,
    setTimeout: timers.setTimeout, clearTimeout: timers.clearTimeout,
    Float32Array: Float32Array
  });
  vm.runInContext(src("js/audio.js"), sb, { filename: "audio.js" });
  sb._timers = timers;
  sb._state = state;
  return sb;
}

/* Whole app: index.html + every script, driven frame by frame. */
function loadApp(opts) {
  opts = opts || {};
  var doc = dom.createDocument(src("index.html"));
  var timers = makeTimers();
  var store = opts.localStorage || {};
  var rafQueue = [];
  var confirmAnswer = opts.confirm === undefined ? true : opts.confirm;

  // canvases
  attachCanvas(doc.getElementById("game"));
  var origCreate = doc.createElement;
  doc.createElement = function (t) {
    var e = origCreate(t);
    if (String(t).toLowerCase() === "canvas") attachCanvas(e);
    return e;
  };

  var sb = baseSandbox({
    document: doc,
    localStorage: {
      getItem: function (k) { return store[k] === undefined ? null : store[k]; },
      setItem: function (k, v) { store[k] = String(v); },
      removeItem: function (k) { delete store[k]; }
    },
    navigator: { maxTouchPoints: opts.touch ? 5 : 0, getGamepads: function () { return sb._gamepads || []; } },
    performance: { now: function () { return timers.now(); } },
    requestAnimationFrame: function (fn) { rafQueue.push(fn); return rafQueue.length; },
    cancelAnimationFrame: function () {},
    setTimeout: timers.setTimeout, clearTimeout: timers.clearTimeout,
    setInterval: timers.setInterval, clearInterval: timers.clearInterval,
    confirm: function () { return confirmAnswer; },
    alert: function () {},
    location: { protocol: "file:", href: "file:///index.html" },
    Blob: function () {}, URL: { createObjectURL: function () { return "blob:x"; }, revokeObjectURL: function () {} },
    FileReader: function () {
      var self = this;
      this.readAsText = function (file) { self.result = file._text; timers.setTimeout(function () { self.onload && self.onload(); }, 0); };
    },
    Float32Array: Float32Array
  });
  doc.defaultView = sb;

  ["js/i18n.js", "js/storage.js", "js/sprites.js", "js/levels.js", "js/audio.js", "js/game.js", "js/main.js"]
    .forEach(function (f) { vm.runInContext(src(f), sb, { filename: f }); });

  sb._doc = doc;
  sb._timers = timers;
  sb._store = store;
  sb._gamepads = [];
  sb._frame = function (ms) {
    timers.advance(ms === undefined ? 16 : ms);
    var q = rafQueue.slice(); rafQueue.length = 0;
    q.forEach(function (fn) { fn(timers.now()); });
  };
  sb._frames = function (n, ms) { for (var i = 0; i < n; i++) sb._frame(ms); };
  sb._key = function (type, code, extra) {
    var ev = dom.makeEvent(type, extra || {});
    ev.code = code;
    var h = sb._handlers && sb._handlers[type];
    if (h) h.slice().forEach(function (fn) { fn.call(sb, ev); });
    // model the browser: Enter activates the focused button unless prevented
    if (type === "keydown" && code === "Enter" && !ev.defaultPrevented &&
        doc.activeElement && doc.activeElement.tagName === "BUTTON") {
      doc.activeElement.click();
    }
    return ev;
  };
  sb._click = function (el) { doc.activeElement = el; el.click(); };
  sb._win = function (type, props) {
    var ev = dom.makeEvent(type, props || {});
    var h = sb._handlers[type];
    if (h) h.slice().forEach(function (fn) { fn.call(sb, ev); });
    return ev;
  };
  sb._docEvent = function (type, props) {
    var ev = dom.makeEvent(type, props || {});
    var h = doc._handlers[type];
    if (h) h.slice().forEach(function (fn) { fn.call(doc, ev); });
    return ev;
  };
  sb._action = function (name) {
    var all = doc.querySelectorAll('[data-action="' + name + '"]');
    if (!all.length) throw new Error("no element with data-action=" + name);
    // Several screens reuse the same action (back-menu, options, quit …).
    // Click the one on the screen that is actually showing.
    var visible = all.filter(function (el) {
      var s = el.closest(".screen");
      return !s || s.classList.contains("active");
    });
    var el = visible[0] || all[0];
    sb._click(el);
    return el;
  };
  sb._screen = function () {
    var on = doc.querySelectorAll(".screen").filter(function (s) { return s.classList.contains("active"); });
    return on.length ? on[0].attrs.id.replace("screen-", "") : null;
  };
  return sb;
}

// window-level addEventListener needs to live on the sandbox object itself
var _origBase = baseSandbox;
baseSandbox = function (extra) {
  var sb = _origBase(extra);
  sb._handlers = {};
  sb.addEventListener = function (t, fn) { (sb._handlers[t] = sb._handlers[t] || []).push(fn); };
  sb.removeEventListener = function (t, fn) {
    var h = sb._handlers[t]; if (!h) return;
    var i = h.indexOf(fn); if (i >= 0) h.splice(i, 1);
  };
  sb.dispatchEvent = function (ev) {
    var h = sb._handlers[ev.type];
    if (h) h.slice().forEach(function (fn) { fn.call(sb, ev); });
    return !ev.defaultPrevented;
  };
  return sb;
};

module.exports = {
  group: group, test: test, ok: ok, eq: eq, near: near, fail: fail, summary: summary,
  loadEngine: loadEngine, loadSprites: loadSprites, blankGame: blankGame, loadAudio: loadAudio, loadApp: loadApp,
  makeEvent: dom.makeEvent, src: src, ROOT: ROOT
};
