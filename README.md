# 坦克大战 · Battle City 复刻版

从零复刻的经典 FC 游戏《坦克大战》（Battle City / Tank 1990）。使用纯 HTML5 + Canvas 编写，**无需安装、无需构建**，双击 `index.html` 即可在任意现代浏览器中运行。

## 跨平台

| 平台 | 方式 |
|------|------|
| macOS / Windows | 安装桌面版（`.dmg` / `.exe`，约 1–3 MB），双击即玩，无需浏览器 |
| iOS / Android | 打开网页版链接 →「添加到主屏幕」，即为可离线的 PWA |
| 任意系统 | 直接双击 `index.html`，或用任意静态服务器打开 |

> 提示：本地双击时文件协议下部分浏览器会限制 Service Worker（不影响游戏本身）；如需离线安装为 PWA，请用静态服务器（如 `python3 -m http.server`）访问。

## 已实现功能

- **经典玩法**：击毁 20 辆敌方坦克并守护基地（鹰旗），基地被毁即游戏结束。
- **像素画风**：手绘 16×16 精灵（坦克、砖墙、钢墙、河流、树林、冰面、鹰旗、道具、子弹）与 5×7 点阵字体，忠实还原 FC 质感。
- **多种敌人**：普通 / 快速 / 火力 / 重装（4 格血）/ 闪光奖励坦克。
- **6 种道具**：星星（升级）、手雷（全屏清敌）、坦克（加命）、铁锹（基地钢墙）、头盔（无敌）、定时器（冻结敌人）。
- **升级系统**：吃星星 3 级——射速提升 → 三连发 → 子弹可击穿钢墙。
- **双人合作**：1P 方向键，2P WASD，共享战场同守基地。
- **关卡**：8 张手绘关卡 + 程序化生成的无尽关卡；选关（1–20）。
- **关卡编辑器**：自由摆放砖墙/钢墙/河流/树林/冰面，试玩并保存自定义关卡。
- **存档系统**：自动存档进度、高分榜、手动导出 / 导入 JSON 存档。
- **本地化**：简体中文 / English 一键切换。
- **音效与音乐**：Web Audio 实时合成，无需音频文件。
- **多种输入**：键盘、手柄（Gamepad API）、触屏虚拟摇杆。

## 操作

| 玩家 | 移动 | 射击 |
|------|------|------|
| 1P | 方向键 / WASD（单人时） | 空格 / J / Enter |
| 2P | WASD | F / K |

- `P` 或 `Esc`：暂停
- `M`：静音开关
- 手机端自动显示虚拟摇杆与射击键

## 目录结构

```
index.html        入口页面
css/style.css     界面样式
js/i18n.js        中英文文案
js/storage.js     存档 / 导出 / 导入
js/sprites.js     像素精灵 + 点阵字体 + 图集缓存
js/levels.js      关卡数据 + 程序生成
js/audio.js       Web Audio 音效与音乐
js/game.js        游戏引擎（移动 / 碰撞 / AI / 道具）
js/main.js        菜单、输入、编辑器、主循环
manifest.json     PWA 清单
sw.js             Service Worker（离线缓存，仅网页版）
icons/            应用图标
scripts/          dist 打包脚本
src-tauri/        桌面版外壳（Tauri v2）
tests/            无头测试（纯 Node，无依赖）
.github/workflows 桌面版出包 / 网页版部署
```

## 运行

直接双击 `index.html`，或：

```bash
cd TankWar
python3 -m http.server 8000
# 浏览器打开 http://localhost:8000
```

## 打包桌面版

游戏本体是零构建的原生 JS，`src-tauri/` 只是一层 Tauri 外壳，把 `dist/` 里的静态文件嵌进一个原生窗口。

```bash
npm install          # 只装 Tauri CLI
npm run dev          # 开发模式，热跑
npm run build:app    # 出包
```

产物在 `src-tauri/target/release/bundle/`：

| 平台 | 产物 | 体积 |
|------|------|------|
| macOS | `dmg/TankWar_1.0.0_aarch64.dmg` | ~1.3 MB |
| macOS | `macos/TankWar.app` | ~2.9 MB |
| Windows | `nsis/TankWar_1.0.0_x64-setup.exe` | ~2 MB |

前置：[Rust](https://rustup.rs)（`curl https://sh.rustup.rs -sSf | sh`）+ Xcode Command Line Tools（macOS）。

> **Windows 包不能在 macOS 上交叉编译**（Tauri 需要 MSVC 工具链）。推送一个 `v*` tag 会触发 `.github/workflows/desktop.yml`，在 CI 上同时产出 macOS（Intel + Apple Silicon）和 Windows 安装包。

## 手机

桌面壳不覆盖手机。推送到 `main` 会触发 `.github/workflows/pages.yml` 部署到 GitHub Pages，把链接发给朋友，用浏览器打开后「添加到主屏幕」即可获得带图标、可离线的应用。

本地预览网页版：

```bash
npm run serve        # http://localhost:8000
```

## 测试

引擎、音频、UI 三层都可以在 Node 里无头跑，不需要浏览器、不需要 `npm install`：

```bash
node tests/run.js            # 全部
node tests/run.js engine     # 只跑引擎（移动 / 碰撞 / 子弹 / 道具）
node tests/run.js audio      # 音频状态机与自动播放策略
node tests/run.js app        # 菜单 / 输入 / 存档（跑在自带的迷你 DOM 上）
node tests/run.js soak       # 随机长跑，校验不变量
```

`tests/dom.js` 是一个仅覆盖本项目用法的极简 DOM + HTML 解析器，让 `js/main.js` 可以脱离浏览器被测试。

> 调试时 `window.TankWar` 暴露了 `game` 实例和 `appState()`，可在浏览器控制台直接查看状态。
