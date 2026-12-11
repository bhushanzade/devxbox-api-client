# 2. System Architecture & Design

A Postman-like VS Code extension has **two isolated execution environments** that communicate via asynchronous message passing:

1. **Extension Host (Node.js Backend):** Has access to the filesystem, VS Code APIs, `SecretStorage`, and unrestricted Node.js networking (no browser CORS limits).
2. **Webview UI (Sandboxed Chromium Frontend):** Renders the Postman-style request builder and response viewer inside an editor tab. It cannot directly read local files or call restricted Node APIs.

---

## High-Level Architecture Diagram

```mermaid
flowchart LR
    subgraph VSCode["VS Code Desktop / Web"]
        Sidebar["Activity Bar & Sidebar (TreeDataProvider)"]
        subgraph Webview["WebviewPanel (React + CodeMirror)"]
            ReqUI["Request Builder (Method, URL, Params, Headers, Auth, Body)"]
            ResUI["Response Viewer (Status, Time, Size, Body, Headers)"]
        end
        subgraph Host["Extension Host (Node.js + TypeScript)"]
            Router["Message Router (onDidReceiveMessage)"]
            Interp["Variable Interpolator ({{var}})"]
            Http["HTTP Runner (undici / fetch)"]
            Store["Collection & History Store"]
            Secrets["VS Code SecretStorage"]
        end
    end

    Disk[("Workspace JSON Files (.api-client/)")]
    TargetAPI(("Target REST API"))

    Sidebar -- "Open Request" --> Host
    ReqUI -- "postMessage: SEND_REQUEST / SAVE_REQUEST" --> Router
    Router --> Interp
    Interp --> Secrets
    Interp --> Http
    Http -- "HTTP(S) Request (No CORS)" --> TargetAPI
    TargetAPI -- "Status, Headers, Body, Timing" --> Http
    Http -- "postMessage: RESPONSE_RECEIVED" --> ResUI
    Router --> Store
    Store <--> Disk
```

---

## Why Execute HTTP Requests in the Extension Host (Not in the Webview)?

Never call `fetch()` directly from the Webview UI:
- **CORS Restrictions:** A Webview is a browser origin (`vscode-webview://...`). Calls to `http://localhost:3000` or external APIs without permissive CORS headers would fail. Node.js in the Extension Host has **zero CORS restrictions**.
- **Secret Protection:** Tokens stored in `vscode.SecretStorage` can be injected into headers in the Extension Host without exposing raw secrets unnecessarily or persisting them in plain JSON files.
- **Full HTTP Control:** Node.js (`undici` / `https`) gives control over exact timing metrics, redirect tracking, self-signed localhost certificates (for local dev), request cancellation (`AbortController`), and response byte sizes.

---

## Recommended Repository Structure

```text
my-api-client/
├── package.json                 # Extension manifest, activationEvents, contributes
├── tsconfig.json                # Root TypeScript config
├── esbuild.config.mjs           # Bundles src/extension.ts -> dist/extension.js
├── src/                         # Extension Host (Node.js)
│   ├── extension.ts             # activate() / deactivate() entry point
│   ├── types/
│   │   ├── models.ts            # Collection, RequestItem, Environment, ResponseData
│   │   └── messages.ts          # Discriminated union types for Webview <-> Host IPC
│   ├── providers/
│   │   ├── CollectionsTreeProvider.ts   # Sidebar tree for Collections & CRUD folders
│   │   ├── HistoryTreeProvider.ts       # Recent requests sidebar
│   │   └── RequestPanelManager.ts       # Manages open WebviewPanel tabs
│   ├── services/
│   │   ├── HttpRunner.ts        # Executes HTTP requests with timing & AbortController
│   │   ├── VariableResolver.ts  # Replaces {{baseUrl}}, {{token}} safely
│   │   ├── StorageService.ts    # Reads/writes .api-client/*.json in workspace
│   │   └── SecretService.ts     # Wraps context.secrets for API keys/tokens
│   └── commands/
│       └── registerCommands.ts  # New Request, Delete, Import cURL, Switch Env
├── webview-ui/                  # React + Vite frontend
│   ├── package.json
│   ├── vite.config.ts           # Outputs single bundle to ../dist/webview/
│   └── src/
│       ├── App.tsx
│       ├── vscodeApi.ts         # Wrapper around acquireVsCodeApi()
│       ├── components/
│       │   ├── UrlBar.tsx       # Method dropdown + URL input + Send/Save buttons
│       │   ├── KeyValueTable.tsx# Reusable editor for Query Params & Headers
│       │   ├── BodyEditor.tsx   # JSON / Form / Raw editor
│       │   ├── AuthPanel.tsx    # None / Bearer / Basic / API Key
│       │   └── ResponsePane.tsx # Status badge, latency, size, formatted body
│       └── styles/
│           └── vscode-theme.css # Maps CSS variables to --vscode-* tokens
└── test/
    ├── unit/                    # VariableResolver, HttpRunner, StorageService tests
    └── suite/                   # @vscode/test-electron integration tests
```

