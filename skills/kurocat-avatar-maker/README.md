# KuroCat Avatar Maker · 零门槛人机协同桌宠形象工坊 Skill (`v1.2.0`)

哪怕你对代码和软件一窍不通，**只要把这一个 Skill 安装进你的 AI 客户端（如 WorkBuddy、Cherry Studio、Antigravity、Claude Code、Cursor 等）**，跟 AI 说一句话或发一张照片，AI 就会全程陪跑：

1. **自动体检与引导下载**：检测本机是否已装好 **KuroCat-IP**（`duzhilei951/kurocat-ip`），没有就直接给你最新 `KuroCat.exe` 直链，全程无需编译。
2. **智能识别 AI 工具能力**：
   - 客户端自带画图能力时，**AI 直接动手画出无手臂多表情立绘**；
   - 无内置画图能力时，**AI 会按你的照片或描述生成完整生图提示词**，你去即梦/豆包等免费出一张图发回来即可。
3. **自动抠底对齐＋免重启上桌＋一键导出 `.kcat`**：
   - 脚本 `scripts/pack_sprites.py` 自动抠除纯白背景（保护眼白与白衣服不被抠穿）、统一 `448×556`、采样衣袖肤色生成 `manifest.json` 并写入 KuroCat `sprites/` 目录立刻热切换。
   - 支持 `--export-kcat` 直接打成 **`.kcat` 单文件分享包**：别人拿到 `.kcat` 后，只需打开 KuroCat-IP 右键菜单 **「外观 → 导入 .kcat 形象」** 即可一键换装，无需安装 Python 或任何开发工具。

## 依赖准备

```bash
pip install pillow numpy
```

*(多数 AI 助手在检测到缺失时也会自动帮你执行安装。)*
