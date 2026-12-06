<div align="center">
  <img src="../kurocat-icon.png" alt="KuroCat-IP" width="76" height="76" />
  <h1>KuroCat-IP</h1>
  <p>
    <strong>Customizable 3D / 2D Desktop Companion &amp; Multi-Agent AI Task Monitor</strong><br />
    <sub>AI-Generated Custom Characters (Zero Compile) · <code>.kcat</code> Shareable Packages · 11+ AI Client One-Click Hub · Password Privacy Guard</sub>
  </p>

  <p>
    <a href="../../README.md">简体中文</a> &nbsp;·&nbsp;
    <strong>English</strong>
  </p>

  <p>
    <a href="https://github.com/duzhilei951/kurocat-ip/releases/latest"><img src="https://img.shields.io/github/v/release/duzhilei951/kurocat-ip?style=flat-square&color=38bdf8&label=Latest%20Release" alt="Latest Release" /></a>
    <a href="https://github.com/duzhilei951/kurocat-ip/stargazers"><img src="https://img.shields.io/github/stars/duzhilei951/kurocat-ip?style=flat-square&color=eab308" alt="GitHub Stars" /></a>
    <a href="https://github.com/duzhilei951/kurocat-ip/blob/main/LICENSE"><img src="https://img.shields.io/github/license/duzhilei951/kurocat-ip?style=flat-square&color=22c55e" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/Platform-Win%20%C2%B7%20macOS%20%C2%B7%20Linux%20%C2%B7%20Kylin-818cf8?style=flat-square" alt="Cross Platform" />
  </p>
</div>

---

## 👋 What Is KuroCat-IP?

**KuroCat-IP** is a lightweight, transparent, always-on-top desktop companion for **Windows, macOS, and Linux** built with Rust + Tauri v2.

It sits unobtrusively on your desk and does three things well:
1. **Desktop Interactive Companion**: Animates along with your live keyboard typing and mouse movements, purrs on pets, peeks from screen edges, and automatically covers its eyes when a password field is focused.
2. **Zero-Compile Custom Characters + `.kcat` Sharing**: Beyond built-in cats and mascots (`xiaoxiyue`, `xiaonuangyang`), you can turn any photo or original IP character into a working desktop companion via our AI skill—or import `.kcat` packages shared by others in one click.
3. **Multi-Agent AI Status Monitor**: Connects directly to the AI coding & chat tools installed on your machine and shows clean live status bubbles above the pet (`working`, `waiting for approval`, `done`, `error`).

---

## ✨ Core Features

### 1. 🎨 Custom Characters Without Recompiling
- **Whole-Body Sprite Hot-Loader**: Supports any custom mascot or anime character (`idle/blink/shy/happy/cross` + `manifest.json`) with dynamic keyboard hands, mouse grip, and screen-gazing Live2D eyes—no fixed cat-part cropping or Rust compilation needed.
- **One-Click `.kcat` Export & Import**: Export custom sprite packs into single `.kcat` files under **Appearance → Export `.kcat`**, or click **Import `.kcat`** to install and switch characters immediately.
- **AI Avatar Maker Skill**: Use [`skills/kurocat-avatar-maker`](../../skills/kurocat-avatar-maker/README.md) with any AI assistant to turn a photo or prompt into clean background-removed sprites and a `.kcat` bundle.

### 2. 🤖 Local AI Clients Hub & Zero-Token Bridge
- **One-Click Client Scanner**: Under **System → AI Task Sync & MCP**, scan local installations of **Claude Code, Codex CLI, Antigravity, Cursor, Windsurf, Gemini CLI, WorkBuddy/CodeBuddy, Qwen Code, and OpenCode**, then connect/update/disconnect hooks safely with automatic `.bak` backups.
- **Cherry Studio & T3 Code Bridge (`bridge/bridge.mjs`)**: Zero-token log & thread watcher with single-instance port lock (`27429`), configurable completion display (`showDone` / `doneDisplayMs`), and clean bubble labels that hide raw ID prefixes (`t3:`, `opencode:`, `cherry:`).
- **Built-in Local MCP + Toggle Switch**: Exposes `http://127.0.0.1:27420/mcp` (HTTP & Stdio), or toggle AI sync completely off in settings for pure desktop-pet mode.

