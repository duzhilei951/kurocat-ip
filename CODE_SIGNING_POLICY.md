# Code Signing & Build Transparency Policy

## Scope

This policy covers binaries built and published from the public [**duzhilei951/kurocat-ip**](https://github.com/duzhilei951/kurocat-ip) repository via GitHub Actions (`.github/workflows/release.yml`):

- Portable Windows executable (`KuroCat.exe` / `KuroCat-*-windows-x64.exe`)
- Windows NSIS installer (`KuroCat-*-x64-setup.exe`)
- macOS Universal builds (`.dmg` / `.app.tar.gz`)
- Linux & Kylin / LoongArch64 packages (`.deb` / `.AppImage` / `.tar.gz`)

---

## Signing Status

- Public open-source builds in `duzhilei951/kurocat-ip` are compiled transparently from source on GitHub-hosted runners (`windows-latest`, `macos-latest`, `ubuntu-22.04`).
- By default, Windows releases are **unsigned** (no commercial EV certificate) unless SignPath / organization signing secrets (`SIGNPATH_API_TOKEN` + `SIGNPATH_RELEASE_ENABLED=true`) are configured by the repository maintainer, in which case free open-source signing by [SignPath.io](https://signpath.io/) / [SignPath Foundation](https://signpath.org/) can be enabled via `release.yml`.
- macOS builds fall back cleanly to ad-hoc signing (`scripts/macos-codesign.sh`) unless `MACOS_SIGNING_CERT_P12_BASE64` and `MACOS_SIGNING_CERT_PASSWORD` repository secrets are configured.

---

## Privacy & Local-First Commitments

- **No keystroke logging or transmission**: Global keyboard/mouse hooks exist only to animate the desktop pet in memory.
- **Automatic Password Privacy Guard**: Password input fields trigger immediate native-layer suppression and eye-covering animation.
- **No silent telemetry**: Network requests occur only on explicit user action or periodic version checks against `https://api.github.com/repos/duzhilei951/kurocat-ip/releases/latest`.
