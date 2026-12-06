---
name: kurocat-avatar-maker
description: |
  KuroCat 桌宠形象工坊：把一张人像照片、宠物照片、卡通吉祥物、二次元角色或文字描述，端到端制作成可直接热加载到 KuroCat 桌宠中的外部形象包（`sprites/{id}/`）或纯参数 3D 宠物皮肤。
  支持三通道出图（自带生图工具自动出图 / 即梦豆包等免费 AI 工具零门槛引导出图 / 纯矢量 3D 捏猫模式），配合内置脚本完成自动抠白底/绿幕去白边、448x556 尺寸统一、肩部/眼部/腮红锚点校准、带锚点网格的预览图生成，以及一键安装并热切换到桌面。
  **当以下情况时使用此 Skill**：
  (1) 用户说「把这张照片/这个人物/我的头像/我家猫做成 KuroCat 桌宠」「给桌宠换上我自己的形象」「做一个我的分身桌宠」
  (2) 用户想把 KuroCat / Bongo Cat 改造成自己/IP形象，但不想折腾 Rust、Node 或 GitHub Actions 编译
  (3) 用户已经生成了 5 张表情图或一张多宫格表情表，需要抠图、对位、打包成 `sprites/{id}/` 形象包并热加载上屏
  (4) 用户想通过简单问答，制作一套可在桌面敲键盘、握鼠标、遮眼隐私、边缘偷看的专属形象
  **不触发**：
  - 用户要修改 KuroCat 的 C++/Rust/TypeScript 底层代码或添加系统级功能
  - 纯静态壁纸、头像海报、长文报告或公众号排版（→ 对应视觉或排版技能）
compatibility: Python 3.10+ (Pillow + NumPy) / KuroCat External Sprite Pack Loader / Optional KuroCat MCP localhost:27420
metadata:
  version: "1.0.0"
  display_name: KuroCat 桌宠形象工坊（零编译换装）
  display_name_en: KuroCat Avatar Maker (Zero-Compile Sprite Pack Studio)
---

# KuroCat 桌宠形象工坊｜零编译做你的专属桌面伙伴

> 一句话：**不改一行代码、不装 Rust/Node，只要 1 个形象包文件夹（5 张去底透明图 + `manifest.json`），3 分钟把你自己、你的 IP 或你的宠物搬上桌面陪你敲键盘。**

---

## 0. 核心工作流（4 步走通，门禁不跳步）

```text
Stage 0 · 形象定位与通道选择（2D 精灵包 vs 3D 矢量皮肤；有无现成图片/生图工具）
   ↓
Stage 1 · 素材获取（生成/收集 5 表情无手臂半身立绘：idle / blink / shy / happy / cross）
   ↓
Stage 2 · 去底对齐与校准（pack_sprites.py 自动抠白底+归一化 448x556+锚点预览图 verification）
   ↓
Stage 3 · 一键落盘与桌面热切换（写入 sprites/<id>/ → MCP reload_sprite_packs + activate）
```

### ⚠️ 核心原理与三条防踩坑铁律（必读）

1. **必须「无手臂（Armless）」立绘**：
   - KuroCat 会在最前面用矢量引擎实时画出**会敲键盘的双手、握鼠标的左手、隐私模式下捂眼睛的双手、贴边偷看的双爪**！
   - 如果底图自带手臂，打字时会变成“四条胳膊/猩猩臂”。因此所有生图提示词与修图检查**必须明确肩膀两侧留白、不画手臂和手掌**。
2. **必须「纯白/单色干净背景」再做外部泛洪抠图**：
   - 切勿使用只按亮度全图删白色的粗暴算法（会把人物眼白、白衬衫一起抠穿！）。
   - 内置 `scripts/pack_sprites.py` 采用 **四角/边缘外部泛洪抠图 + 边缘半透明去白halo算法**，只消融背景，100% 保留人物内部的白色衣物与眼白高光。
3. **不强开错位的 Live2D 眼眶（低门槛保底原则）**：
   - 新生成的外部形象默认 `liveEyesEnabled: false`（原图自带灵动大眼 + 5 张表情切换已足够传神，不会出现错位“漂浮眼球”）；仅当用户提供了精确的 224x278 眼眶多边形坐标时才开启矢量跟鼠标眼珠。

---

## Stage 0 · 形象定位与模式分流（先问清 3 件事）

收到需求后，先做 1 轮极简确认（若用户在首句话里已给出，直接进入对应步骤，不重复啰嗦）：

