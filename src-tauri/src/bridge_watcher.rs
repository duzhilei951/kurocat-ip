use crate::mcp::{sanitize_direct_agent_event, AgentCompanionEvent};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{BufRead, BufReader, Read, Seek, SeekFrom, Write};
use std::net::{SocketAddr, TcpStream};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const EXTERNAL_BRIDGE_LOCK_PORT: u16 = 27429;
const POLL_INTERVAL_MS: u64 = 1500;
const SNAPSHOT_INTERVAL_MS: u64 = 2000;
const MAX_EVENT_AGE_MS: u64 = 60_000;
const DONE_DISPLAY_MS: u64 = 5_000;
const STALE_IDLE_RETIRE_MS: u64 = 12 * 60 * 1000;
const CHERRY_STALE_MS: u64 = 45_000;
const TOKEN_REFRESH_BEFORE_MS: u64 = 25 * 24 * 3600 * 1000;

static WATCHER_STARTED: AtomicBool = AtomicBool::new(false);

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn home_dir() -> Option<PathBuf> {
    #[cfg(windows)]
    {
        std::env::var_os("USERPROFILE")
            .or_else(|| std::env::var_os("HOME"))
            .map(PathBuf::from)
    }
    #[cfg(not(windows))]
    {
        std::env::var_os("HOME").map(PathBuf::from)
    }
}

fn app_data_dir() -> Option<PathBuf> {
    #[cfg(windows)]
    {
        std::env::var_os("APPDATA")
            .map(PathBuf::from)
            .or_else(|| home_dir().map(|h| h.join("AppData").join("Roaming")))
    }
    #[cfg(target_os = "macos")]
    {
        home_dir().map(|h| h.join("Library").join("Application Support"))
    }
    #[cfg(all(not(windows), not(target_os = "macos")))]
    {
        std::env::var_os("XDG_CONFIG_HOME")
            .map(PathBuf::from)
            .or_else(|| home_dir().map(|h| h.join(".config")))
    }
}

fn t3_home_dir() -> Option<PathBuf> {
    std::env::var_os("T3CODE_HOME")
        .map(PathBuf::from)
        .or_else(|| home_dir().map(|h| h.join(".t3")))
}

fn external_bridge_active() -> bool {
    let addr: SocketAddr = ([127, 0, 0, 1], EXTERNAL_BRIDGE_LOCK_PORT).into();
    TcpStream::connect_timeout(&addr, Duration::from_millis(60)).is_ok()
}

fn parse_loopback_host_port(origin: &str) -> Option<(String, u16)> {
    let trimmed = origin.trim().trim_end_matches('/');
    let rest = trimmed
        .strip_prefix("http://")
        .or_else(|| trimmed.strip_prefix("https://"))?;
    let host_port = rest.split('/').next()?;
    let (host, port_str) = host_port.rsplit_once(':')?;
    let port = port_str.parse::<u16>().ok()?;
    let clean_host = host.trim_matches(|c| c == '[' || c == ']');
    if matches!(clean_host, "127.0.0.1" | "localhost" | "::1") {
        Some((clean_host.to_string(), port))
    } else {
        None
    }
}

fn decode_chunked_body(raw: &[u8]) -> Option<Vec<u8>> {
    let mut pos = 0usize;
    let mut out = Vec::new();
    while pos < raw.len() {
        let rel_end = raw[pos..].windows(2).position(|w| w == b"\r\n")?;
        let size_line = std::str::from_utf8(&raw[pos..pos + rel_end]).ok()?.trim();
        let hex_part = size_line.split(';').next()?.trim();
        let chunk_len = usize::from_str_radix(hex_part, 16).ok()?;
        pos += rel_end + 2;
        if chunk_len == 0 {
            return Some(out);
        }
        if pos + chunk_len > raw.len() {
            return None;
        }
        out.extend_from_slice(&raw[pos..pos + chunk_len]);
        pos += chunk_len;
        if raw.get(pos..pos + 2) == Some(b"\r\n") {
            pos += 2;
        }
    }
    Some(out)
}

fn http_post_json(
    origin: &str,
    path: &str,
    headers: &[(&str, &str)],
    body: &str,
) -> Result<(u16, String), String> {
    let (host, port) = parse_loopback_host_port(origin)
        .ok_or_else(|| format!("non-loopback origin: {origin}"))?;
    let addr: SocketAddr = if host == "::1" {
        ([0, 0, 0, 0, 0, 0, 0, 1], port).into()
    } else {
        ([127, 0, 0, 1], port).into()
    };
    let mut stream = TcpStream::connect_timeout(&addr, Duration::from_secs(2))
        .map_err(|e| format!("connect failed: {e}"))?;
    let _ = stream.set_read_timeout(Some(Duration::from_secs(6)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(3)));

    let mut req = format!(
        "POST {path} HTTP/1.1\r\nHost: {host}:{port}\r\nConnection: close\r\nContent-Length: {}\r\n",
        body.len()
    );
    for (k, v) in headers {
        req.push_str(k);
        req.push_str(": ");
        req.push_str(v);
        req.push_str("\r\n");
    }
    req.push_str("\r\n");
    req.push_str(body);

    stream
        .write_all(req.as_bytes())
        .map_err(|e| format!("write failed: {e}"))?;

    let mut resp = Vec::new();
    stream
        .read_to_end(&mut resp)
        .map_err(|e| format!("read failed: {e}"))?;

    let sep = resp
        .windows(4)
        .position(|w| w == b"\r\n\r\n")
        .ok_or_else(|| "malformed HTTP response".to_string())?;
    let head_str = String::from_utf8_lossy(&resp[..sep]);
    let body_raw = &resp[sep + 4..];

    let mut lines = head_str.lines();
    let status_line = lines.next().unwrap_or("");
    let status = status_line
        .split_whitespace()
        .nth(1)
        .and_then(|s| s.parse::<u16>().ok())
        .unwrap_or(0);

    let mut is_chunked = false;
    for line in lines {
        if let Some((k, v)) = line.split_once(':') {
            if k.trim().eq_ignore_ascii_case("transfer-encoding")
                && v.to_ascii_lowercase().contains("chunked")
            {
                is_chunked = true;
            }
        }
    }

    let decoded = if is_chunked {
        decode_chunked_body(body_raw).unwrap_or_else(|| body_raw.to_vec())
    } else {
        body_raw.to_vec()
    };
    Ok((status, String::from_utf8_lossy(&decoded).to_string()))
}

