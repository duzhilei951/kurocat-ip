---
name: kurocat-avatar-maker
description: |
  KuroCat 桌宠形象工坊（小白零门槛版）：把任意照片、宠物照、卡通原图或一句话想法，自动化制作成可直接在 KuroCat 桌宠上敲键盘、握鼠标、隐私捂眼的专属角色（零代码、零编译）。
  即使用户完全不了解软件从哪下载、也不会写代码/提示词，只需安装本技能：AI 会自动检测本机环境与下载状态并引导安装定制版软件，随后智能适配当前智能体环境（有画图能力则直接代画无手臂多表情立绘；无画图能力则按用户描述定制免费生图提示词），最后自动抠白底保眼白、对齐肩眼、写入 `sprites/{id}/` 并热切换（关闭 MCP 也可右键直切）。
  **当以下情况时使用此 Skill**：
  (1) 用户说「帮我做个专属桌宠」「把这张照片/我家宠物/我的形象放到桌面上敲键盘」「刚装了这个技能，怎么开始做我的桌宠？」
  (2) 用户只发来一张照片、一个文字描述，或几张生成好的表情图，想零门槛换掉 KuroCat 默认角色
  (3) 用户想通过人机协同把任意形象快速做成无需 Rust/Node 编译的 `sprites/{id}/` 外部形象包或 3D 矢量猫皮肤
  **不触发**：
  - 用户明确要求修改 KuroCat 底层 Rust / TypeScript 源码
  - 与桌宠无关的海报、PPT、长文排版或普通壁纸生图
compatibility: Python 3.10+ (Pillow + NumPy) / Works with ANY AI Client (WorkBuddy, Cherry Studio, Claude Code, Cursor, etc.) / KuroCat-IP External Sprite Loader
metadata:
  version: "1.3.1"
  display_name: KuroCat 桌宠形象工坊（小白零编译全兼容版）
  display_name_en: KuroCat Avatar Maker (Universal Beginner-Friendly Edition)
---

# KuroCat 桌宠形象工坊｜零门槛人机协同指南

> **核心理念（人机协同）**：做专属桌宠有一套固定工程步骤（出无手臂白底图 → 抠底保眼白 → 按技能预设归一化尺寸 `448×556` → 校准肩眼袖色 → 放入 `sprites/` 热加载）。**这套机械流程由 AI 负责执行，用户只需：① 给出需求（照片 / 一句话 / 现成图）；② 看预览图确认。**

---

## 0. 规则优先级、事实边界与裁决铁律（最高优先级）

当用户输入、静态清单或脚本底层逻辑与规范之间出现任何冲突时，**必须无条件遵守以下 4 条裁决规则**：

1. **准入铁律优先级 > 脚本容错兜底**：
   - Stage 1 的**「纯白 `#FFFFFF` 背景、无网格边框/分割线/文字、正面无手臂、齐胸/齐腰半身、四格头身服装一致」**为硬性准入红线。
   - `pack_sprites.py` 源码中的 `2%` 内缩、`min>=210` 近白归类、`--tolerance` 容差参数**仅用于对「原本符合纯白底要求」的原图处理轻度 JPEG 压缩或边缘锯齿**；**绝不可**用作放行米色（如 `#F5EFE6`）/彩色背景或带网格分割线素材的依据！
   - 若用户要求判定素材能否直接上桌，或明确要求“保留分隔线 / 保留米色（或非纯白）背景”，**必须判定不合规并明确拒绝直接上桌**（说明需去除分割线与文字、统一改回纯白 `#FFFFFF` 背景重出）；**严禁**说“分隔线可自动裁掉”“米色背景无需改动”，更**严禁**误导用户“调大 `--tolerance` 即可保留米色背景”（`--tolerance` 是抠图容差，不是保留背景的参数）。
2. **严格区分「现场事实」vs「脚本实测」vs「技能预设规范/默认常量」**：
   - 仅限用户输入文件或对话里**真实出现的参数/尺寸/路径/描述**，才可当作**用户现场事实**陈述；
   - 仅限本轮**实际执行过脚本后真实返回的 JSON**，才可作为**实测结果**汇报；
   - 以下内容均属**技能内置规范或源码默认值**——引用时必须明确标注**「技能预设规范 / 脚本默认实现值」**，**严禁在未实测或用户输入未提及时混写成用户素材特征、实测细节或本机现场事实**：
     - 画布规范 `448×556` RGBA WebP、内部缩放上限 `1152`、2% 内缩、`calibrate_manifest` 默认范围与偏移（如 `cx±0.09`、`22%` 混白、`#eef4fb`、`drawW=250`、`baseCharY=390`）、占位预览图尺寸、`--arm-style` 风格映射、技能版本号、GitHub/`KuroCat.exe` 下载直链以及各平台默认目录模板。
