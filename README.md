<div align="center">
  <img src="docs/kurocat-icon.png" alt="KuroCat-IP" width="76" height="76" />
  <h1>KuroCat-IP</h1>
  <p>
    <strong>可零编译自定义形象的 3D / 2D 桌面陪伴宠物 · 多 AI 助手任务实时感知助手</strong><br />
    <sub>AI 技能一键生成专属桌宠分身 · <code>.kcat</code> 角色包导出分享 · 11+ AI 客户端一键接入 · 输密码自动捂眼 · 跨平台轻量开源</sub>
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
    <a href="#what-is-it"><strong>👋 这是什么</strong></a> &nbsp;·&nbsp;
    <a href="#features"><strong>✨ 核心功能</strong></a> &nbsp;·&nbsp;
    <a href="#avatar-kcat"><strong>🎨 制作与分享角色</strong></a> &nbsp;·&nbsp;
    <a href="#agent-hub"><strong>🤖 接入 AI 助手</strong></a> &nbsp;·&nbsp;
    <a href="#download"><strong>📥 下载安装</strong></a> &nbsp;·&nbsp;
    <a href="#origin"><strong>🌱 项目来源与定位</strong></a> &nbsp;·&nbsp;
    <a href="./BUILD.md"><strong>🛠️ 源码构建</strong></a>
  </p>
</div>

---

<a id="what-is-it"></a>

## 👋 这是什么？

**KuroCat-IP** 是一款运行在 Windows、macOS 与 Linux（含国产信创系统）上的**透明置顶桌面陪伴软件**。

打开之后，桌角会常驻一位实时陪伴你的 3D / 2D 小伙伴，主要帮你做三件事：
1. **陪伴互动**：跟着你的真实键盘敲击、鼠标移动和点击实时做动作；摸头呼噜、边缘偷看、输入密码时自动双手捂眼防偷窥。
2. **自定义你的专属桌面 IP**：不只限于内置猫咪——通过配套 AI 技能发一句话或一张照片，就能做出小企鹅、小懒羊、二次元人物、品牌吉祥物等任意角色，还能打包成 **`.kcat` 文件**直接发给朋友点一下导入换装。
3. **当你的 AI 任务看板**：把你电脑里正在用的多个 AI 客户端接上来，AI 在写代码、等你批准确认、报错还是已经做完，桌宠头顶都会用简洁的气泡和提示音提醒你。

---

<a id="features"></a>

## ✨ 核心功能一览

### 1. 🎨 零编译自定义角色 & `.kcat` 分享生态
- **多套开箱即用形象**：内置 3D/2D 猫咪（小黑猫、布偶、橘猫、三花、奶牛、暹罗）、🐳 大肥鱼，以及自定义示例角色 **小企鹅（`xiaoxiyue`）**、**小懒羊（`xiaonuangyang`）**。
- **整身无骨架束缚精灵引擎**：任意卡通角色、萌宠或个人虚拟形象，只需 `idle / blink / shy / happy / cross` 几张透明底立绘和一份 `manifest.json`，即可实现自动打字手臂、握鼠标与 Live2D 随屏盯视眼睛，无需修改或重编代码。
- **`.kcat` 一键导出 / 导入**：右键菜单 → **「外观」** 即可点击 **「📥 导入 .kcat 形象」** 秒速换装，或点击 **「📤 导出 .kcat 分享」** 将自制形象打成单文件发送给他人。
- **AI 技能对话做形象**：配套开源技能 [`skills/kurocat-avatar-maker`](./skills/kurocat-avatar-maker/README.md)，让 AI 帮你完成画图、自动抠白底保眼白、尺寸对齐、配色采样与打包。

### 2. 🤖 多 AI 智能体一键接入与零 Token 感知
- **本机客户端一键扫描接入**：打开右键菜单 → **「系统 → AI 任务联动 & MCP」**，点击 **「刷新扫描」** 即可识别本机安装过的 AI 编程工具（Claude Code、Codex CLI、Antigravity、Cursor、Windsurf、Gemini CLI、WorkBuddy / CodeBuddy、Qwen Code、OpenCode 插件）。
  - 写入前自动校验路径并生成 `.bak` 备份，只增量合并 KuroCat 自身条目，**不覆盖你原有的其他 Hook 或配置**，支持一键更新与一键断开。
- **Cherry Studio & T3 Code 零 Token 后台监听**：自带轻量守护脚本 [`bridge/bridge.mjs`](./bridge/README.md)，无需额外消耗对话 Token 即可自动监听 Cherry Studio 本地日志与 T3 Code 多线程运行状态。
  - 桌面气泡自动隐藏 `t3:` / `opencode:` / `cherry:` 等机器长 ID，只展示清晰的客户端名与任务标题；内置单实例端口锁 (`27429`) 与 `showDone` 完成提醒开关。
- **本地 MCP 服务与独立开关**：默认提供 `127.0.0.1:27420/mcp`（Streamable HTTP + Stdio）接口，不用 AI 功能的用户也可随时在菜单关闭「AI 任务联动 & MCP」开关，所有桌面陪伴功能 100% 独立运行。

