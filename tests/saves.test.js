/* Save-slot tests — 10 numbered slots, overwrite, delete, cross-screen access. */
"use strict";
var H = require("./harness");
var group = H.group, test = H.test, ok = H.ok, eq = H.eq;

var NS = "battlecity:";
function slots(sb) { return sb.Storage.getSlots(); }
function rows(sb) { return sb._doc.getElementById("slots-list").children; }
function buttons(sb, attr) { return sb._doc.getElementById("slots-list").querySelectorAll("[" + attr + "]"); }

group("Save slots · storage");

test("there are exactly ten slots, all empty to begin with", function () {
  var sb = H.loadApp();
  eq(sb.Storage.SLOT_COUNT, 10);
  eq(slots(sb).length, 10);
  eq(slots(sb).filter(Boolean).length, 0);
});

test("a slot round-trips a run", function () {
  var sb = H.loadApp();
  sb.Storage.saveSlot(3, { mode: "classic", players: 2, stage: 7, score: 4200, hiScore: 9000, lives: [2, 1], upgrades: [3, 1] });
  var s = slots(sb)[3];
  eq(s.stage, 7); eq(s.score, 4200); eq(s.players, 2);
  eq(s.lives.join(","), "2,1");
  eq(s.upgrades.join(","), "3,1");
  ok(s.date > 0, "stamped with a time");
  eq(slots(sb).filter(Boolean).length, 1, "the other nine are untouched");
});

test("saving over a slot replaces it", function () {
  var sb = H.loadApp();
  sb.Storage.saveSlot(0, { mode: "classic", players: 1, stage: 2, score: 100, lives: [3] });
  sb.Storage.saveSlot(0, { mode: "classic", players: 1, stage: 9, score: 800, lives: [1] });
  eq(slots(sb)[0].stage, 9);
  eq(slots(sb).filter(Boolean).length, 1);
});

test("deleting a slot leaves the rest alone", function () {
  var sb = H.loadApp();
  sb.Storage.saveSlot(1, { mode: "classic", players: 1, stage: 3, score: 1, lives: [3] });
  sb.Storage.saveSlot(2, { mode: "classic", players: 1, stage: 4, score: 2, lives: [3] });
  sb.Storage.clearSlot(1);
  eq(slots(sb)[1], null);
  eq(slots(sb)[2].stage, 4);
});

test("out-of-range indices are refused", function () {
  var sb = H.loadApp();
  eq(sb.Storage.saveSlot(10, { stage: 1 }), null);
  eq(sb.Storage.saveSlot(-1, { stage: 1 }), null);
  eq(slots(sb).filter(Boolean).length, 0);
});

test("corrupt slot data is discarded, not trusted", function () {
  var store = {};
  store[NS + "slots"] = JSON.stringify([{ stage: "<img>", players: 99, lives: "x", score: {} }, "nonsense", null]);
  var sb = H.loadApp({ localStorage: store });
  var s = slots(sb);
  eq(s.length, 10);
  eq(typeof s[0].stage, "number");
  eq(s[0].players, 1, "bogus player count clamped");
  eq(s[0].lives.length, 0);
  eq(s[1], null, "a non-object entry becomes empty");
});

test("slots survive export and import", function () {
  var sb = H.loadApp();
  sb.Storage.saveSlot(5, { mode: "classic", players: 1, stage: 12, score: 7777, lives: [2] });
  var dump = JSON.stringify(sb.Storage.exportSave());
  sb.Storage.clearAll();
  eq(slots(sb).filter(Boolean).length, 0);
  var err = "unset";
  sb.Storage.importSave({ _text: dump }, function (e) { err = e; });
  sb._timers.advance(10);
  eq(err, null);
  eq(slots(sb)[5].stage, 12);
});

group("Save slots · screen");

test("the menu opens a save screen listing all ten slots", function () {
  var sb = H.loadApp();
  sb._action("saves");
  eq(sb._screen(), "saves");
  eq(rows(sb).length, 10);
});

test("empty slots offer nothing to load or delete", function () {
  var sb = H.loadApp();
  sb._action("saves");
  eq(buttons(sb, "data-slot-load").length, 0);
  eq(buttons(sb, "data-slot-del").length, 0);
});

test("from the menu you can load and delete but not save", function () {
  var sb = H.loadApp();
  sb.Storage.saveSlot(0, { mode: "classic", players: 1, stage: 5, score: 300, lives: [2] });
  sb._action("saves");
  eq(buttons(sb, "data-slot-save").length, 0, "nothing to save from the menu");
  eq(buttons(sb, "data-slot-load").length, 1);
  eq(buttons(sb, "data-slot-del").length, 1);
});