3. **安装状态以真实 `installedDir` 与 `mcpResult.status` 为准**：
   - 文档中的各平台路径模板（如 Windows `%APPDATA%\...`、macOS `~/Library/Application Support/...`、Linux `~/.config/...`）**仅是无环境变量覆盖时的参考路径**，实际目录可能因 `XDG_CONFIG_HOME`、`--sprites-dir`、`--out` 或环境隔离而不同（例如 `/home/me/.kuro-cat-pet/sprites/...`）。
   - **只要脚本无报错且返回了具体 `installedDir` 与 `status: "installed_manual_switch"`（或 `"reloaded"`），一律判定“形象包已成功写入磁盘”**；**严禁**仅因 `installedDir` 与示例模板不同而误判“路径不对 / 没装上 / 必须重跑”。
4. **唯一合法返工路径（禁止橡皮擦涂白/手擦白边）**：
   - 若原图存在**残余手臂、非纯白/米色背景、网格分隔线或四格不一致**：唯一合法路径是**调整出图提示词重新生成无手臂纯白底图**；
   - 若原本为纯白底图但存在**边缘轻微灰白毛边**：唯一合法路径是**通过 `--tolerance`（如 `54`~`65`）或 `--bg-mode white` 重跑脚本**（或换干净纯白底图）；
   - **严禁**建议用户“自己用橡皮擦涂成纯白重打包、不用重画整张图”或“手工擦除手臂/白边”。

---

## Stage 0 · 环境体检与引导（仅在需执行本机操作时运行）

收到需要实际落地打包/上桌的请求时，**在具备命令执行权限的环境里可先运行环境体检脚本**（若当前仅为纯文本/静态素材规则审查且未执行脚本，**严禁假装已运行体检或替用户编造 `depsOk` / `kurocatInstalledBefore` / `mcpReachable` / 已有形象包数等结果**）：

```bash
python "<skill_dir>/scripts/pack_sprites.py" --check-env
```

根据脚本**真实返回的 JSON** 对号入座回应（**绝不丢给小白一堆命令行参数**）：

1. **检查软件是否就位（`kurocatInstalledBefore` / `mcpReachable`）**：
   - 若用户本机尚未检测到 KuroCat：
     立刻用通俗大白话告诉他先去下载定制版软件（无需编译，下载打开即用）：
     - 发布主页（含最新安装包与技能说明）：`https://github.com/duzhilei951/kurocat-ip/releases/latest`
     - Windows 免安装单文件直链：`https://github.com/duzhilei951/kurocat-ip/releases/latest/download/KuroCat.exe`
     - 并贴心说明：**「你可以顺手点击下载并打开 `KuroCat.exe`（基于开源 MIT 项目 `qianyiai/KuroCat` 衍生，支持随时在菜单开关 MCP，安全免费）；与此同时，把你的照片、想法或素材发给我，我先同步帮你把形象包做好！」**
   - 若已检测到软件正在运行：直接告知「已检测到桌宠就绪，待会儿做好可以直接帮你换上去！」
2. **检查依赖（`depsOk`）**：
   - 若为 `false`，直接替用户执行 `installDepsCmd`（`pip install pillow numpy`），或提示用户确认后一键安装。

---

## Stage 1 · 零门槛接需求与智能体生图兼容路由

不要逼用户回答「`armStyle` 选什么」「做 2x2 还是 5 张」「怎么抠图」这类技术问题！
**用户只要给出以下任意 1 种输入即可开跑**，其余字段（如角色 ID、英文标识、袖子款式）由 AI 根据画面自动推断：

| 用户给的输入 | AI 的判断与自动路线 |
|---|---|
| **情况 A：发了做好的 `2x2` / `3x2` 宫格或 4~5 张独立表情图** | 直接进入 **Stage 2**（脚本拆图、抠图、归一化、出预览）。 |
| **情况 B：只发了 1 张生活照 / 自拍 / 宠物照 / 卡通图** | **千万不要把原始生活照直接当精灵图硬塞进脚本！**先走下方「生图兼容探测」把它变成**纯白底、无手臂 Q 版半身多表情图**。 |
| **情况 C：什么图都没有，只给了一句话描述**（例如「做个戴眼镜穿黑卫衣的短发男孩」） | 同样走下方「生图兼容探测」，按这句话直接生成角色图，或问用户要不要补充穿搭/配色细节（最多问 1 句）。 |
| **情况 D：不想画图，只想立刻改个可爱小猫/藏狐/卡皮巴拉** | 走 **轻量 3D 矢量路线**：直接按外貌构造 JSON，通过 KuroCat MCP `upsert_cat` 秒级上屏（零图片）。 |

### 🌟 多智能体生图能力兼容协议（关键！）

当需要从「照片」或「文字描述」创作标准底图（Stage 1）时，**按当前 AI 客户端的实际能力自动切换策略**：

