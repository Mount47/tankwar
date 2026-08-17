/* App tests — js/main.js + js/storage.js wiring, driven through a fake DOM. */
"use strict";
var H = require("./harness");
var group = H.group, test = H.test, ok = H.ok, eq = H.eq;

var NS = "battlecity:";
function withStore(obj) {
  var s = {};
  for (var k in obj) s[NS + k] = JSON.stringify(obj[k]);
  return s;
}
function api(sb) {
  ok(sb.TankWar, "main.js must expose window.TankWar for debugging/tests");
  return sb.TankWar;
}

// ────────────────────────────────────────────────────────────────
group("App · hi-score");

test("hi-score is read from storage at boot", function () {
  var sb = H.loadApp({ localStorage: withStore({ highscores: [{ score: 24500, stage: 7, date: 1 }] }) });
  eq(api(sb).game.hiScore, 24500);
});

test("starting a new game from the menu keeps the hi-score", function () {
  var sb = H.loadApp({ localStorage: withStore({ highscores: [{ score: 24500, stage: 7, date: 1 }] }) });
  sb._action("start1p");
  eq(api(sb).game.hiScore, 24500);
});

test("hi-score survives a game over and the next game", function () {
  var sb = H.loadApp();
  sb._action("start1p");
  var g = api(sb).game;
  g.addScore(1200);
  g.destroyBase();
  sb._action("restart");
  eq(api(sb).game.hiScore, 1200);
});

// ────────────────────────────────────────────────────────────────
group("App · input");

test("losing window focus pauses a running game", function () {
  var sb = H.loadApp();
  sb._action("start1p");
  eq(api(sb).appState(), "playing");
  sb._win("blur");
  eq(api(sb).appState(), "paused");
});

test("held keys are released on blur, so the tank does not drive off alone", function () {
  var sb = H.loadApp();
  sb._action("start1p");
  var p = api(sb).game.players[0];
  sb._key("keydown", "ArrowLeft");
  sb._frames(10);
  ok(p.x < 64, "was moving before focus loss");
  sb._win("blur");
  sb._action("resume");
  var x0 = p.x;
  sb._frames(30);
  eq(p.x, x0, "tank must not keep moving after focus returns");
});

test("keyup still works normally", function () {
  var sb = H.loadApp();
  sb._action("start1p");
  var p = api(sb).game.players[0];
  sb._key("keydown", "ArrowLeft");
  sb._frames(10);
  ok(p.x < 64, "moved while held (x=" + p.x + ")");
  sb._key("keyup", "ArrowLeft");
  var x0 = p.x;
  sb._frames(20);
  eq(p.x, x0, "stopped on release");
});

test("Enter on the menu starts a game without re-firing the focused button", function () {
  var sb = H.loadApp();
  sb._action("credits");
  sb._action("back-menu");
  eq(sb._screen(), "menu");
  sb._key("keydown", "Enter");
  eq(sb._screen(), null, "game should be running with no overlay");
  eq(api(sb).appState(), "playing");
});

test("a keydown without e.code does not throw", function () {
  var sb = H.loadApp();
  var ev = H.makeEvent("keydown", {});
  var handlers = sb._handlers["keydown"] || [];
  handlers.forEach(function (fn) { fn.call(sb, ev); });
  ok(true);
});

// ────────────────────────────────────────────────────────────────
group("App · toast");

test("the toast lives outside the screen overlays so it shows everywhere", function () {
  var sb = H.loadApp();
  var el = sb._doc.getElementById("toast");
  ok(el, "#toast element exists");
  ok(!el.closest(".screen"), "#toast must not be nested inside a .screen");
});

test("saving in the editor reports back", function () {
  var sb = H.loadApp();
  sb._action("construction");
  sb._action("editor-save");
  var el = sb._doc.getElementById("toast");
  ok(el.textContent.length > 0, "toast shows a message");
});

// ────────────────────────────────────────────────────────────────
group("App · saves");

test("classic progress is written on save & quit", function () {
  var sb = H.loadApp();
  sb._action("start1p");
  sb._key("keydown", "KeyP");
  sb._action("savequit");
  var raw = sb._store[NS + "progress"];
  ok(raw, "progress saved");
  eq(JSON.parse(raw).mode, "classic");
});

test("playing a custom map never writes a progress entry", function () {
  var sb = H.loadApp();
  sb._action("construction");
  sb._action("editor-play");
  sb._key("keydown", "KeyP");
  sb._action("savequit");
  eq(sb._store[NS + "progress"], undefined, "custom runs must not pollute Continue");
});

test("continue restores lives verbatim", function () {
  var sb = H.loadApp({
    localStorage: withStore({ progress: { version: 1, mode: "classic", players: 2, stage: 3, score: 900, hiScore: 900, lives: [2, 1] } })
  });
  sb._action("continue");
  var g = api(sb).game;
  eq(g.players[0].lives, 2);
  eq(g.players[1].lives, 1);
  eq(g.stage, 3);
});

test("a zero-life entry is not silently turned back into three", function () {
  var sb = H.loadApp({
    localStorage: withStore({ progress: { version: 1, mode: "classic", players: 2, stage: 2, score: 0, hiScore: 0, lives: [3, 0] } })
  });
  sb._action("continue");
  var g = api(sb).game;
  eq(g.players[1].lives, 0);
  eq(g.players[1].alive, false, "and that player is not on the field");
});

// ────────────────────────────────────────────────────────────────
group("App · stage flow");

