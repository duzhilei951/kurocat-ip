# Security Policy & Official Distribution Channels

## Official Distribution Channels

**KuroCat-IP** (`duzhilei951/kurocat-ip`) is an open-source, MIT-licensed desktop companion maintained at:

- **GitHub Repository & Releases (ONLY Official Channel)**: <https://github.com/duzhilei951/kurocat-ip/releases>
- **Standalone Companion Skill Repository**: <https://github.com/duzhilei951/kurocat-avatar-maker>

There are no third-party download mirrors, paid editions, or unrelated external domains associated with `duzhilei951/kurocat-ip`.

---

## Built-in Privacy & Local-First Guarantees

1. **Zero Keystroke Logging or Cloud Telemetry**: Global keyboard and mouse listeners operate strictly in local memory solely to animate the desktop pet and are never written to disk or transmitted over the network.
2. **Password Input Privacy Guard**: When a password field is focused, keystrokes are suppressed in the native layer and the pet covers its eyes.
3. **Dedicated Self-Updater**: Starting in `v5.2.0`, the built-in update checker queries only `https://api.github.com/repos/duzhilei951/kurocat-ip/releases/latest` (and verifies SHA-256 checksums when provided by GitHub Releases) so binaries from this repository are never overwritten by external sources.
4. **Safe `.bak` Hook Merging**: The Multi-Agent Hub creates timestamped `.bak` backups before editing supported AI client configuration files and refuses to overwrite symlinked paths or non-standard JSONC configs.

---

## Reporting Security Issues

If you discover a security vulnerability (for example in `.kcat` archive validation, hook file merging, or local HTTP/MCP endpoints), please report it responsibly via [GitHub Issues](https://github.com/duzhilei951/kurocat-ip/issues) or GitHub Private Vulnerability Reporting on `duzhilei951/kurocat-ip`.

*(Note: For historical context, the upstream project `qianyiai/KuroCat` also published an advisory regarding an unrelated impersonation site `kurocat.net`.)*
