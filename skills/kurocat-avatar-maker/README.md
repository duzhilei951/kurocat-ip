# KuroCat Avatar Maker · 零编译桌宠形象工坊 Skill

把任意个人照片、IP 吉祥物、Q版插画或宠物做成可在 **KuroCat（桌面伴侣版）** 上敲键盘、握鼠标、遮眼隐私与互动的 2D 动态桌宠形象包（无需安装 Rust / Node / 编译器）。

## 快速使用方式

1. **安装本技能**：将本文件夹 `kurocat-avatar-maker` 复制到你的 AI 客户端技能目录（如 Cherry Studio / Claude Code / Cursor / WorkBuddy 的 `skills/` 目录），或直接把文件夹内 `SKILL.md` 丢给 AI 助手并说：
   > 「用这个技能帮我做一套我的 KuroCat 桌宠形象」
2. **准备 Python 环境**（仅需这两个轻量包，用于自动抠白底与校准尺寸）：
   ```bash
   pip install pillow numpy
   ```
3. **准备形象素材**：
   - 有生图工具/API：按 `SKILL.md` 全自动生成 5 表情无手臂半身立绘；
   - **没有生图 API / 普通人零成本**：按 `references/prompt-templates.md` 里的提示词，在 **即梦 / 豆包 / ChatGPT / Gemini** 免费生成 1 张四宫格图或 5 张单图后发给 AI 助手即可！
4. **一键抠图校准 + 零编译上屏**：
   `scripts/pack_sprites.py` 会自动抠掉纯白/纯绿背景（保护眼白与白色衣服不被抠穿），统一缩放对齐为 `448x556` RGBA WebP，生成 `manifest.json` 和锚点预览图，并直接写入：
   - Windows: `%APPDATA%\kuro-cat-pet\sprites\<id>\`
   - macOS: `~/Library/Application Support/kuro-cat-pet/sprites/<id>/`
   - Linux: `~/.config/kuro-cat-pet/sprites/<id>/`
   如果 KuroCat 正在运行，还会直接通过本地 MCP (`http://127.0.0.1:27420/mcp`) 热刷新切换到你的新角色！
