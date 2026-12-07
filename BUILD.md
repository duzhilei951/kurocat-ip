# BUILD · KuroCat-IP 源码构建、测试与发布指南

本文档面向 **KuroCat-IP**（[`duzhilei951/kurocat-ip`](https://github.com/duzhilei951/kurocat-ip)）的开发者与自编译维护者，涵盖本地研发环境搭建、前端/Bridge/技能验证、Rust 全平台编译以及 GitHub Actions 自动发版说明。

---

## 1. 环境要求

### 通用前端 & Bridge 测试环境
- **Node.js**：`22.6+`（推荐 `v22` / `v24`，CI 使用 `node-version: 22`；`scripts/test-*.mjs` 直接导入 `.ts` 源码，需 Node `22.6+` 原生 TypeScript 类型剥离支持，或使用 `npx tsx`）
- **Python**（可选，用于 `kurocat-avatar-maker` 技能脚本本地调试）：`3.10+` + `pillow`、`numpy`

### 桌面端 Rust + Tauri v2 原生编译环境
- **Rust**：`stable`（带 `cargo` / `rustc`）
- **Windows**：
  - Visual Studio Build Tools（MSVC C++ 工具链 + Windows SDK）
  - Microsoft Edge WebView2 Runtime（Win10/Win11 通常已预装）
- **macOS**：
  - Xcode Command Line Tools (`xcode-select --install`)
  - 如需同时构建 Apple Silicon + Intel Universal 包，需添加 targets：
    `rustup target add aarch64-apple-darwin x86_64-apple-darwin`
- **Linux (Ubuntu 22.04+ / Debian 12+)**：
  ```bash
  sudo apt-get update && sudo apt-get install -y \
    libwebkit2gtk-4.1-dev build-essential curl wget file \
    libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev patchelf
  ```

---

## 2. 常用研发与构建命令

```bash
# 1. 安装前端依赖
npm install

# 2. 仅检查 TypeScript 与打包 Vite 前端资源（输出到 dist/）
npm run build

# 3. 桌面端热更新调试（需要本地有 Rust/cargo）
npm run tauri:dev

# 4. 本地编译桌面端正式二进制与安装包
npm run tauri:build
# 或仅生成绿色免安装单文件：
npm run tauri -- build --no-bundle

# 5. 国产麒麟 Kylin V10 / Ubuntu 20.04 (GTK3 + WebKitGTK-4.0) 前端构建
npm run build:linux
# 对应原生壳体工程位于 src-kylin/
```

> **提示**：`src-kylin/src/main.rs` 通过 `#[path = "../../src-tauri/src/..."]` 直接复用 `cats.rs`、`companion_hooks.rs`、`mcp.rs`、`updater.rs` 等共享核心模块。若新增 Tauri 前端 `invoke` 命令，**务必同时检查 `src-tauri/src/lib.rs` 与 `src-kylin/src/app.rs` 的命令分发保持一致**。

---

## 3. 自动化测试

### 无需 Rust 编译器的快速本地回归（Node + Python）

```bash
# 气泡显示名过滤、T3 + Cherry Studio 桥接状态机、.kcat 压缩编解码单测
node --test \
  scripts/test-agent-companion-label.mjs \
  scripts/test-t3-bridge.mjs \
  scripts/test-kcat-archive.mjs

# 校验捏人技能环境与依赖
python skills/kurocat-avatar-maker/scripts/pack_sprites.py --check-env
```

### Rust 单元测试（需本地安装 Rust）

```bash
# 覆盖 companion_hooks 扫描/安全合并、cats .kcat 导入校验、updater 仓库版本比较等测试
cargo test --manifest-path src-tauri/Cargo.toml
```

---

## 4. 目录与核心模块说明

| 路径 | 职责 |
| --- | --- |
| `src/` | 前端主界面（`main.ts`、`menuMain.ts`、`agentCompanionLabel.ts`、`kcatArchive.ts` 等） |
| `src-tauri/src/` | Tauri v2 原生内核：`cats.rs`（角色/精灵加载与 `.kcat` 包校验）、`companion_hooks.rs`（多客户端扫描与 `.bak` 安全写入）、`mcp.rs`（HTTP/Stdio MCP & Hook 服务）、`updater.rs`（指向 `duzhilei951/kurocat-ip` 的自动更新器） |
| `src-kylin/` | Kylin V10 SP1 / GLIBC 2.31 兼容原生壳 |
| `bridge/` | 后台桥接守护进程（T3 Code MCP Events + Cherry Studio 零 Token 日志监听 + `27429` 单实例锁） |
| `skills/kurocat-avatar-maker/` | 配套零门槛 AI 捏人技能（支持 `--export-kcat` 直接打 `.kcat` 分享包） |
| `.github/workflows/` | GitHub Actions 跨平台自动编译、测试与发版流水线 |

---

## 5. 发版与 CI 流水线（`.github/workflows/release.yml`）

1. 同步更新版本号（`package.json`、`src-tauri/Cargo.toml`、`src-tauri/tauri.conf.json`、`src-kylin/Cargo.toml`）。
2. 提交并推送 `v*` 标签触发全平台构建（如 `git tag v5.2.0 && git push origin main v5.2.0`）。
3. Workflow 将自动并发构建以下平台并上传到 Draft Release：
   - Windows x64：`KuroCat-<ver>-x64-setup.exe`、`KuroCat-<tag>-windows-x64.exe`、`KuroCat.exe`
   - macOS Universal：`KuroCat-<tag>-macos-universal.dmg`、`KuroCat-<tag>-macos-universal.app.tar.gz`
   - Linux amd64 / arm64：`.deb`、`.AppImage`
   - 麒麟 V10 SP1 (amd64 / arm64) & 龙芯 LoongArch64：`.deb`、`.tar.gz`
4. 确认所有产物无误后，补充打包 `kurocat-avatar-maker.zip`（如需要），在 GitHub Releases 页面确认发布，即可被客户端 `updater.rs` 自动检测升级。
