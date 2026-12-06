<div align="center">
  <img src="docs/kurocat-icon.png" alt="KuroCat-IP" width="76" height="76" />
  <h1>KuroCat-IP</h1>
  <p>
    <strong>可零编译自定义形象的 3D / 2D 桌面陪伴猫 · 多 AI 智能体任务实时感知助手</strong><br />
    <sub>Rust + Tauri v2 · 零编译换装 &amp; <code>.kcat</code> 形象分享 · 11+ AI 工具一键接入 · Cherry Studio / T3 Code 零 Token 监听 · 输密码自动捂眼</sub>
  </p>

  <p>
    <strong>简体中文</strong> &nbsp;·&nbsp;
    <a href="./docs/i18n/README.en.md">English</a>
  </p>

  <p>
    <a href="https://github.com/duzhilei951/kurocat-ip/releases/latest"><img src="https://img.shields.io/github/v/release/duzhilei951/kurocat-ip?style=flat-square&color=38bdf8&label=Latest%20Release" alt="Latest Release" /></a>
    <a href="https://github.com/duzhilei951/kurocat-ip/stargazers"><img src="https://img.shields.io/github/stars/duzhilei951/kurocat-ip?style=flat-square&color=eab308" alt="GitHub Stars" /></a>
    <a href="https://github.com/duzhilei951/kurocat-ip/blob/main/LICENSE"><img src="https://img.shields.io/github/license/duzhilei951/kurocat-ip?style=flat-square&color=22c55e" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/Platform-Win%20%C2%B7%20macOS%20%C2%B7%20Linux%20%C2%B7%20%E4%BF%A1%E5%88%9B-818cf8?style=flat-square" alt="Cross Platform" />
  </p>

  <p>
    <a href="#features"><strong>✨ 核心特性</strong></a> &nbsp;·&nbsp;
    <a href="#route"><strong>🧭 路线定位与差异</strong></a> &nbsp;·&nbsp;
    <a href="#avatar-kcat"><strong>🎨 零编译换装 &amp; .kcat</strong></a> &nbsp;·&nbsp;
    <a href="#agent-hub"><strong>🤖 多 AI 伴侣接入</strong></a> &nbsp;·&nbsp;
    <a href="#download"><strong>📥 下载安装 (v5.2.1)</strong></a> &nbsp;·&nbsp;
    <a href="./BUILD.md"><strong>🛠️ 源码构建指南</strong></a> &nbsp;·&nbsp;
    <a href="#acknowledgements"><strong>🙏 致谢与协议</strong></a>
  </p>
</div>

---

## 🎯 项目简介

