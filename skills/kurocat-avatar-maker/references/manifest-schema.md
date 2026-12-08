# KuroCat 外部精灵包 `manifest.json` 完整规范

> **说明**：下表中的默认值与路径示例仅代表渲染器与打包脚本的**内置默认实现参数**，不得在未读取对应文件或未运行脚本的情况下当作任意用户输入素材的实测结果。

每个外部 2D 形象包存放在 KuroCat 数据目录的 `sprites/<id>/` 下（默认未指定自定义目录或环境变量时的参考路径）：
- Windows: `%APPDATA%\kuro-cat-pet\sprites\<id>\`
- macOS: `~/Library/Application Support/kuro-cat-pet/sprites/<id>/`
- Linux: `~/.config/kuro-cat-pet/sprites/<id>/`

目录内至少包含 `idle.webp`（或 `.png`），推荐包含 `manifest.json` 与 5 张标准 `448x556` RGBA 透明背景图：`idle`、`blink`、`shy`、`happy`、`cross`。

---

## 1. 常用核心字段（极简包只需要这几个）

| 字段 | 类型 | 说明 | 默认值 |
|---|---|---|---|
| `id` | string | 唯一英文/短横线 ID（不可与 `black`/`ragdoll`/`dafeiyu`/`xiaoxiyue`/`xiaonuangyang` 重名） | 文件夹名 |
| `name` | string | 右键菜单与托盘显示名称（最长 48 字符） | 文件夹名 |
| `emoji` | string | 菜单徽标 Emoji | `"✨"` |
| `armStyle` | string | 手臂袖口渲染风格：`short_sleeve` / `striped_overall` / `solid_sleeve` / `sailor` / `paw` / `paw_only`（纯手掌无上臂，仅在明确不需要手臂时选用） | `"short_sleeve"` |
| `armWidthScale` | number | 可选，手臂/手掌宽度缩放系数（`0.65~1.45`） | `1.0` |
| `outlineWidth` | number | 可选，程序手臂/手掌描边粗细（`1.0~3.5`） | `1.9` |
| `sleeveColor` | CSS 颜色 | 袖口或长袖底色（如 `#688fba`） | 自动采样/默认 |
| `sleeveStripeColor` | CSS 颜色 | 条纹或肉垫高光色（仅 `striped_overall` / `paw`） | `"#eef4fb"` |
| `sleeveCuffColor` | CSS 颜色 | 翻边袖口色（仅 `striped_overall` / `solid_sleeve`） | 同 `sleeveColor` |
| `sleeveOutlineColor` | CSS 颜色 | 袖口描边色 | `"#334155"` |
| `skinColor` | CSS 颜色 | 手掌与前臂主肤色 | `"#fbd0b4"` |
| `skinHighlightColor` | CSS 颜色 | 手掌高光肤色 | `"#ffe8d8"` |
| `skinShadowColor` | CSS 颜色 | 手掌阴影肤色 | `"#eab495"` |
| `skinOutlineColor` | CSS 颜色 | 手掌描边色 | `"#8d5d48"` |
| `accentColor` | CSS 颜色 | 键盘按键呼吸光与状态胶囊主色调 | `"#ff9fc4"` |
| `accentSideColor` | CSS 颜色 | 菜单高亮边框辅助色 | 同 `accentColor` |
| `blushColor` | CSS 颜色 | 角色卡预设腮红主题色 | — |
| `rippleColor` | CSS 颜色 | 打字键盘水波纹颜色 | 同 `accentColor` |
| `particleHeart` | string | 开心连击飘浮表情 1 | `"🧡"` |
| `particleSparkle` | string | 开心连击飘浮表情 2 | `"✨"` |

---

## 2. 身体锚点与比例校准（归一化 `0~1` 坐标，相对 448x556 画布）

| 字段 | 类型 | 说明 | 默认值 |
|---|---|---|---|
| `shL` | `[number, number]` | 左肩关节锚点 `[normX, normY]`，手臂从这里长出 | `[0.36, 0.60]` |
| `shR` | `[number, number]` | 右肩关节锚点 `[normX, normY]` | `[0.64, 0.60]` |
| `eyeL` | `[number, number]` | 左眼中心点 `[normX, normY]`，用于**隐私模式双手捂眼**对齐 | `[0.41, 0.42]` |
| `eyeR` | `[number, number]` | 右眼中心点 `[normX, normY]` | `[0.59, 0.42]` |
| `cheeks` | `[[x1,y1],[x2,y2]]` | 害羞时附加淡淡腮红与斜线的位置（应低于眼睛） | 自动位于眼睛下方 |
| `headTopNormY` | number | 头顶归一化 Y 坐标（决定 AI 对话气泡在头顶的留空位置） | `0.08` |
| `drawW` | number | 2D 舞台绘制逻辑宽度（范围 `180~320`） | `250` |
| `baseCharY` | number | 人物底边基准 Y（范围 `320~430`，越大整体靠下/贴近键盘） | `390` |

---

## 3. 高级选项：Live2D 眼眶追踪（可选）

对于普通用户生成的图片，**强烈建议保持 `liveEyesEnabled: false`**（默认），这样原图眼睛 100% 保持原汁原味不会穿帮。
只有当美工或脚本提供了精细对齐的 `224x278` 基准坐标眼眶轮廓多边形时，才开启：

```json
{
  "liveEyesEnabled": true,
  "eyeIrisPalette": {
    "scleraTop": "#d3c2bb",
    "scleraMid": "#f2e8e4",
    "scleraBottom": "#fcf7f5",
    "outerRing": "#1b0e07",
    "irisTop": "#241209",
    "irisMid": "#4c2614",
    "irisBottom": "#784423",
    "pupil": "rgba(18, 8, 3, 0.94)",
    "lowerGlow": "rgba(186, 118, 66, 0.34)"
  },
  "eyes": [
    {
      "side": -1,
      "ix": 92.5,
      "iy": 106.5,
      "irx": 8.0,
      "iry": 8.0,
      "pts": [[81,105.5],[84,101],[92,99],[99,101],[102,106.5],[100,112],[92.5,114],[84.5,111.5]]
    },
    {
      "side": 1,
      "ix": 133.5,
      "iy": 106.5,
      "irx": 8.0,
      "iry": 8.0,
      "pts": [[124,106.5],[127,101],[134,99],[141.5,101.5],[144.5,106],[141.5,112],[133.5,114],[126,112]]
    }
  ]
}
```
