# DevXbox API Client

> **An ~86 KB, zero-telemetry, git-friendly CRUD API client inside VS Code — no login, no cloud lock-in.**

Works natively across **Visual Studio Code**, **Antigravity IDE**, **Cursor**, **Windsurf**, and **VSCodium**.

<!-- Replace with your 20–30s demo GIF after recording:
![DevXbox API Client CRUD Demo](https://raw.githubusercontent.com/bhushanzade/devxbox-api-client/main/docs/demo.gif)
-->

---

## Why DevXbox API Client?

| Feature | DevXbox API Client | Heavy Cloud API Clients |
| --- | --- | --- |
| **Bundle Size** | **~86 KB** VSIX | Hundreds of MB desktop app |
| **Account / Login** | **None required** | Mandatory login / cloud sync prompts |
| **Telemetry** | **Zero telemetry** | Usage tracking & cloud telemetry |
| **Storage** | **Git-friendly `.api-client/*.json`** | Cloud workspaces / proprietary DB |
| **Secrets** | **OS keychain (`SecretStorage`)** | Cloud-synced environments |
| **CORS** | **Zero CORS limits** (Node.js Host) | Browser proxy workarounds |

---

## Core Features

- **Full CRUD Support (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`)**
- **1-Click CRUD Collection Generator:** Scaffold `List`, `Get by ID`, `Create`, `Update`, and `Delete` endpoints for any REST resource in seconds.
- **1-Click Variable Capture:** Save `"id"` or `"token"` directly from a JSON response into `{{userId}}` and immediately chain `GET` / `PUT` / `DELETE` requests.
- **Modern Split-Pane UI:** Vertical or Horizontal split toggle, live `{{variable}}` URL preview, inline `{ } Vars` environment drawer, live JSON validation/beautify/minify, and syntax-highlighted JSON viewer.
- **cURL Import & Export:** Paste any `curl` command or copy requests as cURL (with `SecretStorage` secrets automatically masked as `<REDACTED:key>`).

---

## Roadmap: Code-to-Request Magic

Postman lives in a separate window. **DevXbox** lives inside your codebase:

- **Inline CodeLens (`▶ Send Request`):** Trigger requests directly above **Express, NestJS, FastAPI, and Spring Boot** route handlers right in the editor.
- **Auto-Generate CRUD Collections:** Scan backend route files or an OpenAPI/Swagger spec to generate `.api-client/` collections automatically.

---

## Quick Start

1. Click the **DevXbox API Client** icon in the Activity Bar.
2. Click **Generate CRUD Collection** (rocket icon) or **New API Request** (`+`).
3. Send `POST` to create a record, capture `id` → `{{userId}}` in one click, then test `GET`, `PUT`, and `DELETE`.

## Keyboard Shortcuts

- `Ctrl+Enter` / `Cmd+Enter` — Send Request
- `Ctrl+S` / `Cmd+S` — Save Request
- `Esc` — Cancel In-Flight Request

## Security & Trust

- **Zero Telemetry:** No analytics, crash reporting, or third-party servers.
- **Strict CSP & SecretStorage:** Zero `'unsafe-inline'` CSP, encrypted OS keychain storage for secrets, cross-origin redirect credential stripping, `5 MB` streaming response cap, and Workspace Trust support (see `SECURITY.md` included in the extension package).

---

## Author

**Bhushan Zade**

- Portfolio: https://bhushanz.netlify.app/
- GitHub: https://github.com/bhushanzade
- LinkedIn: https://www.linkedin.com/in/bhushanzade