### 3. 🛡️ 轻量高性能与桌面护航细节
- **系统级输密码防偷窥**：焦点进入密码框时底层直接拦截按键不外传，桌宠同步捂眼。
- **轻量低占用**：默认按需加载渲染引擎，空闲 10 分钟渐进深睡至 `0 FPS`，锁屏/熄屏自动冻结渲染并回收内存（Windows 常驻约 76 MB）。
- **工作/游戏/直播无干扰**：支持 65% / 98% / 108% / Mac 全键盘配列、OBS 原生 Alpha 透明源（`http://127.0.0.1:27421/obs`），重型 CAD / 3D 切片器 / 全屏游戏前台自动切换 30 FPS 节能或暂停让路，菜单页面支持原生防浏览器右键与 WebKit 兼容保护。
- **独立安全升级**：内置更新检测指向本仓库 [`duzhilei951/kurocat-ip`](https://github.com/duzhilei951/kurocat-ip/releases)，后续新版本可直接在软件内一键检查升级。

---

<a id="avatar-kcat"></a>

## 🎨 快速自定义你的专属形象

你可以按下面两种方式任意使用或创作新角色：

### 方式 A：直接导入别人分享的 `.kcat` 角色包（零门槛）
1. 从本页下载并打开最新桌面端软件；
2. 右键桌面宠物 → 打开 **「外观」** 面板；
3. 点击 **「📥 导入 .kcat 形象」**，选择拿到的 `.kcat` 文件，软件会自动校验并立刻帮你切换上桌。

### 方式 B：用 AI 技能 3 分钟制作并导出自己的 `.kcat` 包（主推）
1. 下载技能压缩包 `kurocat-avatar-maker.zip`（独立技能仓库同步维护于 [`duzhilei951/kurocat-avatar-maker`](https://github.com/duzhilei951/kurocat-avatar-maker)），解压放入你常用的 AI 客户端技能目录（WorkBuddy、Cherry Studio、Antigravity、Claude Code、Cursor 等）。
2. 在对话里给 AI 发一张照片或描述你想做的角色（例如「帮我把这张照片做成一套桌宠形象」）。
3. 技能脚本会自动完成去白底（保留眼白与白衣服）、对齐尺寸、提取衣袖肤色、写入本机精灵目录，并支持 `--export-kcat` 直接打成 `.kcat` 文件：
   - Windows 精灵目录：`%APPDATA%\kuro-cat-pet\sprites\<id>\`
   - macOS 精灵目录：`~/Library/Application Support/kuro-cat-pet/sprites/<id>/`
   - Linux 精灵目录：`~/.config/kuro-cat-pet/sprites/<id>/`

---

<a id="agent-hub"></a>

## 🤖 如何让 AI 助手联动桌宠？

1. **支持 Hook / 插件的客户端（Cursor / Claude Code / Codex / Antigravity / OpenCode 等）**  
   打开桌宠菜单 → **「系统」** → 开启 **「AI 任务联动 & MCP」** → 点击 **「刷新扫描」** → 对着你电脑里检测到的工具点 **「一键接入」** 即可（也可点「复制提示词」让 AI 自行合并）。
2. **Cherry Studio / T3 Code 用户（零 Token 日志/状态桥接）**  
   运行 `node bridge/bridge.mjs`（Windows 可直接双击 [`bridge/start-bridge.vbs`](./bridge/start-bridge.vbs) 或放入开机启动目录），详见 [`bridge/README.md`](./bridge/README.md)。

---

<a id="download"></a>

## 📥 下载与安装（当前最新：`v5.2.1`）

前往 [**GitHub Releases (Latest)**](https://github.com/duzhilei951/kurocat-ip/releases/latest) 选择对应系统版本即可（全平台产物均由 GitHub Actions 自动构建）：

| 平台 | 文件名 | 说明 | 下载链接 |
| --- | --- | --- | --- |
| **🪟 Windows 绿色免安装** | `KuroCat.exe` | 单文件双击即用，适合配合 `.kcat` 分发给朋友 | [**直链下载 `KuroCat.exe`**](https://github.com/duzhilei951/kurocat-ip/releases/latest/download/KuroCat.exe) |
| **🪟 Windows 安装版** | `KuroCat-5.2.1-x64-setup.exe` | 标准 x64 安装程序 | [**下载安装版**](https://github.com/duzhilei951/kurocat-ip/releases/download/v5.2.1/KuroCat-5.2.1-x64-setup.exe) |
| **🍎 macOS Universal** | `KuroCat-v5.2.1-macos-universal.dmg` | Apple Silicon (M 系列) & Intel 通用包 | [**下载 `.dmg`**](https://github.com/duzhilei951/kurocat-ip/releases/download/v5.2.1/KuroCat-v5.2.1-macos-universal.dmg) |
| **🐧 Linux x64 / ARM64** | `.deb` / `.AppImage` | Ubuntu 22.04+ / Debian 12+ / 飞腾 / 鲲鹏 | [**前往 Release 选择**](https://github.com/duzhilei951/kurocat-ip/releases/tag/v5.2.1) |
| **🐉 国产信创 (麒麟 / UOS)** | `kylin-v10` / `loongarch64` | 银河麒麟 V10 SP1 / 龙芯 UOS 20 专用包 | [**前往 Release 选择**](https://github.com/duzhilei951/kurocat-ip/releases/tag/v5.2.1) |
| **🧩 AI 捏人技能包** | `kurocat-avatar-maker.zip` | 配套造角色 Skill，配合任意 AI 助手使用 | [**直链下载技能包**](https://github.com/duzhilei951/kurocat-ip/releases/latest/download/kurocat-avatar-maker.zip) |

<details>
<summary>💡 <b>首次运行小贴士（Windows 拦截 / macOS 权限 / Linux Wayland / OBS）</b></summary>

- **Windows 浏览器 / SmartScreen 提示**：开源源码全公开但未购商业 EV 签名证书；若 Edge/Chrome 提示「通常不会下载」选「保留 → 仍然保留」，蓝框点 **更多信息 → 仍要运行**。极少数旧版 Win10 若提示缺 WebView2，可安装微软官方 [`MicrosoftEdgeWebview2Setup.exe`](https://go.microsoft.com/fwlink/p/?LinkId=2124703)。
- **macOS 首次打开**：若提示「无法验证开发者 / 已损坏」，在终端执行 `xattr -cr /Applications/KuroCat.app && open /Applications/KuroCat.app`，并在「系统设置 → 隐私与安全性」勾选 **辅助功能** 与 **输入监控**。
- **Linux Wayland 全局键鼠**：将当前用户加入 `input` 组（`sudo usermod -aG input "$USER"`）并重新登录后可启用只读 `evdev` 监听。
- **OBS 直播透明源**：在菜单启用 OBS 后添加浏览器源 `http://127.0.0.1:27421/obs`，自带 Alpha 透明通道，无需绿幕抠像。

</details>

---

<a id="origin"></a>

## 🌱 项目来源、路线差异与致谢

### 开源来源与致谢
本项目基于优秀的 MIT 开源项目 [**qianyiai/KuroCat**](https://github.com/qianyiai/KuroCat)（原作者 Kevin Hao / `@qianyiai`）进行二次开发与功能演进，完整保留原版 [MIT License](LICENSE) 及 3D/2D 桌面键鼠核心引擎与社区成果；内置「大肥鱼」运行时素材衍生自 MIT 项目 [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet) / [QCYTSN/dsh-dafeiyu](https://github.com/QCYTSN/dsh-dafeiyu)（详见 `src/assets/dafeiyu/LICENSE-MIT.txt`）。在此一并致以诚挚感谢！

### 我们与原版在后续演进上的侧重点区别

在保留原版轻量高性能底座与键鼠互动体验的基础上，两个项目后续选择了各自侧重不同的路线：

| 对比方向 | 原版项目 (`qianyiai/KuroCat`) | 本项目 **KuroCat-IP (`duzhilei951/kurocat-ip`)** |
| --- | --- | --- |
| **形象定制路线** | 侧重官方内置猫 / 奶蛙角色、多槽位饰品衣橱与官网皮肤广场 | 侧重 **不限物种的全自定义 IP 角色工坊**：整身精灵引擎无需拆猫骨架，人人可造任意角色 |
| **创作与传播方式** | 通过官网皮肤广场或手动 7 部位切图换皮 | 主推 **AI Skill (`kurocat-avatar-maker`) 对话出图** + **本地 `.kcat` 文件一键导出/导入**（不依赖中心服务器） |
| **AI 助手集成深度** | 提供提示词与单端手动接入配置 | 内置 **11+ 本机客户端一键扫描安全接入（带 `.bak` 备份）** + **Cherry Studio / T3 Code 零 Token 后台监听桥** |
| **升级通道** | 跟随上游官网与原仓库发布 | 完全独立指向 **`duzhilei951/kurocat-ip`**，持续随自定义角色与多 Agent 能力独立升级 |

---

## 🛠️ 源码构建与参与开发

如果你想从源码本地调试、二次开发或自行编译全平台安装包，请参阅完整构建手册 [**`BUILD.md`**](./BUILD.md)：

```bash
git clone https://github.com/duzhilei951/kurocat-ip.git
cd kurocat-ip
npm install

# 前端编译与单元测试
npm run build
node --test scripts/test-agent-companion-label.mjs scripts/test-t3-bridge.mjs scripts/test-kcat-archive.mjs

# 启动桌面端热更新调试 / 编译正式安装包（需已安装 Rust / cargo）
npm run tauri:dev
npm run tauri:build
```

欢迎通过 [Issues](https://github.com/duzhilei951/kurocat-ip/issues) 提交建议或分享你制作的 `.kcat` 角色创意！
