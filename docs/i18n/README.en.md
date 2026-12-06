<div align="center">
  <img src="../kurocat-icon.png" alt="KuroCat-IP" width="76" height="76" />
  <h1>KuroCat-IP</h1>
  <p>
    <strong>Zero-Compile Customizable 3D / 2D Desktop Pet &amp; Multi-Agent AI Companion</strong><br />
    <sub>Rust + Tauri v2 · Hot-Swappable Sprites &amp; <code>.kcat</code> Sharing · 11+ AI Client One-Click Hub · Cherry Studio &amp; T3 Code Zero-Token Bridge · Password Privacy Guard</sub>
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

## 🎯 Overview

**KuroCat-IP** ([`duzhilei951/kurocat-ip`](https://github.com/duzhilei951/kurocat-ip)) is a custom-IP and multi-agent evolution built on the MIT-licensed [`qianyiai/KuroCat`](https://github.com/qianyiai/KuroCat) codebase (see [Acknowledgements](#acknowledgements)).

It focuses on three core enhancements on top of the classic desktop typing cat:

1. **Zero-Compile Custom Characters + `.kcat` Package Sharing**:
   - Includes built-in skins plus custom IP characters (`xiaoxiyue`, `xiaonuangyang`).
   - Pair with [`skills/kurocat-avatar-maker`](../../skills/kurocat-avatar-maker/README.md) to generate transparent multi-expression sprites from a single photo or prompt and pack them into `.kcat` files (`--export-kcat`).
   - Anyone can click **Import `.kcat`** / **Export `.kcat`** directly inside the **Appearance** menu—zero coding, zero Rust compilation required.
2. **Multi-Agent Integration Hub & Zero-Token Bridge**:
   - **System → Local AI Clients Hub**: Scans local installations of Claude Code, Codex CLI, Antigravity, Cursor, Windsurf, Gemini CLI, WorkBuddy/CodeBuddy, Qwen Code, and OpenCode, safely merging hooks/plugins with automatic `.bak` backups.
   - **Background Bridge (`bridge/bridge.mjs`)**: Watches **Cherry Studio** local logs and **T3 Code** thread states at zero token cost, strips machine prefixes (`t3:`, `opencode:`, `cherry:`) in status bubbles, enforces single-instance port locking (`27429`), and supports configurable `showDone` / `doneDisplayMs`.
3. **Independent Self-Updater**:
   - Built-in update checks and Windows self-replacement pull exclusively from `duzhilei951/kurocat-ip/releases/latest` (never overwritten by upstream).

---

## 📥 Download (`v5.2.0`)

Grab builds directly from [**GitHub Releases**](https://github.com/duzhilei951/kurocat-ip/releases/latest):

- **Windows Portable EXE**: [`KuroCat.exe`](https://github.com/duzhilei951/kurocat-ip/releases/latest/download/KuroCat.exe)
- **Windows Installer**: [`KuroCat-5.2.0-x64-setup.exe`](https://github.com/duzhilei951/kurocat-ip/releases/download/v5.2.0/KuroCat-5.2.0-x64-setup.exe)
- **macOS Universal (Apple Silicon + Intel)**: [`KuroCat-v5.2.0-macos-universal.dmg`](https://github.com/duzhilei951/kurocat-ip/releases/download/v5.2.0/KuroCat-v5.2.0-macos-universal.dmg)
- **Linux / Kylin V10 / LoongArch64**: `.deb`, `.AppImage`, and `.tar.gz` available in the [`v5.2.0` release](https://github.com/duzhilei951/kurocat-ip/releases/tag/v5.2.0)
- **AI Avatar Maker Skill**: [`kurocat-avatar-maker.zip`](https://github.com/duzhilei951/kurocat-ip/releases/latest/download/kurocat-avatar-maker.zip)

---

## 🛠️ Build & Test

See [**`BUILD.md`**](../../BUILD.md) for full cross-platform build requirements, CI workflows, and architecture notes:

```bash
git clone https://github.com/duzhilei951/kurocat-ip.git
cd kurocat-ip
npm install
npm run build
node --test scripts/test-agent-companion-label.mjs scripts/test-t3-bridge.mjs scripts/test-kcat-archive.mjs
npm run tauri:build
```

---

<a id="acknowledgements"></a>

## 🙏 License & Acknowledgements

Released under the [**MIT License**](../../LICENSE).

- **Upstream Attribution**: Derived from the MIT-licensed project [**qianyiai/KuroCat**](https://github.com/qianyiai/KuroCat) by Kevin Hao (`@qianyiai`). Full respect and gratitude for the original 3D/2D engine, keyboard/mouse animations, OBS source, and privacy password guard.
- **Asset Attribution**: Built-in BigFish (`dafeiyu`) assets derive from [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet) / [QCYTSN/dsh-dafeiyu](https://github.com/QCYTSN/dsh-dafeiyu) (`src/assets/dafeiyu/LICENSE-MIT.txt`).