fn provider_name(id: &str) -> String {
    let lower = id.to_ascii_lowercase();
    if lower.contains("claude") {
        "Claude".to_string()
    } else if lower.contains("codex") {
        "Codex".to_string()
    } else if lower.contains("antigravity") {
        "Antigravity".to_string()
    } else if lower.contains("opencode") {
        "OpenCode".to_string()
    } else if lower.contains("cursor") {
        "Cursor".to_string()
    } else if lower.contains("gemini") {
        "Gemini".to_string()
    } else if lower.contains("qoder") {
        "Qoder".to_string()
    } else if lower.contains("kiro") {
        "Kiro".to_string()
    } else if lower.contains("grok") {
        "Grok".to_string()
    } else {
        let first = id.split(['_', '-']).next().unwrap_or("").trim();
        if first.is_empty() {
            "T3".to_string()
        } else {
            first.to_string()
        }
    }
}

fn is_opaque_id(raw: &str) -> bool {
    let s = raw.trim();
    if s.is_empty() {
        return true;
    }
    let lower = s.to_ascii_lowercase();
    if lower.starts_with("t3:") || lower.starts_with("opencode:") || lower.starts_with("cherry:") {
        return true;
    }
    if s.len() >= 16 && s.chars().all(|c| c.is_ascii_hexdigit() || c == '-') {
        return true;
    }
    if s.len() >= 18
        && !s.contains(' ')
        && s.contains('-')
        && s.chars().filter(|c| c.is_ascii_digit()).count() >= 4
    {
        return true;
    }
    false
}

