# KuroCat-IP · 多源 AI 零 Token 进度桥 (`bridge`)

将 **T3 Code**（含 Antigravity / Claude Code / Codex / OpenCode 等多线程）与 **Cherry Studio** 的实时运行状态，以**零 Token 消耗**自动同步给 KuroCat-IP 桌面宠物气泡。

## 数据源

1. **T3 Code 通道**
   - **主通道**：T3 Code MCP Events（`thread.run_settled` / `thread.needs_input` / `thread.input_resolved` / `pr.watch_wake`）。
   - **快照兜底**：每 2 秒拉取一次 `t3_thread_list` / `t3 thread list --json`。
   - **只读鉴权**：启动时通过 `t3 auth session issue --subject mcp-client --scope orchestration:read --ttl 30d --token-only` 获取只读令牌并缓存在 `%APPDATA%\kurocat-ip\t3-token.json`。
2. **Cherry Studio 零 Token 日志监听（`v5.2.0` 新增）**
   - 自动增量读取 `%APPDATA%\CherryStudio\logs\app.*.log`（macOS：`~/Library/Application Support/CherryStudio/logs`，Linux：`~/.config/CherryStudio/logs`）。
   - 仅从文件尾部增量读取新日志（不会重放历史对话），识别 `Starting streaming message`、`streamText started`、`Message completed` 与异常状态码，并带 60 秒失联自动退场看门狗。
   - **独立隔离**：即使电脑里未开启 T3 Code，Cherry Studio 气泡也独立存活。

## 运行与配置

```bash
node bridge/bridge.mjs
```

Windows 开机静默启动：双击 [start-bridge.vbs](./start-bridge.vbs) 或将其放入 `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup`。

### `bridge/bridge.config.json` 主要配置项

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `kurocatUrl` | `http://127.0.0.1:27420/agent/event` | KuroCat-IP 事件接收地址 |
| `lockPort` | `27429` | 本机回环单实例锁端口，防止重复启动多实例互相打架（设 `0` 可关闭） |
| `cherryStudio` | `true` | 是否开启 Cherry Studio 日志监听 |
| `showDone` | `true` | 任务完成时是否显示短暂完成气泡（`false` 时直接静默回到 idle） |
| `doneDisplayMs` | `12000` | 完成/异常气泡展示毫秒数，到期后自动退场且不重复复活 |
| `maxBubbles` | `4` | 同时展示的最大气泡数；超出时保留前 3 个并发起汇总条 |
| `autoType` | `false` | AI 工作时是否连带触发桌宠自动敲键盘动画 |
| `sound` | `false` | `waiting` / `done` / `error` 时是否播放提示音 |

## 状态映射

- `working`：运行中 / 流式回复中
- `waiting`：等待用户确认或输入
- `done`：任务完成（到达 `doneDisplayMs` 后自动退场，记录 `finishedRunId` 防止后续快照重放）
- `error`：运行失败或请求异常（`HTTP >= 400`）
- `idle`：取消、打断或超时失联

桌面气泡会结合前端标签过滤规则自动隐藏 `t3:`、`opencode:`、`cherry:` 等机器会话前缀，直接展示简洁客户端名称与任务标题。

## 单元测试

```bash
node --test scripts/test-t3-bridge.mjs
```
