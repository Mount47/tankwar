/* Battle City clone - Web Audio SFX + simple music loop */
(function () {
  var ctx = null;
  var enabled = true;
  var musicEnabled = true;
  // Browsers refuse to start audio before a user gesture, and building an
  // AudioContext at page load just earns a console warning plus a suspended
  // graph that quietly queues up oscillators. Stay dormant until ensure() is
  // called from a real interaction.
  var unlocked = false;
  // Whether the *game* currently wants music, independent of the mute toggles.
  var wantMusic = false;

  function ensure() {
    unlocked = true;
    if (!ctx) { var AC = window.AudioContext || window.webkitAudioContext; if (AC) ctx = new AC(); }
    if (ctx && ctx.state === "suspended") { try { ctx.resume(); } catch (e) {} }
    syncMusic();
  }
  function ready() { return unlocked && ctx !== null; }
  function now() { return ctx ? ctx.currentTime : 0; }
  function note(freq, dur, type, vol, slideTo) {
    if (!ctx) return;
    var t = now();
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type || "square";
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, filterFreq) {
    if (!ctx) return;
    var t = now();
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = filterFreq || 1000;
    var g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(ctx.destination);
    src.start(t);
  }
  // Fire-and-forget follow-up notes, dropped if audio was muted meanwhile.
  function later(ms, fn) { setTimeout(function () { if (enabled && ready()) fn(); }, ms); }

  var bassPattern = [110, 110, 165, 110, 131, 110, 196, 147, 110, 110, 165, 110, 220, 196, 165, 147];
  var musicStep = 0, musicInterval = null;
  function tickMusic() {
    var f = bassPattern[musicStep % bassPattern.length];
    note(f, 0.14, "square", 0.05);
    note(f * 2, 0.06, "square", 0.015);
    musicStep++;
  }
  // Single place that decides whether the loop should be running. Every toggle
  // routes through here, so mute/unmute can never strand the music.
  function syncMusic() {
    var should = wantMusic && enabled && musicEnabled && ready();
    if (should && !musicInterval) musicInterval = setInterval(tickMusic, 150);
    else if (!should && musicInterval) { clearInterval(musicInterval); musicInterval = null; }
  }
  function startMusic() { wantMusic = true; syncMusic(); }
  function stopMusic() { wantMusic = false; syncMusic(); }

  var SFX = {
    ensure: ensure,
    isUnlocked: function () { return unlocked; },
    setEnabled: function (v) { enabled = !!v; syncMusic(); },
    isEnabled: function () { return enabled; },
    setMusicEnabled: function (v) { musicEnabled = !!v; syncMusic(); },
    isMusicEnabled: function () { return musicEnabled; },
    startMusic: startMusic,
    stopMusic: stopMusic,
    play: function (name) {
      if (!enabled || !ready()) return;
      switch (name) {
        case "shoot": note(880, 0.08, "square", 0.05, 220); break;
        case "enemyShoot": note(440, 0.08, "square", 0.04, 110); break;
        case "brick": noise(0.08, 0.12, 2500); break;
        case "steel": note(1200, 0.05, "square", 0.06); note(700, 0.05, "square", 0.04); break;
        case "explosion": noise(0.4, 0.3, 1200); note(160, 0.35, "sawtooth", 0.15, 40); break;
        case "bigExplosion": noise(0.8, 0.4, 900); note(120, 0.7, "sawtooth", 0.2, 30); break;
        case "powerup":
          note(523, 0.09, "square", 0.06);
          later(90, function () { note(659, 0.09, "square", 0.06); });
          later(180, function () { note(784, 0.12, "square", 0.06); });
          break;
        case "pickup":
          note(660, 0.06, "square", 0.05);
          later(60, function () { note(990, 0.08, "square", 0.05); });
          break;
        case "stageStart":
          note(392, 0.12, "square", 0.06);
          later(120, function () { note(523, 0.12, "square", 0.06); });
          later(240, function () { note(659, 0.16, "square", 0.06); });
          break;
        case "gameOver":
          note(440, 0.2, "square", 0.07);
          later(200, function () { note(330, 0.2, "square", 0.07); });
          later(400, function () { note(262, 0.3, "square", 0.07); });
          later(600, function () { note(196, 0.5, "square", 0.07); });
          break;
        case "pause": note(700, 0.06, "square", 0.05); break;
        case "spawn": note(200, 0.2, "square", 0.05, 600); break;
      }
    }
  };
  window.SFX = SFX;
})();