1. **想做什么模式？**
   - **模式 A｜2D 角色精灵包（最推荐 · 支持真人漫改 / IP 吉祥物 / Q版卡通 / 宠物拟人）**：产出 `sprites/<id>/`，支持 5 表情 + 动态双手打字 + 鼠标握持 + 隐私遮眼 + 贴边偷看 + 腮红粒子。
   - **模式 B｜3D 矢量自定义动物皮肤（零图秒出）**：不需任何图片，直接根据配色、脸型（圆脸/藏狐方脸/虎腮）、耳型（折耳/垂耳/狐耳）生成 JSON，调用 KuroCat MCP `upsert_cat` 立刻在 3D/2D 生效。
2. **素材与生图通道怎么走？**（仅模式 A 需要）
   - **用户已有照片/参考图/分镜图**：直接检查图片是否无手臂、是否多表情；若只有 1 张图，进入出图阶段补齐或复用单图做基础版。
   - **当前环境有内置生图技能/API（如工作区 `image-engine`）**：先生成 `idle` 基准定妆照，再用参考图一致性生成其余 4 个表情（`blink` / `shy` / `happy` / `cross`）。
   - **当前环境无生图 API（免费大众版，零门槛！）**：直接给用户输出复制即用的 **中文/英文双语提示词**（详见 [references/prompt-templates.md](references/prompt-templates.md)），让用户在 **即梦 / 豆包 / 可灵 / ChatGPT / Gemini** 免费生成 1 张四宫格或 5 张单图后把图片拖进对话！
3. **衣袖与手部风格预设**：
   根据角色穿搭选择最匹配的 `armStyle`（后续脚本会自动采样底图颜色兜底）：
   - `short_sleeve`：短袖袖口 + 裸露圆润小手（适合 T 恤、夏装、萌娃、现代风角色，**默认推荐**）
   - `striped_overall`：条纹袖 + 卷边袖口 + 小手（适合背带裤/条纹卫衣）
   - `solid_sleeve`：纯色长袖 + 袖口 + 小手（适合外套、毛衣、卫衣、西装）
   - `sailor`：学院水手服深色长袖 + 蓬松白手套（经典联动风格）
   - `paw`：毛茸茸兽耳/动物前爪（适合把拟人猫狗直接做成 2D 精灵包）

---

## Stage 1 · 准备 5 个标准表情图

目标是得到最多 5 张正面齐腰半身Q版立绘（缺几张也能跑，`blink`/`shy`/`happy`/`cross` 缺失时自动回退 `idle`）：

| 文件名 | 触发场景 | 画面要求（全部必须无手臂、同角度、同比例） |
|---|---|---|
| `idle.webp`（必需） | 平时待机、看鼠标/键盘 | 正面齐腰半身、微笑平静、直视前方、纯白背景、**双肩干净截断无手臂** |
| `blink.webp` | 自动眨眼、打瞌睡、隐私遮眼底图 | 同构图同发型同服装，**温和闭眼** |
| `shy.webp` | 连续打字升温、摸头/捏脸害羞、晕眩 | 同构图，弯眼甜笑 + 脸颊绯红（>`<` 或害羞笑） |
| `happy.webp` | 互动兴奋、超开心连击 | 同构图，闪亮星星眼/月牙大笑 + 开心微张嘴 |
| `cross.webp` | 互动傲娇/戳爪生气、闹别扭 | 同构图，鼓腮嘟嘴 + 皱眉斜眼（傲娇生气） |

> 💡 **免费生图技巧**：先阅读 [references/prompt-templates.md](references/prompt-templates.md)，按用户的生图工具给出「先定妆 `idle`（或 2x2/3x2 表情表），再保持角色一致性」的精确提示词。强烈建议：**如果用户只做 1 张图，先用 `idle` 也能跑通桌面效果；想体验完整生动感再补齐 5 表情。**

---

## Stage 2 · 运行打包脚本完成抠图、归一化与锚点校验

确认素材路径后，执行 `scripts/pack_sprites.py` 完成确定性加工，**绝不用肉眼手算尺寸**：

### 1. 如果用户给了 1~5 张独立图片：

```bash
python "<skill_dir>/scripts/pack_sprites.py" ^
  --id "my-avatar" ^
  --name "我的专属形象" ^
  --emoji "🌟" ^
  --arm-style "short_sleeve" ^
  --idle "path/to/idle.png" ^
  --blink "path/to/blink.png" ^
  --shy "path/to/shy.png" ^
  --happy "path/to/happy.png" ^
  --cross "path/to/cross.png" ^
  --out "./output/my-avatar" ^
  --preview-sheet
```

### 2. 如果用户把 4 格（2x2）或 6 格（3x2）表情表存在了同一张图里：

