/* Battle City clone - app bootstrap, menus, input, editor */
(function () {
  var canvas = document.getElementById("game");
  var ctx = canvas.getContext("2d");
  var game = new Game();

  var settings = Storage.getSettings();
  setLang(settings.language);
  SFX.setEnabled(settings.sound);
  SFX.setMusicEnabled(settings.music);

  var appState = "menu"; // menu | playing | paused | gameover | stageclear
  var returnScreen = "menu";
  var keys = {};
  var touchState = { up: false, down: false, left: false, right: false, fire: false };
  var isTouch = ("ontouchstart" in window) || (navigator.maxTouchPoints > 0);
  var editorTool = 1;
  var editorData = [];
  var customRows = null;      // map currently being play-tested from the editor
  var PAD_DEADZONE = 0.5;

  // ---------- i18n ----------
  function applyI18n() {
    var els = document.querySelectorAll("[data-i18n]");
    for (var i = 0; i < els.length; i++) {
      var key = els[i].getAttribute("data-i18n");
      els[i].textContent = T(key);
    }
    document.documentElement.setAttribute("lang", getLang());
    document.title = T("title") + " · Battle City";
  }

  // ---------- screens ----------
  function show(id) {
    var screens = document.querySelectorAll(".screen");
    for (var i = 0; i < screens.length; i++) screens[i].classList.remove("active");
    if (id) {
      var el = document.getElementById("screen-" + id);
      if (el) el.classList.add("active");
    }
  }

  // ---------- toast ----------
  // Lives in its own fixed element outside the screen stack; the old target sat
  // inside the (hidden) main menu, so messages raised from Options or the
  // editor were never visible.
  var toastTimer = null;
  function toast(msg) {
    var el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2000);
  }

  // ---------- persistence helpers ----------
  function hiScore() { return Math.max(game.hiScore || 0, Storage.getHiScore()); }

  // One description of "where the run is right now", shared by the autosave and
  // the manual slots.
  function snapshot(stageOverride) {
    var lives = [], upgrades = [];
    for (var i = 0; i < game.players.length; i++) {
      lives.push(game.players[i].lives);
      upgrades.push(game.players[i].upgrade);
    }
    return {
      version: 1, mode: game.mode, players: game.playersCount,
      stage: stageOverride || game.stage, score: game.score, hiScore: hiScore(),
      lives: lives, upgrades: upgrades, date: Date.now()
    };
  }

  function saveProgress(stageOverride) {
    if (!settings.autosave) return;
    // A map being play-tested from the editor is a one-off; letting it into the
    // save slot would make "Continue" resume a custom run on a built-in stage.
    if (game.mode === "custom") return;
    Storage.saveProgress(snapshot(stageOverride));
  }

  function updateMenuIndicators() {
    var prog = Storage.getProgress();
    var btn = document.getElementById("btn-continue");
    if (btn) btn.style.display = prog ? "" : "none";
    var ind = document.getElementById("save-indicator");
    if (!ind) return;
    if (prog && prog.stage) {
      ind.textContent = (getLang() === "zh-CN" ? "已存档 · " : "SAVED · ") + T("stageWord") + prog.stage + T("stageWord2");
    } else {
      ind.textContent = "";
    }
  }

  // ---------- game flow ----------
  function applyCarry(lives, upgrades) {
    for (var i = 0; i < game.players.length; i++) {
      var p = game.players[i];
      if (lives && typeof lives[i] === "number") p.lives = lives[i];
      if (upgrades && typeof upgrades[i] === "number") p.upgrade = upgrades[i];
      if (p.lives <= 0) { p.alive = false; p.respawnTimer = Infinity; }
    }
  }

  function startGame(opts) {
    Levels.setOverride(null);
    customRows = null;
    game.onStageClear = onStageClear;
    game.onGameOver = onGameOver;
    SFX.ensure();                       // unlock before start() so the jingle is audible
    game.start({
      mode: opts.mode || "classic",
      players: opts.players || 1,
      stage: opts.stage || 1,
      score: opts.score || 0,
      hiScore: opts.hiScore !== undefined ? opts.hiScore : hiScore()
    });
    applyCarry(opts.lives, opts.upgrades);
    appState = "playing";
    show(null);
    updateTouchVisibility();
    SFX.startMusic();
  }

  function goToMenu() {
    appState = "menu";
    game.state = "idle";
    Levels.setOverride(null);
    customRows = null;
    releaseAllInput();
    show("menu");
    SFX.stopMusic();
    updateMenuIndicators();
    updateTouchVisibility();
  }

  function nextStage() {
    if (game.mode === "custom") { goToMenu(); return; }
    game.loadStage(game.stage + 1, game.carryState());
    appState = "playing";
    show(null);
    updateTouchVisibility();
    saveProgress();
    SFX.startMusic();
  }

  function onStageClear() {
    appState = "stageclear";
    SFX.stopMusic();
    releaseAllInput();
    saveProgress(game.stage + 1);
    document.getElementById("stageclear-info").textContent = T("finalScore") + ": " + game.score;
    show("stageclear");
    updateTouchVisibility();
  }

  function onGameOver(reason) {
    appState = "gameover";
    SFX.play("gameOver");
    SFX.stopMusic();
    releaseAllInput();
    Storage.addHighScore({ score: game.score, stage: game.stage, date: Date.now() });
    Storage.setHiScore(game.hiScore);
    Storage.clearProgress();
    document.getElementById("gameover-score").textContent = T("finalScore") + ": " + game.score;
    show("gameover");
    updateTouchVisibility();
  }

  function pauseGame() {
    if (appState !== "playing") return;
    appState = "paused";
    releaseAllInput();
    SFX.play("pause");
    SFX.stopMusic();
    show("pause");
    updateTouchVisibility();
  }
  function resumeGame() {
    if (appState !== "paused") return;
    appState = "playing";
    show(null);
    updateTouchVisibility();
    SFX.startMusic();
  }
  function togglePause() {
    if (appState === "playing") pauseGame();
    else if (appState === "paused") resumeGame();
  }

  function restartCurrent() {
    if (game.mode === "custom" && customRows) { playCustomMap(customRows); return; }
    var stage = appState === "gameover" ? 1 : game.stage;
    startGame({ mode: "classic", players: game.playersCount, stage: stage, hiScore: hiScore() });
  }

  // ---------- options ----------
  function refreshOptionUI() {
    document.getElementById("opt-sound").textContent = SFX.isEnabled() ? T("on") : T("off");
    document.getElementById("opt-music").textContent = SFX.isMusicEnabled() ? T("on") : T("off");
    document.getElementById("opt-autosave").textContent = settings.autosave ? T("on") : T("off");
    document.getElementById("opt-language").value = getLang();
  }
  function openOptions(from) {
    returnScreen = from || "menu";
    refreshOptionUI();
    show("options");
  }
  function toggleSound() {
    SFX.setEnabled(!SFX.isEnabled());
    settings.sound = SFX.isEnabled();
    Storage.saveSettings(settings);
    refreshOptionUI();
  }
  function toggleMusic() {
    SFX.setMusicEnabled(!SFX.isMusicEnabled());
    settings.music = SFX.isMusicEnabled();
    Storage.saveSettings(settings);
    refreshOptionUI();
  }
  function toggleAutosave() {
    settings.autosave = !settings.autosave;
    Storage.saveSettings(settings);
    refreshOptionUI();
  }

  // ---------- stage select ----------
  function buildStages() {
    var grid = document.getElementById("stages-grid");
    grid.innerHTML = "";
    var total = 20;
    for (var i = 1; i <= total; i++) {
      (function (n) {
        var b = document.createElement("button");
        b.textContent = String(n);
        b.addEventListener("click", function () {
          startGame({ mode: "classic", players: game.playersCount >= 2 ? 2 : 1, stage: n, hiScore: hiScore() });
        });
        grid.appendChild(b);
      })(i);
    }
  }

  // ---------- high scores ----------
  function renderHighScores() {
    var list = document.getElementById("highscores-list");
    list.innerHTML = "";
    var hs = Storage.getHighScores();
    if (!hs.length) {
      var empty = document.createElement("li");
      empty.textContent = T("nosave");
      list.appendChild(empty);
      return;
    }
    for (var i = 0; i < hs.length; i++) {
      // Built as text nodes, never innerHTML: these values can come from an
      // imported save file.
      var li = document.createElement("li");
      var left = document.createElement("span");
      left.textContent = (i + 1) + ". " + hs[i].score;
      var d = new Date(hs[i].date);
      var dateStr = isNaN(d.getTime()) ? "" : (d.getMonth() + 1) + "/" + d.getDate();
      var right = document.createElement("span");
      right.textContent = (getLang() === "zh-CN" ? (T("stageWord") + hs[i].stage + T("stageWord2")) : ("STAGE " + hs[i].stage)) + (dateStr ? " · " + dateStr : "");
      li.appendChild(left);
      li.appendChild(right);
      list.appendChild(li);
    }
  }

  // ---------- save slots ----------
  // Ten manual, overwritable slots, separate from the single autosave behind
  // "Continue". Opened from the main menu (load/delete) or from the pause menu
  // (where saving is also possible).
  function openSaves(from) {
    returnScreen = from || "menu";
    renderSlots();
    show("saves");
  }

  function canSaveNow() {
    return (appState === "paused" || appState === "playing") && game.mode !== "custom";
  }

  function slotSummary(slot) {
    var parts = [T(slot.players === 2 ? "saves.players2" : "saves.players1")];
    parts.push(T("stageWord") + slot.stage + T("stageWord2"));
    parts.push(T("hud.score") + " " + slot.score);
    var lives = (slot.lives || []).join("/");
    if (lives) parts.push(T("saves.lives") + " " + lives);
    return parts.join(" · ");
  }

  function renderSlots() {
    var list = document.getElementById("slots-list");
    if (!list) return;
    var hint = document.getElementById("saves-hint");
    if (hint) hint.textContent = T(canSaveNow() ? "saves.hintPause" : "saves.hintMenu");
    list.innerHTML = "";
    var slots = Storage.getSlots();
    for (var i = 0; i < slots.length; i++) {
      (function (idx, slot) {
        var li = document.createElement("li");
        if (!slot) li.className = "empty-slot";

        var label = document.createElement("span");
        label.className = "slot-label";
        label.textContent = TF("saves.slotLabel", { n: idx + 1 });
        li.appendChild(label);

        var info = document.createElement("span");
        info.className = "slot-info";
        if (slot) {
          var d = new Date(slot.date);
          var when = (isNaN(d.getTime()) || !slot.date) ? "" :
            (d.getMonth() + 1) + "/" + d.getDate() + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
          info.textContent = slotSummary(slot) + (when ? "  ·  " + when : "");
        } else {
          info.textContent = T("saves.empty");
        }
        li.appendChild(info);

        var acts = document.createElement("span");
        acts.className = "row-actions";
        if (canSaveNow()) acts.appendChild(slotButton("data-slot-save", idx, T("saves.save"), "btn small"));
        if (slot) {
          acts.appendChild(slotButton("data-slot-load", idx, T("saves.load"), "btn small"));
          acts.appendChild(slotButton("data-slot-del", idx, T("saves.delete"), "btn small danger"));
        }
        li.appendChild(acts);
        list.appendChild(li);
      })(i, slots[i]);
    }
  }

  function slotButton(attr, index, label, cls) {
    var b = document.createElement("button");
    b.className = cls;
    b.setAttribute(attr, String(index));
    b.textContent = label;
    return b;
  }

  function handleSlotClick(el) {
    var n, idx;
    if (el.hasAttribute("data-slot-save")) {
      idx = parseInt(el.getAttribute("data-slot-save"), 10);
      n = idx + 1;
      if (!canSaveNow()) { toast(T("saves.noCustom")); return; }
      var existing = Storage.getSlots()[idx];
      if (existing && !window.confirm(TF("saves.confirmOverwrite", { n: n }))) return;
      Storage.saveSlot(idx, snapshot());
      renderSlots();
      toast(TF("saves.savedTo", { n: n }));
      return;
    }
    if (el.hasAttribute("data-slot-load")) {
      idx = parseInt(el.getAttribute("data-slot-load"), 10);
      n = idx + 1;
      var slot = Storage.getSlots()[idx];
      if (!slot) { toast(T("nosave")); return; }
      startGame({
        mode: "classic", players: slot.players, stage: slot.stage,
        score: slot.score, hiScore: Math.max(slot.hiScore || 0, Storage.getHiScore()),
        lives: slot.lives, upgrades: slot.upgrades
      });
      toast(TF("saves.loadedFrom", { n: n }));
      return;
    }
    if (el.hasAttribute("data-slot-del")) {
      idx = parseInt(el.getAttribute("data-slot-del"), 10);
      n = idx + 1;
      if (!window.confirm(TF("saves.confirmDelete", { n: n }))) return;
      Storage.clearSlot(idx);
      renderSlots();
      toast(TF("saves.deleted", { n: n }));
    }
  }

  // ---------- construction editor ----------
  var CODE_TO_CHAR = [".", "B", "S", "W", "T", "I"];
  var CHAR_TO_CODE = { ".": 0, "B": 1, "S": 2, "W": 3, "T": 4, "I": 5 };
  var CODE_BG = ["#11161c", "#c06028", "#8a909a", "#3a5ad0", "#3c8c2c", "#8ab4d0"];

  function buildEditor() {
    var grid = document.getElementById("editor-grid");
    grid.innerHTML = "";
    editorData = [];
    for (var r = 0; r < 13; r++) {
      var row = [];
      for (var c = 0; c < 13; c++) {
        row.push(0);
        (function (rr, cc) {
          var cell = document.createElement("div");
          cell.className = "cell";
          cell.addEventListener("click", function () { setEditorCell(rr, cc); });
          grid.appendChild(cell);
        })(r, c);
      }
      editorData.push(row);
    }
    updateEditorUI();
    renderCustomLevels();
  }
  function setEditorCell(r, c) {
    editorData[r][c] = editorTool;
    updateEditorUI();
  }
  function updateEditorUI() {
    var cells = document.querySelectorAll("#editor-grid .cell");
    for (var i = 0; i < cells.length; i++) {
      var r = Math.floor(i / 13), c = i % 13;
      cells[i].style.background = CODE_BG[editorData[r][c]];
    }
    var tools = document.querySelectorAll(".editor-tools .tool");
    for (var t = 0; t < tools.length; t++) {
      tools[t].classList.toggle("active", parseInt(tools[t].getAttribute("data-tool"), 10) === editorTool);
    }
  }
  function editorToCharRows() {
    var rows = [];
    for (var r = 0; r < 13; r++) {
      var line = "";
      for (var c = 0; c < 13; c++) line += CODE_TO_CHAR[editorData[r][c]];
      rows.push(line);
    }
    return rows;
  }
  function loadEditorRows(rows) {
    for (var r = 0; r < 13; r++) {
      for (var c = 0; c < 13; c++) {
        var ch = (rows[r] || "")[c];
        editorData[r][c] = CHAR_TO_CODE[ch] === undefined ? 0 : CHAR_TO_CODE[ch];
      }
    }
    updateEditorUI();
  }

  // Saved maps used to be write-only: they went into localStorage and nothing
  // ever read them back. This is the missing half.
  function renderCustomLevels() {
    var list = document.getElementById("custom-levels");
    if (!list) return;
    list.innerHTML = "";
    var lv = Storage.getCustomLevels();
    if (!lv.length) {
      var empty = document.createElement("li");
      empty.className = "empty";
      empty.textContent = T("construction.nolevels");
      list.appendChild(empty);
      return;
    }
    for (var i = 0; i < lv.length; i++) {
      var li = document.createElement("li");
      var name = document.createElement("span");
      var d = new Date(lv[i].date);
      name.textContent = "#" + (i + 1) + (isNaN(d.getTime()) || !lv[i].date ? "" : "  " + (d.getMonth() + 1) + "/" + d.getDate());
      li.appendChild(name);
      var acts = document.createElement("span");
      acts.className = "row-actions";
      acts.appendChild(makeRowButton("data-custom-load", i, T("construction.load"), "btn small"));
      acts.appendChild(makeRowButton("data-custom-play", i, T("construction.play"), "btn small"));
      acts.appendChild(makeRowButton("data-custom-del", i, T("construction.delete"), "btn small danger"));
      li.appendChild(acts);
      list.appendChild(li);
    }
  }
  function makeRowButton(attr, index, label, cls) {
    var b = document.createElement("button");
    b.className = cls;
    b.setAttribute(attr, String(index));
    b.textContent = label;
    return b;
  }

  function playCustomMap(rows) {
    customRows = rows;
    game.onStageClear = onStageClear;
    game.onGameOver = onGameOver;
    SFX.ensure();
    Levels.setOverride(rows);
    game.start({ mode: "custom", players: 1, stage: 1, hiScore: hiScore() });
    appState = "playing";
    show(null);
    updateTouchVisibility();
    SFX.startMusic();
  }

  // ---------- actions ----------
  function handleAction(action) {
    switch (action) {
      case "start1p": startGame({ mode: "classic", players: 1, stage: 1 }); break;
      case "start2p": startGame({ mode: "classic", players: 2, stage: 1 }); break;
      case "continue": {
        var prog = Storage.getProgress();
        if (prog) {
          startGame({
            mode: "classic", players: prog.players || 1, stage: prog.stage || 1,
            score: prog.score || 0, hiScore: Math.max(prog.hiScore || 0, Storage.getHiScore()),
            lives: prog.lives, upgrades: prog.upgrades
          });
        } else toast(T("nosave"));
        break;
      }
      case "stageselect": buildStages(); show("stages"); break;
      case "saves": openSaves(appState === "paused" ? "pause" : "menu"); break;
      case "construction": buildEditor(); show("construction"); break;
      case "options": openOptions(appState === "paused" ? "pause" : "menu"); break;
      case "highscores": renderHighScores(); show("highscores"); break;
      case "credits": show("credits"); break;
      case "back-menu": {
        // Options and the save screen are reachable from both the main menu and
        // the pause menu, so they return to wherever they were opened from.
        var overlay = document.getElementById("screen-options").classList.contains("active") ||
                      document.getElementById("screen-saves").classList.contains("active");
        if (overlay && returnScreen) show(returnScreen);
        else show("menu");
        updateMenuIndicators();
        break;
      }
      case "toggle-sound": toggleSound(); break;
      case "toggle-music": toggleMusic(); break;
      case "toggle-autosave": toggleAutosave(); break;
      case "export": Storage.exportSave(); toast(T("saved")); break;
      case "import": document.getElementById("import-file").click(); break;
      case "clearsave":
        if (window.confirm(T("confirmClear"))) {
          Storage.clearAll();
          settings = Storage.getSettings();
          SFX.setEnabled(settings.sound); SFX.setMusicEnabled(settings.music);
          setLang(settings.language);
          game.hiScore = 0;
          applyI18n(); refreshOptionUI(); updateMenuIndicators(); renderCustomLevels(); renderSlots();
          toast(T("saved"));
        }
        break;
      case "pause": togglePause(); break;
      case "resume": resumeGame(); break;
      case "restart": restartCurrent(); break;
      case "savequit": saveProgress(); goToMenu(); toast(T("saved")); break;
      case "quit": goToMenu(); break;
      case "nextstage": nextStage(); break;
      case "editor-play": playCustomMap(editorToCharRows()); break;
      case "editor-save": {
        var lv = Storage.getCustomLevels();
        lv.push({ rows: editorToCharRows(), date: Date.now() });
        Storage.saveCustomLevels(lv);
        renderCustomLevels();
        toast(T("editorSaved"));
        break;
      }
      case "editor-clear":
        for (var r = 0; r < 13; r++) for (var c = 0; c < 13; c++) editorData[r][c] = 0;
        updateEditorUI();
        break;
    }
  }

  function handleCustomLevelClick(el) {
    var lv = Storage.getCustomLevels();
    var idx;
    if (el.hasAttribute("data-custom-load")) {
      idx = parseInt(el.getAttribute("data-custom-load"), 10);
      if (lv[idx]) { loadEditorRows(lv[idx].rows); toast(T("loaded")); }
    } else if (el.hasAttribute("data-custom-play")) {
      idx = parseInt(el.getAttribute("data-custom-play"), 10);
      if (lv[idx]) playCustomMap(lv[idx].rows);
    } else if (el.hasAttribute("data-custom-del")) {
      idx = parseInt(el.getAttribute("data-custom-del"), 10);
      if (lv[idx]) { lv.splice(idx, 1); Storage.saveCustomLevels(lv); renderCustomLevels(); }
    }
  }

  document.addEventListener("click", function (ev) {
    if (!ev.target || !ev.target.closest) return;
    var btn = ev.target.closest("[data-action]");
    if (btn) { handleAction(btn.getAttribute("data-action")); return; }
    var slot = ev.target.closest("[data-slot-save], [data-slot-load], [data-slot-del]");
    if (slot) { handleSlotClick(slot); return; }
    var row = ev.target.closest("[data-custom-load], [data-custom-play], [data-custom-del]");
    if (row) { handleCustomLevelClick(row); return; }
    var tool = ev.target.closest("[data-tool]");
    if (tool) { editorTool = parseInt(tool.getAttribute("data-tool"), 10); updateEditorUI(); }
  });

  document.getElementById("opt-language").addEventListener("change", function () {
    setLang(this.value);
    settings.language = getLang();
    Storage.saveSettings(settings);
    applyI18n();
    refreshOptionUI();
    renderCustomLevels();
    renderSlots();
    updateMenuIndicators();
  });

  document.getElementById("import-file").addEventListener("change", function () {
    var f = this.files && this.files[0];
    if (!f) return;
    Storage.importSave(f, function (err) {
      if (err) toast(T("savefail"));
      else {
        settings = Storage.getSettings();
        setLang(settings.language);
        SFX.setEnabled(settings.sound);
        SFX.setMusicEnabled(settings.music);
        game.hiScore = Storage.getHiScore();
        applyI18n();
        refreshOptionUI();
        updateMenuIndicators();
        renderCustomLevels();
        renderSlots();
        toast(T("loaded"));
      }
    });
    this.value = "";
  });

  // ---------- input ----------
  function releaseAllInput() {
    keys = {};
    for (var k in touchState) touchState[k] = false;
    var blank = { up: false, down: false, left: false, right: false, fire: false };
    game.input.p1 = { up: false, down: false, left: false, right: false, fire: false };
    game.input.p2 = { up: false, down: false, left: false, right: false, fire: false };
    return blank;
  }

  window.addEventListener("keydown", function (e) {
    var code = e.code || e.key || "";
    if (code === "Space" || code.indexOf("Arrow") === 0) e.preventDefault();
    keys[code] = true;
    SFX.ensure();
    if (e.repeat) return;
    if (code === "KeyP" || code === "Escape") {
      if (appState === "playing" || appState === "paused") togglePause();
    } else if (code === "KeyM") {
      toggleSound();
    } else if (code === "Enter" && appState === "menu") {
      // Without this the browser also "clicks" whatever menu button still has
      // focus, firing two actions at once.
      e.preventDefault();
      startGame({ mode: "classic", players: 1, stage: 1 });
    }
  });
  window.addEventListener("keyup", function (e) { keys[e.code || e.key || ""] = false; });

  // A backgrounded tab never delivers keyup, so a held direction would stick
  // and the tank would drive off on its own when you came back.
  window.addEventListener("blur", function () {
    releaseAllInput();
    if (appState === "playing") pauseGame();
  });
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) return;
    releaseAllInput();
    if (appState === "playing") pauseGame();
  });

  // ---------- touch ----------
  // Hit-tested against the container rather than bound per button: touch
  // pointers get implicit capture, so a finger sliding from ◀ to ▶ never fires
  // enter/leave on the individual buttons.
  function bindTouch() {
    var root = document.getElementById("touch-controls");
    if (!root) return;
    var btns = root.querySelectorAll("[data-key]");
    var active = {};

    function hit(x, y) {
      for (var i = 0; i < btns.length; i++) {
        if (!btns[i].getBoundingClientRect) return null;
        var r = btns[i].getBoundingClientRect();
        if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return btns[i].getAttribute("data-key");
      }
      return null;
    }
    function apply(id, key) {
      var prev = active[id] || null;
      if (prev === key) return;
      if (prev) touchState[prev] = false;
      active[id] = key;
      if (key) touchState[key] = true;
    }
    function release(ev) {
      if (!(ev.pointerId in active)) return;
      if (active[ev.pointerId]) touchState[active[ev.pointerId]] = false;
      delete active[ev.pointerId];
    }
    root.addEventListener("pointerdown", function (ev) {
      var k = hit(ev.clientX, ev.clientY);
      if (!k) return;
      ev.preventDefault();
      SFX.ensure();
      apply(ev.pointerId, k);
    });
    root.addEventListener("pointermove", function (ev) {
      if (!(ev.pointerId in active)) return;
      ev.preventDefault();
      apply(ev.pointerId, hit(ev.clientX, ev.clientY));
    });
    root.addEventListener("pointerup", release);
    root.addEventListener("pointercancel", release);
    root.addEventListener("lostpointercapture", release);
  }
  function updateTouchVisibility() {
    var el = document.getElementById("touch-controls");
    if (!el) return;
    var visible = isTouch && appState === "playing";
    el.classList.toggle("visible", visible);
    if (!visible) for (var k in touchState) touchState[k] = false;
  }

  function updateInput() {
    var p1 = game.input.p1, p2 = game.input.p2;
    var both1p = game.playersCount === 1;
    p1.up = !!(keys["ArrowUp"] || (both1p && keys["KeyW"]) || touchState.up);
    p1.down = !!(keys["ArrowDown"] || (both1p && keys["KeyS"]) || touchState.down);
    p1.left = !!(keys["ArrowLeft"] || (both1p && keys["KeyA"]) || touchState.left);
    p1.right = !!(keys["ArrowRight"] || (both1p && keys["KeyD"]) || touchState.right);
    p1.fire = !!(keys["Space"] || keys["KeyJ"] || keys["Enter"] || touchState.fire);
    p2.up = !!keys["KeyW"];
    p2.down = !!keys["KeyS"];
    p2.left = !!keys["KeyA"];
    p2.right = !!keys["KeyD"];
    p2.fire = !!(keys["KeyF"] || keys["KeyK"]);
  }

  function applyPad(pad, inp) {
    if (!pad || pad.connected === false) return;
    var ax = pad.axes || [], btn = pad.buttons || [];
    function pressed(i) { return !!(btn[i] && btn[i].pressed); }
    var x = typeof ax[0] === "number" ? ax[0] : 0;
    var y = typeof ax[1] === "number" ? ax[1] : 0;
    inp.left = inp.left || x < -PAD_DEADZONE || pressed(14);
    inp.right = inp.right || x > PAD_DEADZONE || pressed(15);
    inp.up = inp.up || y < -PAD_DEADZONE || pressed(12);
    inp.down = inp.down || y > PAD_DEADZONE || pressed(13);
    inp.fire = inp.fire || pressed(0) || pressed(2);
  }
  function pollGamepads() {
    var pads = navigator.getGamepads ? navigator.getGamepads() : null;
    if (!pads) return;
    applyPad(pads[0], game.input.p1);
    if (game.playersCount === 2) applyPad(pads[1], game.input.p2);
  }

  // ---------- main loop ----------
  var last = performance.now();
  function loop(now) {
    var dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (appState === "playing") {
      updateInput();
      pollGamepads();
      game.update(dt);
    }
    game.render(ctx);
    requestAnimationFrame(loop);
  }

  // ---------- boot ----------
  game.hiScore = Storage.getHiScore();
  game.loadStage(1);
  game.state = "idle";
  game.onStageClear = onStageClear;
  game.onGameOver = onGameOver;

  applyI18n();
  refreshOptionUI();
  updateMenuIndicators();
  updateTouchVisibility();
  bindTouch();
  show("menu");
  requestAnimationFrame(loop);

  // Small handle for debugging from the console and for the test suite.
  window.TankWar = {
    game: game,
    appState: function () { return appState; },
    toast: toast
  };
})();
