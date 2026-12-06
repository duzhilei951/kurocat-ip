# KuroCat · T3 Code 统一进度桥

把 T3 Code 里所有内核（Claude Code / Codex / OpenCode / Antigravity / Cursor 等）的线程状态，统一推给 KuroCat 桌面宠物。

## 数据源

- **主通道**：T3 Code 的 MCP Events（`thread.run_settled` / `thread.needs_input` / `thread.input_resolved` / `pr.watch_wake`）。
- **兜底/种子**：`t3 thread list --json` / `t3_thread_list` 每 2 秒快照一次，覆盖所有 provider 的归一化 `status`。
- **鉴权**：启动时执行 `t3 auth session issue --subject mcp-client --scope orchestration:read --ttl 30d --token-only`，只申请只读权限；令牌缓存在 `%APPDATA%\kurocat-ip\t3-token.json`，24 小时后或 401 时重签。

## 运行

```powershell
node "F:\智能体开发\开源项目\我的开源项目\kurocat-ip\bridge\bridge.mjs"
```

后台隐藏运行：双击或把 `start-bridge.vbs` 放进
`%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup`。

## 状态映射

| T3 状态/事件 | KuroCat |
|---|---|
| running / starting / preparing / queued | working（仅显示状态气泡，不自动敲键盘；如需开启可在 `bridge.config.json` 设 `"autoType": true`） |
| waiting / thread.needs_input | waiting（默认静音，可在 `bridge.config.json` 设 `"sound": true` 开启提示音） |
| thread.input_resolved | working |
| completed | done（默认静音） |
| failed / rolled_back | error（默认静音） |
| interrupted / cancelled | idle |

同一线程用 `t3:<threadId 前 8 位>` 作为气泡会话；超过 4 个活跃线程时，前 3 个单独显示，第 4 个显示合并摘要。

## 限制

- MCP Events 是 T3 Code 当前的扩展协议（2026-07-28），T3 升级后可能变化；CLI 快照会自动兜底。
- CLI 快照只提供线程级状态，不提供「当前正在用哪个工具」；需要工具级细节时要改用 T3 内部 WS（风险更高，未启用）。
- 桥只读 T3，不启动/停止/修改任何线程。