```bash
python "<skill_dir>/scripts/pack_sprites.py" ^
  --id "my-avatar" ^
  --name "我的专属形象" ^
  --grid "2x2" ^
  --grid-order "idle,blink,shy,happy" ^
  --sheet "path/to/sheet.png" ^
  --out "./output/my-avatar" ^
  --preview-sheet
```

> 常用可选参数：
> - `--bg-mode auto|white|green|none`（默认 `auto` 自动识别四角背景色；若底图已经带透明通道则选 `none` 只做裁边归一化）
> - `--trim-arms`（仅当生图偶发在最左/最右露出明显长袖边缘时的辅助保护提示；优先还是重绘无手臂版最干净）
> - `--sleeve-color "#..."` / `--skin-color "#..."` / `--accent-color "#..."`（覆盖自动采样的袖子、肤色、键盘主题色）
> - `--sh-y 0.60` / `--sh-dx 0.14` / `--eye-y 0.42`（微调肩部与遮眼手位置，单位为 `0~1` 归一化坐标）

### 3. ⚠️ 强制自检门禁（必须用看图检查 `preview_sheet.png`！）

脚本运行后会在输出目录生成 `preview_sheet.png`（把所有表情拼在一起，并用红色十字标出左/右肩点 `shL`/`shR`、蓝色十字标出遮眼点 `eyeL`/`eyeR`、粉色圆标出腮红位置 `cheeks`）。
**你必须在交付/切换前亲自查看 `preview_sheet.png` 并核对 4 项**：
1. 背景是否已抠干净、边缘无锯齿白边、人物内部眼白/白衣服未被误删；
2. 画幅内是否干净**无多余原始手臂**（不会和渲染臂打架）；
3. 各表情头部大小与底边对齐是否一致（眨眼/害羞切换时不出现明显上下跳动）；
4. 红色肩部十字是否大致落在角色左右肩膀连接处、蓝色眼部十字是否落在双眼中点（若明显偏高或偏宽，立即调整 `--eye-y` / `--sh-y` / `--sh-dx` 或微调生成的 `manifest.json` 后重跑验证）。

> 关于 `manifest.json` 的所有字段规格、配色调优和排错细节，按需查阅 [references/manifest-schema.md](references/manifest-schema.md)。

---

## Stage 3 · 安装到 KuroCat 并热切换上屏

检查完 `preview_sheet.png` 后，把形象包写入 KuroCat 数据目录并通知热重载：

```bash
python "<skill_dir>/scripts/pack_sprites.py" ^
  --id "my-avatar" ^
  --name "我的专属形象" ^
  --idle "path/to/idle.png" ^
  ... ^
  --install --activate
```

- `--install` 会自动把形象包复制到本机 KuroCat 目录：
  - Windows：`%APPDATA%\kuro-cat-pet\sprites\<id>\`
  - macOS：`~/Library/Application Support/kuro-cat-pet/sprites/<id>/`
  - Linux：`~/.config/kuro-cat-pet/sprites/<id>/`
- `--activate` 会自动调用本机正在运行的 KuroCat MCP 接口（默认 `http://127.0.0.1:27420/mcp`）执行 `reload_sprite_packs` 并立刻切到新角色！
- 如果本机未开 KuroCat MCP 或用户在另一台电脑安装：
  告知用户把 `<id>/` 文件夹整个拖入上述 `sprites/` 目录后，右键桌宠托盘/菜单切换或重启 KuroCat 即可直接选用。

---

## 常见异常与兜底策略

| 异常情况 | 处理方案 |
|---|---|
| 用户没有生图额度/不会写 Prompt | 走 **模式 A + 无 API 免费引导**：输出复制即用的中文提示词（见 [references/prompt-templates.md](references/prompt-templates.md)），让用户用即梦/豆包/ChatGPT 出完图直接发进来 |
| 用户懒得弄 5 张图，只想马上改个好玩造型 | 走 **模式 B（纯参数 3D 捏猫）**：生成标准 JSON 配置并调用 KuroCat MCP `upsert_cat` 秒级上屏 |
| 角色原图带有明显张开的手臂 | **不要硬打包！**先提醒用局部重绘/擦除/重新提示词去掉手臂，或引导补齐无手臂立绘，否则运行会出现“四只手” |
| 换上桌面后打字袖子颜色和衣服不像 | 检查 `manifest.json` 里的 `armStyle` 与 `sleeveColor` / `sleeveCuffColor`，修改后调用一次 MCP `reload_sprite_packs` 即可实时刷新，无需重启 |
| 换上桌面后发现角色没有出现在列表 | 检查 KuroCat 版本是否已包含外部形象包热加载器，确认目录结构为 `.../sprites/<id>/idle.webp`（文件名必须小写 `idle`），且 `<id>` 仅含小写字母/数字/短横线 |
