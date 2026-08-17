/* Audio tests — js/audio.js autoplay policy + music state machine. */
"use strict";
var H = require("./harness");
var group = H.group, test = H.test, ok = H.ok, eq = H.eq;

group("Audio · autoplay policy");

test("no AudioContext is created before a user gesture", function () {
  var sb = H.loadAudio();
  sb.SFX.setEnabled(true);
  sb.SFX.setMusicEnabled(true);
  sb.SFX.play("stageStart");
  sb.SFX.startMusic();
  eq(sb._state.created, 0, "AudioContexts created");
  eq(sb._timers.intervalCount(), 0, "music timers armed");
});

test("no music loop runs while sitting on the menu", function () {
  var sb = H.loadAudio();
  sb.SFX.setMusicEnabled(true);
  sb._timers.advance(5000);
  eq(sb._timers.intervalCount(), 0);
});

test("the first gesture unlocks audio and resumes a suspended context", function () {
  var sb = H.loadAudio();
  sb._state.contextState = "suspended";
  sb.SFX.ensure();
  eq(sb._state.created, 1);
  ok(sb._state.resumed >= 1, "context resumed");
});

test("sounds play after unlocking, and only one context is ever made", function () {
  var sb = H.loadAudio();
  sb.SFX.ensure();
  sb.SFX.play("shoot");
  sb.SFX.play("explosion");
  sb.SFX.ensure();
  eq(sb._state.created, 1);
});

group("Audio · music state machine");

test("music starts once the game asks for it, after unlock", function () {
  var sb = H.loadAudio();
  sb.SFX.ensure();
  sb.SFX.startMusic();
  eq(sb._timers.intervalCount(), 1);
});

test("toggling sound off and back on restores the music", function () {
  var sb = H.loadAudio();
  sb.SFX.ensure();
  sb.SFX.startMusic();
  sb.SFX.setEnabled(false);
  eq(sb._timers.intervalCount(), 0, "muted");
  sb.SFX.setEnabled(true);
  eq(sb._timers.intervalCount(), 1, "unmuted");
});

test("toggling the music option off and on restores it too", function () {
  var sb = H.loadAudio();
  sb.SFX.ensure();
  sb.SFX.startMusic();
  sb.SFX.setMusicEnabled(false);
  eq(sb._timers.intervalCount(), 0);
  sb.SFX.setMusicEnabled(true);
  eq(sb._timers.intervalCount(), 1);
});

test("un-muting does NOT restart music the game had stopped", function () {
  var sb = H.loadAudio();
  sb.SFX.ensure();
  sb.SFX.startMusic();
  sb.SFX.stopMusic();          // e.g. paused / back to menu
  sb.SFX.setEnabled(false);
  sb.SFX.setEnabled(true);
  eq(sb._timers.intervalCount(), 0);
});

test("music never double-starts", function () {
  var sb = H.loadAudio();
  sb.SFX.ensure();
  sb.SFX.startMusic();
  sb.SFX.startMusic();
  sb.SFX.startMusic();
  eq(sb._timers.intervalCount(), 1);
});

test("disabled sound suppresses effects entirely", function () {
  var sb = H.loadAudio();
  sb.SFX.ensure();
  sb.SFX.setEnabled(false);
  var before = sb._state.created;
  sb.SFX.play("explosion");
  eq(sb._state.created, before);
});

module.exports = true;
