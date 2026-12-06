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

## 🎯 Overview & Route Positioning

**KuroCat-IP** ([`duzhilei951/kurocat-ip`](https://github.com/duzhilei951/kurocat-ip)) is an independent open-source evolution based on the MIT-licensed [`qianyiai/KuroCat`](https://github.com/qianyiai/KuroCat) codebase (see [Acknowledgements](#acknowledgements)).

While absorbing universal performance & stability improvements from upstream (10-minute 0-FPS deep sleep, lock-screen freeze, ~76 MB WebView2 footprint, Windows passive Raw Input, CAD/3D-slicer 30 FPS Eco Mode, native menu context-menu suppression, and Safari/WebKit `roundRect` compatibility), **KuroCat-IP deliberately pursues a distinct product direction**:

| Dimension | Upstream (`qianyiai/KuroCat`) | **KuroCat-IP (`duzhilei951/kurocat-ip`)** |
| --- | --- | --- |
| **Core Focus** | **Built-in Cat/Frog Wardrobe & Plaza**: Accessories, hats, and 7-part cat/frog skins hosted via official plaza | **Custom Non-Cat IP Workshop & Multi-Agent Hub**: Any human/mascot/anime character via AI skill + decentralized `.kcat` sharing + unified local AI companion |
| **Character Architecture** | Fixed 7-part cat/frog rig (`ears/head/arms/body/legs/tail`) | **Skeleton-Free Whole-Body Sprite Engine** (`xiaoxiyue`, `xiaonuangyang`, or any custom IP) with dynamic keyboard/mouse hands & Live2D eyes |
| **Creation & Sharing** | Manual 7-part cropping or official plaza adoption | **AI Skill (`kurocat-avatar-maker`) + `.kcat` Export/Import** directly inside Appearance settings (zero server dependency) |
| **AI Companion** | Manual JSON/prompt setup per client | **One-Click Local Client Scanner & `.bak` Safe Merger** (11+ tools) + **Cherry Studio & T3 Code zero-token bridge** |
| **Self-Updater** | Points to upstream mirrors | **Isolated Updater Channel**: Checks only `duzhilei951/kurocat-ip/releases/latest` |

---

## 📥 Download (`v5.2.1`)

Grab builds directly from [**GitHub Releases**](https://github.com/duzhilei951/kurocat-ip/releases/latest):

- **Windows Portable EXE**: [`KuroCat.exe`](https://github.com/duzhilei951/kurocat-ip/releases/latest/download/KuroCat.exe)
- **Windows Installer / macOS DMG / Linux / Kylin V10 / LoongArch64**: Check [Latest Release](https://github.com/duzhilei951/kurocat-ip/releases/latest)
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