1. **优先轨道｜如果当前智能体具备生图能力**（例如 **WorkBuddy 内置画图工具**、工作区 `image-engine`、Cherry Studio / Claude / Cursor 中已接入的生图 MCP / 图像生成工具）：
   - **直接由你（AI）动手帮用户画，绝不推给用户自己去第三方网站折腾！**
   - 有用户参考图时：以参考图为主体垫图，生成一张 **2×2 四宫格（或先定妆 `idle` 再依次改 `blink` / `shy` / `happy` / `cross`）**。
   - **出图生图自审（必守 3 条铁律）**：
     1. **必须无手臂 + 严格正面对称（Armless Strict Front View）**：严格正面平视居中构图（**禁止 3/4 侧身/侧脸**），双肩两侧干净收束，**长发自然垂落于双肩后方**（避免大面积披肩长发盖住肩部外缘），**绝对不能出现左右胳膊或手掌**（否则上桌后与程序实时渲染的动态双手打架变成“四只手”）。
     2. **竖向齐腰半身（防沉进键盘）**：**头部约占人物高度 45%~55%**，必须留出清晰脖颈、完整双肩以及胸部以下的衣摆躯干（供桌宠放在键盘后面遮挡）；切忌画成“大头+极窄领口”，否则上桌后下巴和肩膀会陷进键盘里、手臂长在脸上！
     3. **纯白背景（`#FFFFFF`）+ 无网格边框**：宫格之间留足纯白空隙，不画分割线、气泡或文字，方便脚本自动拆图与保护眼白/白衣完好无损。
   - 画完后你亲自看一眼生成结果：如果仍带了明显手臂或背景太杂，主动调整提示词重画一次，直到干净满意再交给用户确认或直接进入 Stage 2！

2. **保底轨道｜如果当前智能体纯文本、没有任何生图工具/API**：
   - 不要扔给用户一个带 `{角色描述}` 占位符的半成品模板！
   - 立刻阅读 [references/prompt-templates.md](references/prompt-templates.md)，**结合用户刚刚发的照片外貌细节或文字描述，替他写好一段 100% 可直接复制的专属中文提示词**，告诉他去 **即梦 / 豆包 / ChatGPT / Gemini**（均可免费出图）粘贴＋上传照片生成一张 `2x2` 四宫格，下载后直接拖回对话框就行。

---

## Stage 2 · 自动化抠底、对齐、校准与视觉门禁

拿到纯白底无手臂角色图（单张 / 多张 / 宫格）后，AI 自动完成全部技术处理：

### 1. 自动推断配置（无需让用户手写 JSON）
- `armStyle`：观察角色穿着自动匹配完整手臂（渲染器已内置肩根羽化防穿帮）——T 恤/夏装选 `short_sleeve`、条纹衫/背带裤选 `striped_overall`、纯色卫衣/外套/长袖古风/礼服选 `solid_sleeve`、水手服选 `sailor`、毛绒宠物选 `paw`；仅当用户明确要求“只露趴桌小手/无胳膊”或极特殊大侧身完全露不出肩膀时，才使用 `paw_only`。
- `liveEyesEnabled`：默认保持 `false`（100% 保留原图灵动大眼 + 多表情切换，绝不出现错位漂浮眼珠）。

### 2. 一键打包与锚点可视化预览

- **宫格图模式（如 2×2 四宫格）**：
```bash
python "<skill_dir>/scripts/pack_sprites.py" --id "<auto_id>" --name "<角色名>" --arm-style "<style>" --grid "2x2" --grid-order "idle,blink,shy,happy" --sheet "<sheet_path>" --out "<work_dir>/<auto_id>" --preview-sheet
```
- **独立文件模式（1~5 张均可，缺哪张都会自动回退 `idle`）**：
```bash
python "<skill_dir>/scripts/pack_sprites.py" --id "<auto_id>" --name "<角色名>" --arm-style "<style>" --idle "<idle_path>" [--blink ...] [--shy ...] [--happy ...] [--cross ...] --out "<work_dir>/<auto_id>" --preview-sheet
```