test("next stage carries lives and the star upgrade", function () {
  var sb = H.loadApp();
  sb._action("start1p");
  var g = api(sb).game;
  g.players[0].lives = 2;
  g.players[0].upgrade = 2;
  g.spawnQueue = []; g.enemies = [];
  sb._frames(2);
  eq(sb._screen(), "stageclear");
  sb._action("nextstage");
  var g2 = api(sb).game;
  eq(g2.stage, 2);
  eq(g2.players[0].lives, 2, "lives carried");
  eq(g2.players[0].upgrade, 2, "upgrade carried");
});

test("a player out of lives does not come back next stage", function () {
  var sb = H.loadApp();
  sb._action("start2p");
  var g = api(sb).game;
  g.players[1].lives = 0; g.players[1].alive = false;
  g.spawnQueue = []; g.enemies = [];
  sb._frames(2);
  sb._action("nextstage");
  var g2 = api(sb).game;
  eq(g2.players[1].lives, 0);
  eq(g2.players[1].alive, false);
  eq(g2.players[0].alive, true, "1P still playing");
});

// ────────────────────────────────────────────────────────────────
group("App · custom levels");

test("saved custom levels are listed, replayable and removable", function () {
  var sb = H.loadApp();
  sb._action("construction");
  sb._action("editor-save");
  sb._action("editor-save");
  var list = sb._doc.getElementById("custom-levels");
  ok(list, "#custom-levels list exists");
  eq(list.querySelectorAll("[data-custom-play]").length, 2, "two saved levels listed");

  sb._click(list.querySelectorAll("[data-custom-del]")[0]);
  eq(sb._doc.getElementById("custom-levels").querySelectorAll("[data-custom-play]").length, 1, "one deleted");

  sb._click(sb._doc.getElementById("custom-levels").querySelectorAll("[data-custom-play]")[0]);
  eq(sb._screen(), null, "custom level launched");
  eq(api(sb).game.mode, "custom");
});

// ────────────────────────────────────────────────────────────────
group("App · untrusted save data");

test("high-score list renders injected markup as text, not elements", function () {
  var evil = '<img src=x onerror="globalThis.PWNED=1">';
  var sb = H.loadApp({ localStorage: withStore({ highscores: [{ score: evil, stage: evil, date: 1 }] }) });
  sb._action("highscores");
  var list = sb._doc.getElementById("highscores-list");
  eq(list.querySelectorAll("img").length, 0, "no element was injected");
  ok(list.textContent.indexOf("onerror") < 0, "no raw payload reached the DOM");
  eq(sb.PWNED, undefined);
});

test("the storage layer coerces junk score fields to numbers", function () {
  var sb = H.loadApp({ localStorage: withStore({ highscores: [{ score: "<img>", stage: {}, date: "x" }] }) });
  var hs = sb.Storage.getHighScores();
  eq(typeof hs[0].score, "number");
  eq(typeof hs[0].stage, "number");
  eq(typeof hs[0].date, "number");
});

test("import rejects malformed saves", function () {
  var sb = H.loadApp();
  var err = null, done = false;
  sb.Storage.importSave({ _text: "{not json" }, function (e) { err = e; done = true; });
  sb._timers.advance(10);
  ok(done && err, "callback reported an error");
});

test("import rejects a well-formed file that is not a save", function () {
  var sb = H.loadApp();
  var err = null;
  sb.Storage.importSave({ _text: JSON.stringify([1, 2, 3]) }, function (e) { err = e; });
  sb._timers.advance(10);
  ok(err, "rejected");
  eq(sb._store[NS + "settings"], undefined, "nothing was written");
});

test("import accepts a genuine save", function () {
  var sb = H.loadApp();
  var err = "unset";
  sb.Storage.importSave({
    _text: JSON.stringify({ version: 1, settings: { language: "en-US", sound: false, music: true, autosave: true }, highscores: [{ score: 10, stage: 1, date: 1 }] })
  }, function (e) { err = e; });
  sb._timers.advance(10);
  eq(err, null, "accepted");
  eq(JSON.parse(sb._store[NS + "highscores"]).length, 1);
});

// ────────────────────────────────────────────────────────────────
group("App · touch");

test("touch controls appear only while actually playing", function () {
  var sb = H.loadApp({ touch: true });
  var el = sb._doc.getElementById("touch-controls");
  eq(el.classList.contains("visible"), false, "hidden on the menu");
  sb._action("start1p");
  eq(el.classList.contains("visible"), true, "shown in game");
  sb._key("keydown", "KeyP");
  eq(el.classList.contains("visible"), false, "hidden while paused");
  sb._action("resume");
  eq(el.classList.contains("visible"), true, "back after resume");
});

test("touch controls include a pause button", function () {
  var sb = H.loadApp({ touch: true });
  ok(sb._doc.querySelector('#touch-controls [data-action="pause"]'), "a pause control exists on touch");
});

// ────────────────────────────────────────────────────────────────
group("App · options");

test("options opened from pause returns to pause", function () {
  var sb = H.loadApp();
  sb._action("start1p");
  sb._key("keydown", "KeyP");
  eq(sb._screen(), "pause");
  sb._action("options");
  eq(sb._screen(), "options");
  sb._action("back-menu");
  eq(sb._screen(), "pause");
});

test("switching language updates the document language", function () {
  var sb = H.loadApp();
  var sel = sb._doc.getElementById("opt-language");
  sel.value = "en-US";
  var h = sel._handlers["change"] || [];
  h.forEach(function (fn) { fn.call(sel); });
  eq(sb._doc.documentElement.getAttribute("lang"), "en-US");
});

module.exports = true;
