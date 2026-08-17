/* Battle City clone - localStorage persistence + export/import */
(function () {
  var NS = "battlecity:";
  function get(k, def) {
    try { var v = localStorage.getItem(NS + k); return v === null ? def : JSON.parse(v); }
    catch (e) { return def; }
  }
  function set(k, v) { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch (e) {} }
  function remove(k) { try { localStorage.removeItem(NS + k); } catch (e) {} }

  var DEFAULT_SETTINGS = { language: "zh-CN", sound: true, music: true, autosave: true };
  var LANGS = { "zh-CN": 1, "en-US": 1 };

  function num(v, def) { return typeof v === "number" && isFinite(v) ? v : def; }
  function bool(v, def) { return typeof v === "boolean" ? v : def; }

  // Everything below comes back from localStorage or an imported file, i.e.
  // from outside the program. Coerce it into shape before anything else sees
  // it — the UI must never have to trust these values.
  function cleanSettings(s) {
    if (!s || typeof s !== "object") s = {};
    return {
      language: LANGS[s.language] ? s.language : DEFAULT_SETTINGS.language,
      sound: bool(s.sound, DEFAULT_SETTINGS.sound),
      music: bool(s.music, DEFAULT_SETTINGS.music),
      autosave: bool(s.autosave, DEFAULT_SETTINGS.autosave)
    };
  }
  function cleanScores(list) {
    if (!Array.isArray(list)) return [];
    return list.map(function (e) {
      if (!e || typeof e !== "object") return null;
      return { score: num(e.score, 0), stage: num(e.stage, 1), date: num(e.date, 0) };
    }).filter(Boolean).sort(function (a, b) { return b.score - a.score; }).slice(0, 10);
  }
  function cleanProgress(p) {
    if (!p || typeof p !== "object") return null;
    var stage = Math.max(1, Math.round(num(p.stage, 1)));
    var players = num(p.players, 1) === 2 ? 2 : 1;
    var lives = Array.isArray(p.lives) ? p.lives.slice(0, 2).map(function (n) { return Math.max(0, Math.round(num(n, 3))); }) : [];
    return {
      version: 1,
      mode: p.mode === "custom" ? "custom" : "classic",
      players: players, stage: stage,
      score: Math.max(0, num(p.score, 0)),
      hiScore: Math.max(0, num(p.hiScore, 0)),
      lives: lives,
      upgrades: Array.isArray(p.upgrades) ? p.upgrades.slice(0, 2).map(function (n) { return Math.min(3, Math.max(0, Math.round(num(n, 0)))); }) : [],
      date: Math.max(0, num(p.date, 0))
    };
  }
  function cleanLevels(list) {
    if (!Array.isArray(list)) return [];
    return list.map(function (l) {
      if (!l || !Array.isArray(l.rows)) return null;
      var rows = [];
      for (var r = 0; r < 13; r++) {
        var s = typeof l.rows[r] === "string" ? l.rows[r] : "";
        s = (s + ".............").slice(0, 13).replace(/[^.BSWTI]/g, ".");
        rows.push(s);
      }
      return { rows: rows, date: num(l.date, 0) };
    }).filter(Boolean).slice(0, 50);
  }

  // Ten numbered, overwritable manual save slots. Independent of the single
  // autosave that powers "Continue".
  var SLOT_COUNT = 10;
  function cleanSlots(list) {
    var out = [];
    for (var i = 0; i < SLOT_COUNT; i++) {
      var raw = Array.isArray(list) ? list[i] : null;
      out.push(raw ? cleanProgress(raw) : null);
    }
    return out;
  }

  var Storage = {
    SLOT_COUNT: SLOT_COUNT,

    getSettings: function () { return cleanSettings(get("settings", null)); },
    saveSettings: function (s) { set("settings", cleanSettings(s)); },

    getHighScores: function () { return cleanScores(get("highscores", [])); },
    addHighScore: function (entry) {
      var hs = this.getHighScores();
      hs.push({ score: num(entry.score, 0), stage: num(entry.stage, 1), date: num(entry.date, 0) });
      hs = cleanScores(hs);
      set("highscores", hs);
      if (hs.length) this.setHiScore(hs[0].score);
      return hs;
    },

    // Kept as its own key so the running hi-score does not depend on the
    // leaderboard being non-empty.
    getHiScore: function () { return Math.max(num(get("hiscore", 0), 0), (this.getHighScores()[0] || {}).score || 0); },
    setHiScore: function (n) { if (num(n, 0) > num(get("hiscore", 0), 0)) set("hiscore", num(n, 0)); },

    getProgress: function () { return cleanProgress(get("progress", null)); },
    saveProgress: function (p) { var c = cleanProgress(p); if (c) set("progress", c); },
    clearProgress: function () { remove("progress"); },

    getCustomLevels: function () { return cleanLevels(get("customlevels", [])); },
    saveCustomLevels: function (l) { set("customlevels", cleanLevels(l)); },

    getSlots: function () { return cleanSlots(get("slots", [])); },
    saveSlot: function (i, data) {
      if (!(i >= 0 && i < SLOT_COUNT)) return null;
      var p = cleanProgress(data);
      if (!p) return null;
      if (!p.date) p.date = Date.now();
      var slots = this.getSlots();
      slots[i] = p;
      set("slots", slots);
      return slots;
    },
    clearSlot: function (i) {
      if (!(i >= 0 && i < SLOT_COUNT)) return null;
      var slots = this.getSlots();
      slots[i] = null;
      set("slots", slots);
      return slots;
    },

    clearAll: function () { remove("settings"); remove("highscores"); remove("hiscore"); remove("progress"); remove("customlevels"); remove("slots"); },

    exportSave: function () {
      var data = {
        version: 1,
        exportedAt: Date.now(),
        settings: this.getSettings(),
        highscores: this.getHighScores(),
        hiscore: this.getHiScore(),
        progress: this.getProgress(),
        slots: this.getSlots(),
        customlevels: this.getCustomLevels()
      };
      try {
        var blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "battle-city-save.json";
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      } catch (e) {}
      return data;
    },

    importSave: function (file, cb) {
      var reader = new FileReader();
      reader.onload = function () {
        var data;
        try { data = JSON.parse(reader.result); }
        catch (e) { cb(e); return; }
        if (!data || typeof data !== "object" || Array.isArray(data)) { cb(new Error("not a save file")); return; }
        var known = ["settings", "highscores", "progress", "customlevels", "hiscore", "slots"];
        var hasAny = known.some(function (k) { return data[k] !== undefined; });
        if (!hasAny) { cb(new Error("not a save file")); return; }
        if (data.settings !== undefined) set("settings", cleanSettings(data.settings));
        if (data.highscores !== undefined) set("highscores", cleanScores(data.highscores));
        if (data.hiscore !== undefined) set("hiscore", Math.max(0, num(data.hiscore, 0)));
        if (data.progress !== undefined) {
          var p = cleanProgress(data.progress);
          if (p) set("progress", p); else remove("progress");
        }
        if (data.customlevels !== undefined) set("customlevels", cleanLevels(data.customlevels));
        if (data.slots !== undefined) set("slots", cleanSlots(data.slots));
        cb(null, data);
      };
      reader.onerror = function () { cb(new Error("read error")); };
      reader.readAsText(file);
    }
  };
  window.Storage = Storage;
})();