### 3. 🛡️ Lightweight, Private & Cross-Platform
- **Password Privacy Guard**: Native keystroke suppression + automatic eye-covering when entering passwords.
- **Low Resource Usage**: Lazy 2D/3D engine loading, 10-minute progressive sleep down to `0 FPS`, lock-screen freeze, ~76 MB typical Windows WebView2 memory footprint, and 30 FPS Eco Mode for heavy CAD / 3D slicers / games.
- **Independent Self-Updater**: Checks only [`duzhilei951/kurocat-ip/releases/latest`](https://github.com/duzhilei951/kurocat-ip/releases/latest).

---

## 📥 Download (`v5.2.1`)

Grab builds directly from [**GitHub Releases**](https://github.com/duzhilei951/kurocat-ip/releases/latest):

- **Windows Portable EXE**: [`KuroCat.exe`](https://github.com/duzhilei951/kurocat-ip/releases/latest/download/KuroCat.exe)
- **Windows Installer**: [`KuroCat-5.2.1-x64-setup.exe`](https://github.com/duzhilei951/kurocat-ip/releases/download/v5.2.1/KuroCat-5.2.1-x64-setup.exe)
- **macOS Universal (Apple Silicon + Intel)**: [`KuroCat-v5.2.1-macos-universal.dmg`](https://github.com/duzhilei951/kurocat-ip/releases/download/v5.2.1/KuroCat-v5.2.1-macos-universal.dmg)
- **Linux / Kylin V10 / LoongArch64**: `.deb`, `.AppImage`, and `.tar.gz` available in the [`v5.2.1` release](https://github.com/duzhilei951/kurocat-ip/releases/tag/v5.2.1)
- **AI Avatar Maker Skill**: [`kurocat-avatar-maker.zip`](https://github.com/duzhilei951/kurocat-ip/releases/latest/download/kurocat-avatar-maker.zip)

---

## 🌱 Origin, Differences & Acknowledgements

### Upstream Attribution & License
**KuroCat-IP** is released under the [**MIT License**](../../LICENSE) and derived from the open-source project [**qianyiai/KuroCat**](https://github.com/qianyiai/KuroCat) by Kevin Hao (`@qianyiai`). Built-in BigFish (`dafeiyu`) assets derive from [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet) / [QCYTSN/dsh-dafeiyu](https://github.com/QCYTSN/dsh-dafeiyu) (`src/assets/dafeiyu/LICENSE-MIT.txt`).

### How This Fork Focuses Differently

| Focus Area | Upstream (`qianyiai/KuroCat`) | **KuroCat-IP (`duzhilei951/kurocat-ip`)** |
| --- | --- | --- |
| **Customization Style** | Built-in cat/frog rigs + multi-slot accessories wardrobe + hosted skins plaza | **Skeleton-free custom IP characters**: any mascot, anime figure, or avatar |
| **Creation & Distribution** | Hosted plaza adoption or 7-part cat texture cropping | **AI Skill (`kurocat-avatar-maker`) + local `.kcat` export/import** (server-free) |
| **AI Companion** | Manual setup instructions per client | **One-click scanner & `.bak` safe installer** (11+ tools) + **Cherry Studio / T3 bridge** |
| **Update Channel** | Upstream release mirrors | Isolated **`duzhilei951/kurocat-ip`** release channel |

---

## 🛠️ Build From Source

See [**`BUILD.md`**](../../BUILD.md) for detailed toolchain prerequisites, tests, and cross-platform CI instructions:

```bash
git clone https://github.com/duzhilei951/kurocat-ip.git
cd kurocat-ip
npm install
npm run build
node --test scripts/test-agent-companion-label.mjs scripts/test-t3-bridge.mjs scripts/test-kcat-archive.mjs
npm run tauri:build
```