test("from the pause menu every slot can be written", function () {
  var sb = H.loadApp();
  sb._action("start1p");
  sb._key("keydown", "KeyP");
  sb._action("saves");
  eq(sb._screen(), "saves");
  eq(buttons(sb, "data-slot-save").length, 10);
});

test("saving from pause captures the live run", function () {
  var sb = H.loadApp();
  sb._action("start2p");
  var g = sb.TankWar.game;
  g.stage = 6; g.score = 5150;
  g.players[0].lives = 2; g.players[0].upgrade = 3;
  g.players[1].lives = 1; g.players[1].upgrade = 1;
  sb._key("keydown", "KeyP");
  sb._action("saves");
  sb._click(buttons(sb, "data-slot-save")[4]);
  var s = slots(sb)[4];
  eq(s.stage, 6); eq(s.score, 5150); eq(s.players, 2);
  eq(s.lives.join(","), "2,1");
  eq(s.upgrades.join(","), "3,1");
});

test("loading a slot restores stage, score, lives and upgrades", function () {
  var sb = H.loadApp();
  sb.Storage.saveSlot(2, { mode: "classic", players: 2, stage: 8, score: 3300, hiScore: 3300, lives: [3, 2], upgrades: [2, 0] });
  sb._action("saves");
  sb._click(buttons(sb, "data-slot-load")[0]);
  var g = sb.TankWar.game;
  eq(sb.TankWar.appState(), "playing");
  eq(g.stage, 8); eq(g.score, 3300); eq(g.playersCount, 2);
  eq(g.players[0].lives, 3); eq(g.players[1].lives, 2);
  eq(g.players[0].upgrade, 2); eq(g.players[1].upgrade, 0);
});

test("overwriting asks first, and a refusal changes nothing", function () {
  var sb = H.loadApp({ confirm: false });
  sb.Storage.saveSlot(0, { mode: "classic", players: 1, stage: 4, score: 400, lives: [3] });
  sb._action("start1p");
  sb.TankWar.game.stage = 11;
  sb._key("keydown", "KeyP");
  sb._action("saves");
  sb._click(buttons(sb, "data-slot-save")[0]);
  eq(slots(sb)[0].stage, 4, "declined, so the old save stands");
});

test("deleting asks first, and a refusal keeps the save", function () {
  var sb = H.loadApp({ confirm: false });
  sb.Storage.saveSlot(0, { mode: "classic", players: 1, stage: 4, score: 400, lives: [3] });
  sb._action("saves");
  sb._click(buttons(sb, "data-slot-del")[0]);
  eq(slots(sb)[0].stage, 4);
});

test("deleting removes the row once confirmed", function () {
  var sb = H.loadApp();
  sb.Storage.saveSlot(0, { mode: "classic", players: 1, stage: 4, score: 400, lives: [3] });
  sb._action("saves");
  sb._click(buttons(sb, "data-slot-del")[0]);
  eq(slots(sb)[0], null);
  eq(buttons(sb, "data-slot-del").length, 0, "list re-rendered");
});

test("a custom-stage run cannot be written to a slot", function () {
  var sb = H.loadApp();
  sb._action("construction");
  sb._action("editor-play");
  sb._key("keydown", "KeyP");
  sb._action("saves");
  eq(buttons(sb, "data-slot-save").length, 0, "no save buttons for a one-off map");
});

test("back returns to the menu or the pause screen depending on where you came from", function () {
  var sb = H.loadApp();
  sb._action("saves");
  sb._action("back-menu");
  eq(sb._screen(), "menu");

  sb._action("start1p");
  sb._key("keydown", "KeyP");
  sb._action("saves");
  sb._action("back-menu");
  eq(sb._screen(), "pause");
});

test("slot rows survive a language switch", function () {
  var sb = H.loadApp();
  sb.Storage.saveSlot(0, { mode: "classic", players: 1, stage: 4, score: 400, lives: [3] });
  sb._action("saves");
  var before = rows(sb)[0].textContent;
  var sel = sb._doc.getElementById("opt-language");
  sel.value = "en-US";
  (sel._handlers["change"] || []).forEach(function (fn) { fn.call(sel); });
  var after = sb._doc.getElementById("slots-list").children[0].textContent;
  ok(after.indexOf("SLOT 1") >= 0, "relabelled in English: " + after);
  ok(before !== after, "actually changed");
});

test("clearing all data empties the slots too", function () {
  var sb = H.loadApp();
  sb.Storage.saveSlot(0, { mode: "classic", players: 1, stage: 4, score: 400, lives: [3] });
  sb._action("options");
  sb._action("clearsave");
  eq(slots(sb).filter(Boolean).length, 0);
});

module.exports = true;