**KuroCat-IP**（[`duzhilei951/kurocat-ip`](https://github.com/duzhilei951/kurocat-ip)）是一个围绕 **「全自定义非猫桌面 IP 工坊」** 与 **「多 AI 智能体统一任务感知」** 独立演进的开源桌面宠物项目（基于 MIT 协议衍生扩展，致谢详见[文末致谢](#acknowledgements)）。

<a id="route"></a>

### 🧭 路线定位：与原版项目的核心差异

在持续吸收底层**通用性能优化**（0-FPS 深睡、锁屏冻结回收、WebView2 ~76MB 内存瘦身、Windows 被动 Raw Input、CAD/3D 切片器 30 FPS 节能、菜单防浏览器右键及 WebKit `roundRect` 渲染兼容等）的同时，**KuroCat-IP 选择了一条与上游截然不同的发展路线**：

| 对比维度 | 上游原版 (`qianyiai/KuroCat`) | 本项目 **KuroCat-IP (`duzhilei951/kurocat-ip`)** |
| --- | --- | --- |
| **产品主线** | **官方猫 / 蛙 + 皮肤广场 + 饰品衣橱路线**：围绕内置猫/蛙骨架换部件贴图、戴帽子/饰品、逛官网广场 | **全自定义 IP 角色工坊 + 多 AI 智能体中控路线**：不限物种骨架，人人用 AI 造角色、`.kcat` 本地分享、一键接管桌面全部 AI 助手 |
| **角色扩展形态** | 依托猫体 7 部位拆分骨架或官方配置换装 | **整身无骨架束缚精灵引擎**：小企鹅、小懒羊、二次元立绘、盲盒公仔**无需拆成猫耳猫尾**，直接动态敲键盘、握鼠标、遮眼偷看 |
| **创作与分享门槛** | 需手工准备 7 部位切图或依赖官网皮肤广场托管 | **AI Skill 对话出图 + `.kcat` 去中心化包**：发照片给 [`kurocat-avatar-maker`](./skills/kurocat-avatar-maker/README.md) 自动出图抠底打包，点「导入 .kcat」即可直接上桌 |
| **多 AI 客户端管理** | 需复制配置说明手动接各类客户端 | **系统内「一键扫描安全接入中心」+ `bridge`**：一键接入 11+ 客户端（自动 `.bak` 备份），自带 Cherry Studio 与 T3 Code 零 Token 监听且自动隐藏机器长 ID |
| **升级与分发** | 检查原版官网与上游仓库 | **完全独立更新源**：只检查 `duzhilei951/kurocat-ip/releases/latest`，不会与原版互相覆盖 |

---

<a id="features"></a>

## ✨ 本项目核心功能

| 模块 | 能力亮点 | 适用人群 |
| --- | --- | --- |
| **🎨 零编译外部精灵热加载** | 内置小黑猫、布偶、大肥鱼、**小企鹅（`xiaoxiyue`）**、**小懒羊（`xiaonuangyang`）**；外部目录放入 `idle/blink/shy/happy/cross` + `manifest.json` 免重启切换，同样支持打字跟手、握鼠标、遮眼与边缘偷看 | 所有用户 |
| **📦 `.kcat` 一键导出 / 导入** | 菜单「外观 → 导出 .kcat 分享 / 导入 .kcat 形象」，内置零依赖 ZIP 编解码与魔数安全校验，导入后直接保存并切换上桌 | 创作者 & 普通分享用户 |
| **🤖 11+ AI 客户端扫描与接入** | 系统菜单一键扫描并安全写入 Claude Code、Codex CLI、Antigravity、Cursor、Windsurf、Gemini CLI、WorkBuddy、Qwen Code、OpenCode 插件（自动保留原有配置并生成 `.bak` 备份） | AI 编程 & 办公用户 |
| **🌉 Cherry Studio & T3 Bridge** | [`bridge/bridge.mjs`](./bridge/README.md) 零 Token 监听 Cherry Studio 本地日志与 T3 Code 线程快照；内置单实例端口锁 (`27429`)、可配置 `showDone` 与完成态自动退场，不残留过期气泡 | Cherry Studio / T3 用户 |
| **🔄 独立专属自动更新** | 支持 Windows 绿色便携版原子自替换与 NSIS 静默升级、SHA-256 校验，只拉取 `duzhilei951/kurocat-ip` 官方 Release | 所有用户 |
| **⚡ 通用高性能与护航底座** | 10 分钟 0-FPS 深睡与锁屏冻结、WebView2 ~76MB 内存优化、CAD/BIM/3D 切片器 30 FPS GPU 节能、系统级密码框自动捂眼、OBS 透明源（`27421/obs`）与菜单原生防右键 | 办公 / 游戏 / 直播用户 |

---

<a id="avatar-kcat"></a>

## 🎨 零编译自定义形象与 `.kcat` 分享工作流

KuroCat-IP 提供 **「AI 技能制作（主推）」 + 「`.kcat` 包一键导入导出（零门槛传播）」** 双闭环：

### 方式 1：用 AI 技能制作你的专属角色（推荐）

配套技能 [`skills/kurocat-avatar-maker`](./skills/kurocat-avatar-maker/README.md)（独立技能仓库同步维护于 [`duzhilei951/kurocat-avatar-maker`](https://github.com/duzhilei951/kurocat-avatar-maker)）：

1. 从本仓库 [Releases](https://github.com/duzhilei951/kurocat-ip/releases/latest) 下载 `KuroCat.exe`（Windows 免安装）与 `kurocat-avatar-maker.zip`。
2. 将技能解压并加载到你的 AI 助手（WorkBuddy、Cherry Studio、Claude Code、Antigravity、Cursor 等），发一张照片或描述想要的角色。
3. AI 会引导完成立绘生成、自动去白底保眼白、统一尺寸、采样衣袖肤色、生成 `manifest.json`，一键安装到桌宠并支持通过 `--export-kcat` 打包成 `.kcat`：
   - Windows 精灵目录：`%APPDATA%\kuro-cat-pet\sprites\<id>\`
   - macOS 精灵目录：`~/Library/Application Support/kuro-cat-pet/sprites/<id>/`
   - Linux 精灵目录：`~/.config/kuro-cat-pet/sprites/<id>/`

### 方式 2：拿到别人的 `.kcat` 文件，直接导入使用

- **导入**：右键小猫 → **「外观」** → 点击 **「📥 导入 .kcat 形象」**，选中对方发来的 `.kcat`（或兼容 ZIP 包），软件会自动校验图像与 `manifest.json`，无需重启直接换上桌面。
- **导出**：切换到你通过技能制作的外置角色后，点击 **「📤 导出 .kcat 分享」**，即可一键保存到「下载」目录分享给朋友或观众。

*(同时完整保留通过本地 MCP 工具 `get_cat_schema` / `upsert_cat` 用一句话微调 3D/2D 猫咪毛色、异瞳与轮廓的能力。)*

---

<a id="agent-hub"></a>

## 🤖 多 AI 智能体联动与零 Token 感知

### 1. 菜单内「一键扫描接入」（推荐）

打开右键菜单 → **「系统」→「AI 任务联动 & MCP」**：
- 点击 **「刷新扫描」**，自动检测本机已安装目录与当前 Hook 状态（`已接入` / `需更新` / `已检测到`）。
- 点击 **「一键接入」** / **「更新」** / **「断开」**：
  - 仅安全合并或清理 KuroCat 自身条目，**不覆盖你原有的其他 Hook 或设置**；
  - 修改前自动创建时间戳 `.bak` 备份文件；遇到含注释的 JSONC 文件会自动拒写以防损坏。
- 不需要 AI 联动时，顶部 **「AI 任务联动 & MCP」** 开关可随时一键关闭，桌宠纯享版键鼠交互与换装 100% 独立运行。

### 2. 后台零 Token 桥接器（T3 Code + Cherry Studio）

针对不走传统 Hook 的 **Cherry Studio** 与多线程调度器 **T3 Code**：
- 运行 `node bridge/bridge.mjs`（或双击 [start-bridge.vbs](./bridge/start-bridge.vbs)），详见 [bridge/README.md](./bridge/README.md)。
- **Cherry Studio**：自动增量监听 `%APPDATA%\CherryStudio\logs\app.*.log`（macOS/Linux 同步支持），模型开始流式回复即冒泡工作，完成/报错即时提醒，**零 Token 消耗**。
- **T3 Code**：实时合并 Antigravity / Codex / OpenCode / Cursor 等子内核事件，气泡自动隐藏 `t3:` / `opencode:` / `cherry:` 等无意义短前缀，显示清晰客户端名与任务标题。

### 3. 本地 MCP 服务（HTTP + Stdio）

开启 **「AI 任务联动 & MCP」** 后，桌宠运行即提供：
- **Streamable HTTP**：`http://127.0.0.1:27420/mcp`
- **HTTP Hook 端点**：`http://127.0.0.1:27420/hook` 与 `/agent/event`
- **Stdio 模式**：`"command": "<KuroCat.exe 路径>", "args": ["--mcp"]`

---

<a id="download"></a>

## 📥 下载与安装（当前最新：`v5.2.1`）

前往 [**GitHub Releases (Latest)**](https://github.com/duzhilei951/kurocat-ip/releases/latest) 下载对应平台产物（均通过 GitHub Actions 云端自动构建）：

| 平台 | 文件名称 | 说明 | 下载地址 |
| --- | --- | --- | --- |
| **🪟 Windows 绿色免安装** | `KuroCat.exe` | 下载即用，适合直接发给朋友配合 `.kcat` 体验 | [**直链下载 `KuroCat.exe`**](https://github.com/duzhilei951/kurocat-ip/releases/latest/download/KuroCat.exe) |
| **🪟 Windows 安装版** | `KuroCat-5.2.1-x64-setup.exe` | 标准 x64 NSIS 安装程序 | [**前往 Latest Release 下载**](https://github.com/duzhilei951/kurocat-ip/releases/latest) |
| **🍎 macOS Universal** | `KuroCat-v5.2.1-macos-universal.dmg` | Apple Silicon & Intel 通用镜像 | [**前往 Latest Release 下载**](https://github.com/duzhilei951/kurocat-ip/releases/latest) |
| **🐧 Linux x64 / ARM64** | `.deb` / `.AppImage` | Ubuntu 22.04+ / Debian 12+ / 飞腾 / 鲲鹏 | [**前往 Release 选择**](https://github.com/duzhilei951/kurocat-ip/releases/latest) |
| **🐉 国产信创 (麒麟 / UOS)** | `kylin-v10` / `loongarch64` | 银河麒麟 V10 SP1 / 龙芯 UOS 20 `.deb` & `.tar.gz` | [**前往 Release 选择**](https://github.com/duzhilei951/kurocat-ip/releases/latest) |
| **🧩 AI 捏人技能包** | `kurocat-avatar-maker.zip` | 解压放入你的 AI 客户端技能目录即可对话制图 | [**直链下载技能包**](https://github.com/duzhilei951/kurocat-ip/releases/latest/download/kurocat-avatar-maker.zip) |

<details>
<summary>💡 <b>首次打开常见问题（Windows / macOS / Linux / 游戏 OBS）</b></summary>

- **Windows 浏览器 / SmartScreen 提示**：开源项目未购买商业 EV 签名证书，若提示「通常不会下载」请选「保留 → 仍然保留」，蓝框点 **更多信息 → 仍要运行**。缺少 WebView2 的旧版 Win10 可从微软官网安装 [`MicrosoftEdgeWebview2Setup.exe`](https://go.microsoft.com/fwlink/p/?LinkId=2124703)。
- **macOS 首次打开**：若提示「无法验证开发者 / 已损坏」，在终端执行 `xattr -cr /Applications/KuroCat.app && open /Applications/KuroCat.app`，并在「系统设置 → 隐私与安全性」中勾选 **辅助功能** 与 **输入监控**。
- **Linux Wayland 全局键鼠**：将用户加入 `input` 组（`sudo usermod -aG input "$USER"`）并注销重登，即可启用只读 `evdev` 全局响应。
- **OBS 透明直播源**：菜单开启 OBS 后添加浏览器源 `http://127.0.0.1:27421/obs`，自带 Alpha 透明通道免绿幕抠像；运行强反作弊游戏前可通过托盘 **暂停监听并隐藏** 彻底停用钩子。

</details>

---

## 🛠️ 源码构建与二次开发

完整环境配置、前后端测试、Tauri / Kylin V10 多平台编译与发布指南，请参阅项目专属构建文档：

👉 [**阅读完整源码构建与发布指南 · `BUILD.md`**](./BUILD.md)

快速开始：

```bash
git clone https://github.com/duzhilei951/kurocat-ip.git
cd kurocat-ip
npm install

# 前端类型检查与构建 + 单元测试
npm run build
node --test scripts/test-agent-companion-label.mjs scripts/test-t3-bridge.mjs scripts/test-kcat-archive.mjs

# 启动桌面端热更新调试 / 编译正式包（需安装 Rust & cargo）
npm run tauri:dev
npm run tauri:build
```

---

<a id="acknowledgements"></a>

## 🙏 开源协议与致谢

本项目采用与上游一致的 [**MIT License**](LICENSE) 完全免费开源，欢迎 Fork、定制与分享。

- **上游原作者致谢**：本项目基于优秀开源项目 [**qianyiai/KuroCat**](https://github.com/qianyiai/KuroCat)（by Kevin Hao / `@qianyiai`）的 MIT 源码进行深度二次开发与 IP 化扩展，保留全部原版许可证声明与核心 3D/2D 键鼠陪伴体验，特此致以诚挚感谢。
- **角色与社区致谢**：
  - 🐳 **大肥鱼（鲸鱼娘）** 运行时素材衍生自 MIT 开源项目 [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet) / [QCYTSN/dsh-dafeiyu](https://github.com/QCYTSN/dsh-dafeiyu)（详见 `src/assets/dafeiyu/LICENSE-MIT.txt`）。
  - 感谢上游项目与社区的所有开源贡献者。