---

## Typed Message Passing Protocol (IPC)

Define a strict discriminated union in `src/types/messages.ts` shared by both the Extension Host and the Webview UI, and validate incoming Webview messages in the Extension Host (e.g., with `zod`).

### Webview -> Extension Host

```ts
export type WebviewToHostMessage =
  | { type: "WEBVIEW_READY"; requestId: string }
  | { type: "SEND_REQUEST"; payload: ApiRequestDraft }
  | { type: "CANCEL_REQUEST"; requestId: string }
  | { type: "SAVE_REQUEST"; payload: ApiRequestItem }
  | { type: "COPY_AS_CURL"; payload: ApiRequestDraft };
```

### Extension Host -> Webview

```ts
export type HostToWebviewMessage =
  | { type: "LOAD_REQUEST"; payload: ApiRequestItem; environments: EnvironmentSummary[] }
  | { type: "REQUEST_STARTED"; requestId: string }
  | { type: "RESPONSE_RECEIVED"; requestId: string; payload: ApiResponseResult }
  | { type: "REQUEST_ERROR"; requestId: string; error: string }
  | { type: "SAVE_CONFIRMED"; requestId: string; savedAt: string };
```

---

## Data Persistence Strategy

| Data Type | Where to Store | Why |
| --- | --- | --- |
| **Collections & Saved Requests** | Workspace folder (e.g., `.api-client/collections/*.json`) | Version-controllable in Git so teammates share CRUD endpoints directly inside the repository. |
| **Environments (Non-secret)** | `.api-client/environments/*.json` | Share `baseUrl` (`http://localhost:3000/api`) across the team. |
| **Secrets (Tokens, Passwords, API Keys)** | `context.secrets` (`vscode.SecretStorage`) | Encrypted by the OS keychain; never committed to Git. |
| **Request History & Last Active Tab** | `context.workspaceState` | Per-developer ephemeral state; stays out of Git diffs. |

---

## Security & Webview Hardening

1. **Strict Content Security Policy (CSP):**
   Every Webview HTML shell must include a CSP `<meta>` tag using a per-panel cryptographic `nonce` for scripts, `webview.cspSource` for styles/fonts, and `default-src 'none'`.
2. **Restricted `localResourceRoots`:**
   Set `localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, "dist", "webview")]` so the Webview cannot access arbitrary workspace or system files.
3. **XSS Prevention in Response Rendering:**
   Never inject API response HTML/JSON via `dangerouslySetInnerHTML`. Render JSON/text using React text nodes or CodeMirror; if adding an optional "HTML Preview", render inside a sandboxed `<iframe sandbox="">` without `allow-scripts`.
4. **Secret Redaction in History & Logs:**
   Mask `Authorization` and secret header values when writing Request History to `workspaceState` or Output channels.
5. **Request Timeouts & Size Limits:**
   Enforce a configurable timeout (e.g., 30s default) via `AbortController` and cap huge binary/text responses before sending them over `postMessage` so the Webview doesn't freeze.