### 3. ⚠️ 结构化质检闭环 + 视觉验收（看 `diagnostics` 与 `preview_sheet.png`！）
运行完后，**先检查脚本返回的 JSON `diagnostics[]` 与 `qualityOk`，再读取检查 `preview_sheet.png`**：
- **机器可读自愈闭环（建议加 `--strict`）**：
  - `NON_PURE_WHITE_SOURCE_BG`（角部底色偏米黄/彩色而非纯白 `#FFFFFF`）：若正在做合规审查或用户要求保留非白底，必须判定不合规并要求重新出纯白 `#FFFFFF` 底图（不得当成合规输入放行）。
  - `BG_NOT_TRANSPARENT`（边缘仍有不透明背景）：脚本会先尝试自动提升容差到 `54` 自修一次（见 `autoRepairs`）；若仍报错，仅当原图本身确为纯白底（仅轻微压缩或灰白毛边）时可加 `--tolerance 54~65` 或 `--bg-mode white` 重跑脚本；若仍无效或原图本非纯白底，必须重新生成纯白 `#FFFFFF` 底图，**禁止建议手工橡皮擦涂白**。
  - `SHOULDER_CLIPPING_RISK`（肩锚点偏低贴近键盘）：追加 `--base-char-y 350`（或更低至 `320`）把人物上移再重跑；若仅是 Q 版大头不想露长胳膊且用户同意，改用 `--arm-style paw_only`。
  - `SKIN_COLOR_SUSPECT`（自动肤色偏冷，疑误采发色/帽色）：人工确认手部色块，必要时传 `--skin-color #fbd0b4` 覆盖。
  - `TINY_SUBJECT`（主体过小）：裁切掉多余留白后重跑。
- **视觉检查关键确认点**：
  1. 背景是否已透明干净，人物眼白与白色衣物是否完好无空洞（纯白底灰白毛边只用 `--tolerance` / `--bg-mode` 重跑，禁手工擦白）；
  2. 画幅内是否干净无多余原始手臂（出现残余手臂必须修改提示词重新生图，禁止建议局部橡皮擦涂抹代替重画）；
  3. 红色十字（`shL`/`shR`）是否落在脖颈下方的真实肩膀两侧、蓝色十字（`eyeL`/`eyeR`）是否贴近双眼瞳孔高度（若偏位立即用 `--eye-y` / `--sh-y` 微调重跑）；
  4. **防挡键盘门禁（看橙色虚线 `KB TOP`！）**：橙色虚线 `KB TOP` 代表桌面键盘最上沿。**人物下巴、衣领与红色肩十字（`shL`/`shR`）必须明显高出 `KB TOP` 虚线**，只留胸腰下摆自然落在虚线下方。

---

## Stage 3 · 一键装入桌宠并完成切换（MCP 开关全兼容）

确认无误后，执行一键落盘与激活：

```bash
python "<skill_dir>/scripts/pack_sprites.py" ... --install --activate
# 如需同时导出可分享给朋友一键导入的 .kcat 包：
# python "<skill_dir>/scripts/pack_sprites.py" ... --install --activate --export-kcat "<work_dir>/<auto_id>.kcat"
```

- **默认参考路径模板**（未指定 `--sprites-dir` 且无环境变量覆盖时，仅为默认位置示例，**实际落盘位置一律以脚本返回的 `installedDir` 为准**）：Windows 默认 `%APPDATA%\kuro-cat-pet\sprites\<id>\`、macOS 默认 `~/Library/Application Support/kuro-cat-pet/sprites/<id>/`、Linux 默认 `~/.config/kuro-cat-pet/sprites/<id>/`。
- 如用户想分享自己做好的形象给别人，可直接导出 `.kcat` 包（也可在桌宠「角色外观 → 导出分享包」一键导出），别人只需在桌宠「角色外观 → 导入 .kcat」中选择该文件即可秒切上桌。
- **状态判定唯一标准（与路径模板无关）**：
  - **若脚本返回 `status: "reloaded"`**：已写入 `installedDir` 并热切换生效；
  - **若脚本返回 `status: "installed_manual_switch"`（无论 `installedDir` 路径是否与上述默认模板一致）**：**文件已确定成功写入 `installedDir`，无需重跑落盘！** 此时只需告知用户具体的 `installedDir` 路径，并引导其：**「形象包已经放入该目录就绪！当前仅因未通过 MCP 自动热切换，打开（或右键点击）桌宠的设置菜单，直接点选你的新形象卡片就能立刻上桌，全程不用重启也不用编译！」**

---

## 备选轨道 · 零生图 3D 参数猫直捏（`parametric_cat` via MCP）

当用户**发来真实猫咪照片想要 3D 立体效果**，或**当前环境无法出图 / 2D 抠图反复不过 `BG_NOT_TRANSPARENT`** 时，可直接走零生图稳定路线：
1. 调用本地 KuroCat MCP（`http://127.0.0.1:27420/mcp`）的 `get_cat_schema_guide` 读取合法毛色、花纹、耳型、尾巴、斑纹与饰品枚举；
2. 根据猫咪照片或用户描述，调用 `upsert_custom_cat` 写入 3D 参数配置并自动切换上桌（零抠图残边、零手臂穿帮，且原生支持 3D 敲键与握鼠标）。

---

## 参考资料按需加载
- 免费出图参考词库与防废片技巧：[references/prompt-templates.md](references/prompt-templates.md)
- `manifest.json` 锚点微调与配色全字段表：[references/manifest-schema.md](references/manifest-schema.md)
- 自动化打包测试集：[evals/evals.json](evals/evals.json)