fn short_title(title: &str, provider: &str) -> String {
    let clean: String = title.split_whitespace().collect::<Vec<_>>().join(" ");
    if clean.is_empty() || is_opaque_id(&clean) {
        return provider.to_string();
    }
    let chars: Vec<char> = clean.chars().collect();
    if chars.len() <= 26 {
        clean
    } else {
        let head: String = chars.into_iter().take(25).collect();
        format!("{head}…")
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
enum ClientStatus {
    Error,
    Waiting,
    Working,
    Done,
    Idle,
}

impl ClientStatus {
    fn as_str(&self) -> &'static str {
        match self {
            Self::Error => "error",
            Self::Waiting => "waiting",
            Self::Working => "working",
            Self::Done => "done",
            Self::Idle => "idle",
        }
    }

    fn rank(&self) -> u8 {
        match self {
            Self::Error => 0,
            Self::Waiting => 1,
            Self::Working => 2,
            Self::Done => 3,
            Self::Idle => 4,
        }
    }
}

#[derive(Clone, Debug)]
struct TrackedState {
    source_kind: &'static str,
    provider: String,
    title: String,
    status: ClientStatus,
    active_run_id: String,
    done_at: u64,
    suppress_done: bool,
    event_at: u64,
    last_seen_at: u64,
}

#[derive(Default)]
struct CherryCtx {
    active: bool,
    active_agent_session: bool,
    last_model: String,
    last_activity_at: u64,
    file_path: Option<PathBuf>,
    offset: u64,
    partial: String,
}

struct T3Client {
    origin: Option<String>,
    token: Option<String>,
    token_issued_at: u64,
    cursors: HashMap<String, Value>,
    last_token_attempt_at: u64,
}

impl T3Client {
    fn new() -> Self {
        Self {
            origin: None,
            token: None,
            token_issued_at: 0,
            cursors: HashMap::new(),
            last_token_attempt_at: 0,
        }
    }

    fn load_origin(&mut self) -> Option<String> {
        let rt_path = t3_home_dir()?.join("userdata").join("server-runtime.json");
        let raw = fs::read_to_string(rt_path).ok()?;
        let val: Value = serde_json::from_str(raw.trim_start_matches('\u{feff}')).ok()?;
        if let Some(orig) = val.get("origin").and_then(|v| v.as_str()) {
            self.origin = Some(orig.to_string());
            return self.origin.clone();
        }
        let host = val.get("host").and_then(|v| v.as_str())?;
        let port = val.get("port").and_then(|v| v.as_u64())?;
        let orig = format!("http://{host}:{port}");
        self.origin = Some(orig.clone());
        Some(orig)
    }

    fn token_cache_path() -> Option<PathBuf> {
        app_data_dir().map(|d| d.join("kurocat-ip").join("t3-token.json"))
    }

    fn ensure_token(&mut self, force: bool) -> Option<String> {
        let now = now_ms();
        if !force {
            if let Some(tok) = &self.token {
                if now.saturating_sub(self.token_issued_at) < TOKEN_REFRESH_BEFORE_MS {
                    return Some(tok.clone());
                }
            }
            if let Some(path) = Self::token_cache_path() {
                if let Ok(raw) = fs::read_to_string(&path) {
                    if let Ok(val) = serde_json::from_str::<Value>(raw.trim_start_matches('\u{feff}'))
                    {
                        let tok = val.get("token").and_then(|v| v.as_str()).unwrap_or("");
                        let issued = val.get("issuedAt").and_then(|v| v.as_u64()).unwrap_or(0);
                        if !tok.is_empty() && now.saturating_sub(issued) < TOKEN_REFRESH_BEFORE_MS {
                            self.token = Some(tok.to_string());
                            self.token_issued_at = issued;
                            return self.token.clone();
                        }
                    }
                }
            }
        }

        if !force && now.saturating_sub(self.last_token_attempt_at) < 30_000 {
            return None;
        }
        self.last_token_attempt_at = now;

        let t3_home = t3_home_dir()?;
        #[cfg(windows)]
        let t3_bin = t3_home.join("bin").join("t3.cmd");
        #[cfg(not(windows))]
        let t3_bin = t3_home.join("bin").join("t3");

        if !t3_bin.is_file() {
            return None;
        }

        let mut cmd = {
            #[cfg(windows)]
            {
                use std::os::windows::process::CommandExt;
                let comspec = std::env::var_os("ComSpec").unwrap_or_else(|| "cmd.exe".into());
                let mut c = Command::new(comspec);
                c.arg("/c").arg(&t3_bin);
                c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
                c
            }
            #[cfg(not(windows))]
            {
                Command::new(&t3_bin)
            }
        };

        let out = cmd
            .args([
                "auth",
                "session",
                "issue",
                "--subject",
                "mcp-client",
                "--scope",
                "orchestration:read",
                "--ttl",
                "30d",
                "--token-only",
            ])
            .output()
            .ok()?;

        if !out.status.success() {
            return None;
        }
        let stdout = String::from_utf8_lossy(&out.stdout);
        let tok = stdout
            .split_whitespace()
            .find(|part| part.starts_with("eyJ") && part.len() > 20)?
            .trim()
            .to_string();

        self.token = Some(tok.clone());
        self.token_issued_at = now;
        if let Some(cache_path) = Self::token_cache_path() {
            if let Some(parent) = cache_path.parent() {
                let _ = fs::create_dir_all(parent);
            }
            let payload = json!({ "token": tok, "issuedAt": now });
            let _ = fs::write(cache_path, payload.to_string());
        }
        self.token.clone()
    }

    fn mcp_call(&mut self, method: &str, params: Value, name: Option<&str>) -> Option<Value> {
        let origin = self.origin.clone().or_else(|| self.load_origin())?;
        let token = self.ensure_token(false)?;
        let mut p = params;
        if let Some(obj) = p.as_object_mut() {
            obj.insert(
                "_meta".to_string(),
                json!({
                    "io.modelcontextprotocol/protocolVersion": "2026-07-28",
                    "io.modelcontextprotocol/clientCapabilities": {},
                }),
            );
        }
        let req_body = json!({
            "jsonrpc": "2.0",
            "id": (now_ms() & 0x7fff_ffff) as u64,
            "method": method,
            "params": p,
        })
        .to_string();

        let do_req = |orig: &str, tok: &str| {
            let auth = format!("Bearer {tok}");
            let mut hdrs = vec![
                ("Content-Type", "application/json"),
                ("Accept", "application/json, text/event-stream"),
                ("Authorization", auth.as_str()),
                ("mcp-method", method),
                ("mcp-protocol-version", "2026-07-28"),
            ];
            if let Some(n) = name {
                hdrs.push(("mcp-name", n));
            }
            http_post_json(orig, "/mcp", &hdrs, &req_body)
        };

        let res = match do_req(&origin, &token) {
            Ok(r) => r,
            Err(_) => {
                let refreshed_orig = self.load_origin()?;
                do_req(&refreshed_orig, &token).ok()?
            }
        };

        let (status, raw_body) = if res.0 == 401 {
            let fresh_tok = self.ensure_token(true)?;
            let cur_orig = self.origin.as_deref().unwrap_or(&origin);
            do_req(cur_orig, &fresh_tok).ok()?
        } else {
            res
        };

        if status < 200 || status >= 300 {
            return None;
        }
        let parsed: Value = serde_json::from_str(&raw_body).ok()?;
        if parsed.get("error").is_some() {
            return None;
        }
        parsed.get("result").cloned()
    }
}

fn status_from_snapshot(raw: &str) -> ClientStatus {
    match raw.trim().to_ascii_lowercase().as_str() {
        "working" | "running" | "starting" | "preparing" | "queued" => ClientStatus::Working,
        "waiting" => ClientStatus::Waiting,
        "completed" => ClientStatus::Done,
        "error" | "failed" | "interrupted" => ClientStatus::Error,
        _ => ClientStatus::Idle,
    }
}

fn apply_t3_event(name: &str, ev: &Value, states: &mut HashMap<String, TrackedState>, now: u64) {
    let payload = ev.get("payload").unwrap_or(ev);
    let thread_id = payload
        .get("threadId")
        .or_else(|| ev.get("threadId"))
        .and_then(|v| v.as_str())
        .unwrap_or("default");
    let key = format!("t3:{thread_id}");
    let prev = states.get(&key);

    let prov = payload
        .get("providerKind")
        .or_else(|| payload.get("provider"))
        .and_then(|v| v.as_str())
        .map(provider_name)
        .unwrap_or_else(|| prev.map(|p| p.provider.clone()).unwrap_or_else(|| "T3".into()));

    let raw_title = payload
        .get("threadTitle")
        .or_else(|| payload.get("title"))
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let title = if !raw_title.is_empty() {
        short_title(raw_title, &prov)
    } else {
        prev.map(|p| p.title.clone()).unwrap_or_else(|| prov.clone())
    };
    let run_id = payload
        .get("runId")
        .and_then(|v| v.as_str())
        .map(String::from)
        .unwrap_or_else(|| prev.map(|p| p.active_run_id.clone()).unwrap_or_default());

    let outcome = payload
        .get("outcome")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_ascii_lowercase();

    match name {
        "thread.run_settled" => {
            let status = if matches!(outcome.as_str(), "failed" | "error") {
                ClientStatus::Error
            } else {
                ClientStatus::Done
            };
            let suppress = prev.map(|p| p.suppress_done).unwrap_or(false) && status == ClientStatus::Done;
            states.insert(
                key,
                TrackedState {
                    source_kind: "t3",
                    provider: prov,
                    title,
                    status,
                    active_run_id: run_id,
                    done_at: now,
                    suppress_done: suppress,
                    event_at: now,
                    last_seen_at: now,
                },
            );
        }
        "thread.needs_input" => {
            states.insert(
                key,
                TrackedState {
                    source_kind: "t3",
                    provider: prov,
                    title,
                    status: ClientStatus::Waiting,
                    active_run_id: run_id,
                    done_at: 0,
                    suppress_done: false,
                    event_at: now,
                    last_seen_at: now,
                },
            );
        }
        "thread.input_resolved" => {
            states.insert(
                key,
                TrackedState {
                    source_kind: "t3",
                    provider: prov,
                    title,
                    status: ClientStatus::Working,
                    active_run_id: run_id,
                    done_at: 0,
                    suppress_done: false,
                    event_at: now,
                    last_seen_at: now,
                },
            );
        }
        _ => {}
    }
}

fn apply_t3_snapshot(threads: &[Value], states: &mut HashMap<String, TrackedState>, now: u64) {
    let mut seen_keys = std::collections::HashSet::new();
    for t in threads {
        let Some(tid) = t.get("threadId").and_then(|v| v.as_str()) else {
            continue;
        };
        let key = format!("t3:{tid}");
        seen_keys.insert(key.clone());

        let prov = t
            .get("providerKind")
            .or_else(|| t.get("providerInstanceId"))
            .or_else(|| t.get("provider"))
            .and_then(|v| v.as_str())
            .map(provider_name)
            .unwrap_or_else(|| "T3".to_string());
        let raw_title = t.get("title").and_then(|v| v.as_str()).unwrap_or("");
        let title = short_title(raw_title, &prov);
        let settled = t.get("settled").and_then(|v| v.as_bool()).unwrap_or(false);
        let mut next_status = status_from_snapshot(
            t.get("workState")
                .or_else(|| t.get("status"))
                .and_then(|v| v.as_str())
                .unwrap_or(""),
        );
        if next_status == ClientStatus::Waiting && settled {
            next_status = ClientStatus::Idle;
        }
        let run_id = t
            .get("activeRunId")
            .or_else(|| t.get("latestRunId"))
            .or_else(|| t.get("runId"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();

        if let Some(prev) = states.get(&key).cloned() {
            let is_new_run = !run_id.is_empty() && run_id != prev.active_run_id;
            let was_retired = matches!(prev.status, ClientStatus::Done | ClientStatus::Error | ClientStatus::Idle);
            if was_retired && matches!(next_status, ClientStatus::Done | ClientStatus::Error | ClientStatus::Idle) && !is_new_run {
                let mut kept = prev;
                kept.last_seen_at = now;
                if !title.is_empty() {
                    kept.title = title;
                }
                states.insert(key, kept);
                continue;
            }
            let done_at = if matches!(next_status, ClientStatus::Done | ClientStatus::Error) {
                if prev.status != next_status { now } else { prev.done_at }
            } else {
                0
            };
            states.insert(
                key,
                TrackedState {
                    source_kind: "t3",
                    provider: prov,
                    title,
                    status: next_status,
                    active_run_id: if run_id.is_empty() { prev.active_run_id } else { run_id },
                    done_at,
                    suppress_done: false,
                    event_at: now,
                    last_seen_at: now,
                },
            );
        } else if matches!(next_status, ClientStatus::Working | ClientStatus::Waiting) {
            states.insert(
                key,
                TrackedState {
                    source_kind: "t3",
                    provider: prov,
                    title,
                    status: next_status,
                    active_run_id: run_id,
                    done_at: 0,
                    suppress_done: false,
                    event_at: now,
                    last_seen_at: now,
                },
            );
        } else {
            states.insert(
                key,
                TrackedState {
                    source_kind: "t3",
                    provider: prov,
                    title,
                    status: ClientStatus::Idle,
                    active_run_id: run_id,
                    done_at: 0,
                    suppress_done: true,
                    event_at: now,
                    last_seen_at: now,
                },
            );
        }
    }

    states.retain(|k, v| {
        if v.source_kind != "t3" || seen_keys.contains(k) {
            true
        } else {
            now.saturating_sub(v.last_seen_at) < STALE_IDLE_RETIRE_MS
        }
    });
}

fn cherry_logs_dir() -> Option<PathBuf> {
    app_data_dir().map(|d| d.join("CherryStudio").join("logs"))
}

fn latest_cherry_log(dir: &Path) -> Option<PathBuf> {
    let entries = fs::read_dir(dir).ok()?;
    let mut best: Option<(SystemTime, PathBuf)> = None;
    for entry in entries.flatten() {
        let p = entry.path();
        if p.extension().and_then(|e| e.to_str()) != Some("log") {
            continue;
        }
        let mtime = entry.metadata().and_then(|m| m.modified()).unwrap_or(UNIX_EPOCH);
        if best.as_ref().map(|(t, _)| mtime > *t).unwrap_or(true) {
            best = Some((mtime, p));
        }
    }
    best.map(|(_, p)| p)
}

fn extract_cherry_model(obj: &Value) -> Option<String> {
    obj.get("modelId")
        .and_then(|v| v.as_str())
        .or_else(|| {
            obj.get("data")
                .and_then(|d| d.get(0))
                .and_then(|x| x.get("model"))
                .and_then(|v| v.as_str())
        })
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(24).collect())
}

fn apply_cherry_log_line(
    line: &str,
    now: u64,
    states: &mut HashMap<String, TrackedState>,
    ctx: &mut CherryCtx,
) -> bool {
    let trimmed = line.trim();
    if !trimmed.starts_with('{') {
        return false;
    }
    let Ok(obj) = serde_json::from_str::<Value>(trimmed) else {
        return false;
    };
    let module_name = obj.get("module").and_then(|v| v.as_str()).unwrap_or("");
    let msg = obj.get("message").and_then(|v| v.as_str()).unwrap_or("");
    let level = obj
        .get("level")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    let chat_id = obj.get("chatId").and_then(|v| v.as_str()).unwrap_or("");
    let topic_id = obj.get("topicId").and_then(|v| v.as_str()).unwrap_or("");
    let has_agent_session = obj
        .get("agentSessionId")
        .and_then(|v| v.as_str())
        .is_some_and(|s| !s.trim().is_empty())
        || chat_id.starts_with("agent-session:")
        || topic_id.starts_with("agent-session:");
    let is_gateway_chat = chat_id.starts_with("gateway-") || topic_id.starts_with("gateway-");
    let key = "cherry:studio".to_string();

    let is_external_gateway = module_name == "AiService"
        && obj
            .get("data")
            .and_then(|d| d.get(0))
            .and_then(|x| x.get("baseURL"))
            .and_then(|v| v.as_str())
            .map(|u| {
                let lu = u.to_ascii_lowercase();
                lu.contains("127.0.0.1") || lu.contains("localhost") || lu.contains("::1")
            })
            .unwrap_or(false);

    if is_external_gateway
        && (msg.starts_with("fetchChatCompletion") || msg == "Start processing message")
    {
        return false;
    }

    // Cherry Studio v2.2.x (incl. v2.2.8):
    // - Own agent sessions emit `AiService | streamText started` (`chatId: "agent-session:..."`)
    //   and `GatewayRequest | Starting streaming message` (`agentSessionId: "..."`, `modelId`).
    // - Own normal assistant chats emit `AiService | streamText started` with non-gateway `chatId`.
    // - External API gateway traffic (e.g. T3 Code routed via :23333) emits `Starting streaming message`
    //   without `agentSessionId` and `streamText started` with `chatId: "gateway-..."` — ignore to avoid duplicate bubbles.
    let is_v2_stream_start = (msg == "Starting streaming message" && has_agent_session)
        || (msg == "streamText started" && (has_agent_session || !is_gateway_chat));

    let msg_lower = msg.to_ascii_lowercase();
    let is_legacy_stream_start = !msg_lower.contains("completed")
        && ((module_name == "AiService"
            && (msg.starts_with("fetchChatCompletion") || msg == "Start processing message"))
            || ((module_name == "ProxyStreamService"
                || module_name == "GatewayRequest"
                || module_name == "ApiGateway")
                && (msg.contains("Stream")
                    || msg.contains("chat/completions")
                    || msg.contains("API request started"))
                && !is_gateway_chat));

    if is_v2_stream_start || is_legacy_stream_start {
        if let Some(m) = extract_cherry_model(&obj) {
            ctx.last_model = m;
        }
        ctx.active = true;
        if has_agent_session {
            ctx.active_agent_session = true;
        }
        ctx.last_activity_at = now;
        let title = if ctx.last_model.is_empty() {
            "Cherry Studio 对话中".to_string()
        } else {
            format!("Cherry · {}", ctx.last_model)
        };
        states.insert(
            key,
            TrackedState {
                source_kind: "cherry",
                provider: "Cherry Studio".to_string(),
                title,
                status: ClientStatus::Working,
                active_run_id: String::new(),
                done_at: 0,
                suppress_done: false,
                event_at: now,
                last_seen_at: now,
            },
        );
        return true;
    }

    // Immediate exit on user-aborted stream (instead of waiting CHERRY_STALE_MS)
    if msg == "Aborting stream" && ctx.active {
        if ctx.active_agent_session && is_gateway_chat && !has_agent_session {
            return false;
        }
        ctx.active = false;
        ctx.active_agent_session = false;
        ctx.last_activity_at = now;
        states.insert(
            key,
            TrackedState {
                source_kind: "cherry",
                provider: "Cherry Studio".to_string(),
                title: "Cherry Studio".to_string(),
                status: ClientStatus::Idle,
                active_run_id: String::new(),
                done_at: 0,
                suppress_done: true,
                event_at: now,
                last_seen_at: now,
            },
        );
        return true;
    }

    let log_path = obj.get("path").and_then(|v| v.as_str()).unwrap_or("");
    let is_aux = log_path.to_ascii_lowercase().contains("/count_tokens");
    let status_code = obj.get("statusCode").and_then(|v| v.as_u64()).unwrap_or(0);

    let is_v2_message_done = msg == "Message completed"
        && (!ctx.active_agent_session || has_agent_session);
    let is_v2_persisted = module_name == "PersistenceListener"
        && msg == "Assistant message persisted"
        && (!ctx.active_agent_session || has_agent_session);
    let is_legacy_stream_done = ((module_name == "ProxyStreamService" || module_name == "AiService")
        && msg_lower.contains("streaming completed"))
        || (msg == "API request completed"
            && status_code > 0
            && status_code < 400
            && !is_aux
            && !ctx.active_agent_session);

    if (is_v2_message_done || is_v2_persisted || is_legacy_stream_done) && ctx.active {
        ctx.active = false;
        ctx.active_agent_session = false;
        ctx.last_activity_at = now;
        states.insert(
            key,
            TrackedState {
                source_kind: "cherry",
                provider: "Cherry Studio".to_string(),
                title: "Cherry Studio".to_string(),
                status: ClientStatus::Idle,
                active_run_id: String::new(),
                done_at: 0,
                suppress_done: true,
                event_at: now,
                last_seen_at: now,
            },
        );
        return true;
    }

    let is_http_err = msg == "API request completed"
        && status_code >= 400
        && !is_aux
        && ctx.active
        && !ctx.active_agent_session;
    let is_stream_err = (level == "error" || msg == "Gateway stream failed")
        && matches!(
            module_name,
            "AiService"
                | "AiStreamManager"
                | "ProxyStreamService"
                | "GatewayRequest"
                | "ApiGateway"
        )
        && ctx.active
        && (!ctx.active_agent_session || has_agent_session || module_name == "AiStreamManager");

    if is_http_err || is_stream_err {
        ctx.active = false;
        ctx.active_agent_session = false;
        ctx.last_activity_at = now;
        let title = if ctx.last_model.is_empty() {
            "Cherry Studio 请求异常".to_string()
        } else {
            format!("Cherry · {} 异常", ctx.last_model)
        };
        states.insert(
            key,
            TrackedState {
                source_kind: "cherry",
                provider: "Cherry Studio".to_string(),
                title,
                status: ClientStatus::Error,
                active_run_id: String::new(),
                done_at: now,
                suppress_done: false,
                event_at: now,
                last_seen_at: now,
            },
        );
        return true;
    }

    false
}

fn poll_cherry_logs(states: &mut HashMap<String, TrackedState>, ctx: &mut CherryCtx, now: u64) {
    let Some(dir) = cherry_logs_dir() else {
        return;
    };
    let Some(latest) = latest_cherry_log(&dir) else {
        return;
    };
    let Ok(meta) = fs::metadata(&latest) else {
        return;
    };
    let len = meta.len();

    if ctx.file_path.as_ref() != Some(&latest) {
        ctx.file_path = Some(latest);
        ctx.offset = len;
        ctx.partial.clear();
        return;
    }
    if len < ctx.offset {
        ctx.offset = 0;
        ctx.partial.clear();
    }
    if len <= ctx.offset {
        return;
    }

    let Ok(mut f) = File::open(&latest) else {
        return;
    };
    if f.seek(SeekFrom::Start(ctx.offset)).is_err() {
        return;
    }
    let to_read = (len - ctx.offset).min(512 * 1024) as usize;
    let mut buf = vec![0u8; to_read];
    let Ok(read_n) = f.read(&mut buf) else {
        return;
    };
    ctx.offset += read_n as u64;
    let chunk = format!("{}{}", ctx.partial, String::from_utf8_lossy(&buf[..read_n]));
    let mut parts: Vec<&str> = chunk.split('\n').collect();
    ctx.partial = parts.pop().unwrap_or("").to_string();
    for line in parts {
        apply_cherry_log_line(line, now, states, ctx);
    }
}

fn build_companion_event(
    states: &mut HashMap<String, TrackedState>,
    cherry_ctx: &mut CherryCtx,
    now: u64,
) -> Option<AgentCompanionEvent> {
    if let Some(st) = states.get_mut("cherry:studio") {
        if st.status == ClientStatus::Working
            && cherry_ctx.last_activity_at > 0
            && now.saturating_sub(cherry_ctx.last_activity_at) > CHERRY_STALE_MS
        {
            st.status = ClientStatus::Idle;
            st.done_at = 0;
            st.suppress_done = true;
            cherry_ctx.active = false;
            cherry_ctx.active_agent_session = false;
        }
    }

    for st in states.values_mut() {
        if matches!(st.status, ClientStatus::Done | ClientStatus::Error)
            && st.done_at > 0
            && now.saturating_sub(st.done_at) > DONE_DISPLAY_MS
        {
            st.status = ClientStatus::Idle;
            st.done_at = 0;
            st.suppress_done = true;
        }
    }

    let mut active_list: Vec<(&String, &TrackedState)> = states
        .iter()
        .filter(|(_, s)| s.status != ClientStatus::Idle)
        .collect();
    active_list.sort_by(|a, b| {
        a.1.status
            .rank()
            .cmp(&b.1.status.rank())
            .then_with(|| b.1.event_at.cmp(&a.1.event_at))
    });

    if let Some((key, top)) = active_list.first() {
        let active_work_count = active_list
            .iter()
            .filter(|(_, s)| matches!(s.status, ClientStatus::Working | ClientStatus::Waiting))
            .count();
        let text = if active_work_count > 1 {
            format!("{} +{} 个任务运作中", top.title, active_work_count - 1)
        } else {
            match top.status {
                ClientStatus::Working => format!("{} 运作中", top.title),
                ClientStatus::Waiting => format!("{} 等待确认", top.title),
                ClientStatus::Done => format!("{} 已完成", top.title),
                ClientStatus::Error => format!("{} 遇到异常", top.title),
                ClientStatus::Idle => String::new(),
            }
        };
        let ev = AgentCompanionEvent {
            kind: "status".to_string(),
            status: Some(top.status.as_str().to_string()),
            action: None,
            source: Some(top.provider.clone()),
            session: Some((*key).clone()),
            text: Some(text),
            tool: None,
            auto_type: Some(false),
            sound: Some(false),
            ttl_ms: Some(if matches!(top.status, ClientStatus::Done | ClientStatus::Error) {
                DONE_DISPLAY_MS
            } else {
                20_000
            }),
            ts: now,
            ..Default::default()
        };
        sanitize_direct_agent_event(ev)
    } else {
        let ev = AgentCompanionEvent {
            kind: "status".to_string(),
            status: Some("idle".to_string()),
            action: None,
            source: Some("T3".to_string()),
            session: Some("t3:watcher".to_string()),
            text: None,
            tool: None,
            auto_type: Some(false),
            sound: Some(false),
            ttl_ms: None,
            ts: now,
            ..Default::default()
        };
        sanitize_direct_agent_event(ev)
    }
}

pub fn start_native_bridge_watcher<F>(
    mcp_enabled: Arc<AtomicBool>,
    shutting_down: &'static AtomicBool,
    on_agent_event: F,
) where
    F: Fn(AgentCompanionEvent) + Send + Sync + 'static,
{
    if WATCHER_STARTED.swap(true, Ordering::AcqRel) {
        return;
    }

    let _ = std::thread::Builder::new()
        .name("kuro-native-bridge-watcher".to_string())
        .spawn(move || {
            let mut t3 = T3Client::new();
            let mut states: HashMap<String, TrackedState> = HashMap::new();
            let mut cherry_ctx = CherryCtx::default();
            let mut last_snapshot_at = 0u64;
            let mut last_emitted_sig: Option<(String, String, String)> = None;
            let mut last_emitted_at = 0u64;

            let events = [
                "thread.run_settled",
                "thread.needs_input",
                "thread.input_resolved",
                "pr.watch_wake",
            ];

            loop {
                std::thread::sleep(Duration::from_millis(POLL_INTERVAL_MS));
                if shutting_down.load(Ordering::Acquire) {
                    break;
                }
                if !mcp_enabled.load(Ordering::Acquire) || external_bridge_active() {
                    continue;
                }

                let now = now_ms();
                for name in events {
                    let cursor = t3.cursors.get(name).cloned().unwrap_or(Value::Null);
                    let params = json!({
                        "name": name,
                        "arguments": {},
                        "cursor": cursor,
                        "maxEvents": 50,
                        "maxAgeMs": MAX_EVENT_AGE_MS,
                    });
                    if let Some(res) = t3.mcp_call("events/poll", params, Some(name)) {
                        if let Some(next_c) = res.get("cursor").cloned() {
                            t3.cursors.insert(name.to_string(), next_c);
                        }
                        if let Some(arr) = res.get("events").and_then(|v| v.as_array()) {
                            for ev in arr {
                                apply_t3_event(name, ev, &mut states, now);
                            }
                        }
                    }
                }

                if now.saturating_sub(last_snapshot_at) >= SNAPSHOT_INTERVAL_MS {
                    last_snapshot_at = now;
                    let params = json!({
                        "name": "t3_thread_list",
                        "arguments": { "allProjects": true, "limit": 200 },
                    });
                    if let Some(res) = t3.mcp_call("tools/call", params, Some("t3_thread_list")) {
                        if let Some(text) = res
                            .get("content")
                            .and_then(|v| v.as_array())
                            .and_then(|arr| arr.first())
                            .and_then(|item| item.get("text"))
                            .and_then(|v| v.as_str())
                        {
                            if let Ok(parsed) = serde_json::from_str::<Value>(text) {
                                if let Some(threads) =
                                    parsed.get("threads").and_then(|v| v.as_array())
                                {
                                    apply_t3_snapshot(threads, &mut states, now);
                                }
                            }
                        }
                    }
                }

                poll_cherry_logs(&mut states, &mut cherry_ctx, now);

                if let Some(ev) = build_companion_event(&mut states, &mut cherry_ctx, now) {
                    let sig = (
                        ev.status.clone().unwrap_or_default(),
                        ev.text.clone().unwrap_or_default(),
                        ev.source.clone().unwrap_or_default(),
                    );
                    let changed = last_emitted_sig.as_ref() != Some(&sig);
                    let keepalive = sig.0 != "idle" && now.saturating_sub(last_emitted_at) >= 8_000;
                    if changed || keepalive {
                        last_emitted_sig = Some(sig);
                        last_emitted_at = now;
                        on_agent_event(ev);
                    }
                }
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chunked_body_decodes_cleanly() {
        let raw = b"7\r\n{\"ok\":1\r\n2\r\n}\n\r\n0\r\n\r\n";
        let out = decode_chunked_body(raw).unwrap();
        assert_eq!(out, b"{\"ok\":1}\n");
    }

    #[test]
    fn opaque_ids_fall_back_to_provider_name() {
        assert_eq!(short_title("t3:abc12345-deadbeef", "Antigravity"), "Antigravity");
        assert_eq!(short_title("修复桌宠拖动", "T3"), "修复桌宠拖动");
        assert_eq!(provider_name("antigravity_stu"), "Antigravity");
        assert_eq!(provider_name("claude_code"), "Claude");
    }

    #[test]
    fn t3_completed_snapshot_does_not_resurrect_until_new_run() {
        let mut states = HashMap::new();
        let running = vec![json!({
            "threadId": "th-1",
            "providerKind": "antigravity",
            "title": "修桥接常驻",
            "workState": "working",
            "activeRunId": "run-1"
        })];
        apply_t3_snapshot(&running, &mut states, 1000);
        assert_eq!(states["t3:th-1"].status, ClientStatus::Working);

        let completed = vec![json!({
            "threadId": "th-1",
            "providerKind": "antigravity",
            "title": "修桥接常驻",
            "workState": "completed",
            "activeRunId": "run-1"
        })];
        apply_t3_snapshot(&completed, &mut states, 2000);
        assert_eq!(states["t3:th-1"].status, ClientStatus::Done);

        // Expire done -> idle
        let mut cherry = CherryCtx::default();
        let _ = build_companion_event(&mut states, &mut cherry, 8000);
        assert_eq!(states["t3:th-1"].status, ClientStatus::Idle);

        // Subsequent snapshot with same run-1 must NOT resurrect done
        apply_t3_snapshot(&completed, &mut states, 9000);
        assert_eq!(states["t3:th-1"].status, ClientStatus::Idle);

        // New run-2 triggers working again (also verifies T3 Code 0.1.14 providerInstanceId + latestRunId)
        let running2 = vec![json!({
            "threadId": "th-1",
            "providerInstanceId": "antigravity",
            "title": "修桥接常驻",
            "status": "running",
            "settled": false,
            "latestRunId": "run-2"
        })];
        apply_t3_snapshot(&running2, &mut states, 10000);
        assert_eq!(states["t3:th-1"].status, ClientStatus::Working);
        assert_eq!(states["t3:th-1"].provider, "Antigravity");
        assert_eq!(states["t3:th-1"].active_run_id, "run-2");
    }

    #[test]
    fn cherry_log_watcher_handles_stream_count_tokens_and_completion() {
        let mut states = HashMap::new();
        let mut ctx = CherryCtx::default();

        let start = r#"{"module":"AiService","message":"fetchChatCompletion","data":[{"model":"gemini-2.5-pro"}]}"#;
        assert!(apply_cherry_log_line(start, 1000, &mut states, &mut ctx));
        assert!(ctx.active);
        assert_eq!(states["cherry:studio"].status, ClientStatus::Working);

        let count_tok_err = r#"{"level":"error","message":"API request completed","path":"/v1/messages/count_tokens","statusCode":404}"#;
        assert!(!apply_cherry_log_line(count_tok_err, 2000, &mut states, &mut ctx));
        assert!(ctx.active);

        let done = r#"{"module":"ProxyStreamService","message":"Streaming completed"}"#;
        assert!(apply_cherry_log_line(done, 3000, &mut states, &mut ctx));
        assert!(!ctx.active);
        assert_eq!(states["cherry:studio"].status, ClientStatus::Idle);
    }

    #[test]
    fn cherry_v228_agent_session_and_external_gateway_isolation() {
        let mut states = HashMap::new();
        let mut ctx = CherryCtx::default();

        // External gateway call without agentSessionId must be ignored
        let ext_start = r#"{"inputFormat":"openai","level":"info","message":"Starting streaming message","modelId":"deepseek-v4.1-flash","module":"GatewayRequest"}"#;
        assert!(!apply_cherry_log_line(ext_start, 1000, &mut states, &mut ctx));
        assert!(!ctx.active);

        let ext_stream = r#"{"chatId":"gateway-abc","level":"info","message":"streamText started","module":"AiService"}"#;
        assert!(!apply_cherry_log_line(ext_stream, 1100, &mut states, &mut ctx));
        assert!(!ctx.active);

        // Cherry Studio v2.2.8 own agent session activates working state
        let agent_start = r#"{"chatId":"agent-session:2105c155","level":"info","message":"streamText started","module":"AiService"}"#;
        assert!(apply_cherry_log_line(agent_start, 2000, &mut states, &mut ctx));
        assert!(ctx.active);
        assert!(ctx.active_agent_session);
        assert_eq!(states["cherry:studio"].status, ClientStatus::Working);

        let gw_model = r#"{"agentSessionId":"2105c155","level":"info","message":"Starting streaming message","modelId":"group/work","module":"GatewayRequest"}"#;
        assert!(apply_cherry_log_line(gw_model, 2100, &mut states, &mut ctx));
        assert_eq!(states["cherry:studio"].title, "Cherry · group/work");

        // Concurrent external gateway completion must NOT prematurely clear the active agent session
        let ext_done = r#"{"level":"info","message":"Message completed","modelId":"deepseek-v4.1-flash","module":"ProxyStreamService","streaming":true}"#;
        assert!(!apply_cherry_log_line(ext_done, 2500, &mut states, &mut ctx));
        assert!(ctx.active);

        // Own agent session completion cleanly exits to Idle
        let agent_done = r#"{"agentSessionId":"2105c155","level":"info","message":"Message completed","modelId":"group/work","module":"ProxyStreamService","streaming":true}"#;
        assert!(apply_cherry_log_line(agent_done, 3000, &mut states, &mut ctx));
        assert!(!ctx.active);
        assert!(!ctx.active_agent_session);
        assert_eq!(states["cherry:studio"].status, ClientStatus::Idle);

        // User-aborted stream immediately clears to Idle
        assert!(apply_cherry_log_line(agent_start, 4000, &mut states, &mut ctx));
        let abort_line = r#"{"level":"info","message":"Aborting stream","module":"AiStreamManager","topicId":"agent-session:2105c155"}"#;
        assert!(apply_cherry_log_line(abort_line, 4200, &mut states, &mut ctx));
        assert!(!ctx.active);
        assert_eq!(states["cherry:studio"].status, ClientStatus::Idle);
    }
}
