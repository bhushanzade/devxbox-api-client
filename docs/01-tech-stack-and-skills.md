# 1. Tech Stack & Required Skills (Java vs. Python vs. JavaScript)

## Direct Answer: Which Language Should You Choose?

If your goal is to build a **Postman-like API client and deploy it as a VS Code Extension**, **TypeScript / JavaScript** is the clear, industry-standard choice.

| Language | Fit for VS Code Extension | Why / When to Use |
| --- | --- | --- |
| **TypeScript / JavaScript** | **Essential (Required)** | VS Code itself is built with TypeScript/Electron. The VS Code Extension Host runs on **Node.js**, and custom UI panels run in **Chromium Webviews** (HTML/CSS/JS). Everything from sidebar trees to the request editor uses JS/TS. |
| **Python** | **Not suitable for the extension itself** | VS Code does not have a Python Extension Host. Using Python would force users to have Python installed and require your TS extension to spawn a separate Python subprocess/server over stdio or localhost—adding latency, packaging complexity, and cross-platform bugs. Only useful if you later build an *optional* external CLI/test companion. |
| **Java** | **Not suitable for the extension itself** | Same issue: requires shipping or detecting a JVM, slow startup time for simple HTTP requests, and still requires a TypeScript wrapper for the VS Code Extension API and Webview UI. |

> **Bottom line:** Learn and use **TypeScript** (a strongly typed superset of JavaScript) for the entire project—both backend (Node.js Extension Host) and frontend (Webview UI).

---

## Core Tech Skills Needed

### 1. Programming Languages & Fundamentals (Must-Have)
- **TypeScript (ES2022+):** Interfaces, type narrowing, `async`/`await`, error handling, modules.
- **HTML5 & CSS3 (or Tailwind CSS):** Layout for the request/response split pane, tabs, JSON viewer, and theme compatibility with VS Code's light/dark/high-contrast CSS variables.
- **HTTP & REST Fundamentals:**
  - Methods: `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`
  - Headers (`Content-Type`, `Authorization`, `Accept`, `User-Agent`)
  - Status codes (`2xx`, `3xx`, `4xx`, `5xx`), redirects, timeouts, cookies, CORS (note: Node.js in the Extension Host is **not** restricted by browser CORS!).
  - Request body formats: `application/json`, `application/x-www-form-urlencoded`, `multipart/form-data`, raw text.

### 2. VS Code Extension Platform Skills (Must-Have)
- **`vscode` Extension API:**
  - Extension lifecycle: `activate(context)` and `deactivate()`.
  - `package.json` **Contribution Points**: commands, menus, keybindings, activity bar containers (`viewsContainers`), sidebar views (`views`), and configuration settings.
  - **TreeDataProvider:** Building the left sidebar for Collections, Folders, Saved Requests, Environments, and History.
  - **WebviewPanel API (`vscode.window.createWebviewPanel`):** Opening rich editor tabs (just like Thunder Client / Postman tabs) inside VS Code.
  - **Message Passing:** Typed `webview.postMessage(...)` and `webview.onDidReceiveMessage(...)` bridge between UI and Extension Host.
  - **Persistence & Secrets:**
    - `context.secrets` (`SecretStorage`) for API keys, OAuth tokens, passwords.
    - `context.workspaceState` / `context.globalState` for UI state & history.
    - `vscode.workspace.fs` (or Node `fs/promises`) for git-friendly JSON/YAML collection files in the repo.

### 3. Frontend UI Framework (Recommended)
You can build Webviews with vanilla JS, but a modern component framework makes complex request tabs, dynamic key-value tables, and state management much cleaner:
- **React 18+ with TypeScript** *(Recommended — largest ecosystem, easy state handling for tabs/forms)*
- Alternatives: **Svelte** (very small bundle size, great Webview performance) or **Vue 3**.
- **Code/JSON Editor inside Webview:**
  - `@uiw/react-codemirror` (CodeMirror 6) or `@monaco-editor/react` for syntax-highlighted JSON/XML request bodies and formatted responses.
  - Note: CodeMirror 6 is much lighter than bundling Monaco inside a Webview.
- **Styling:** Tailwind CSS or plain CSS mapped to `--vscode-*` theme tokens (e.g., `--vscode-editor-background`, `--vscode-button-background`, `--vscode-input-foreground`).

### 4. Node.js HTTP & Utility Libraries (Extension Host)
- **HTTP Client:**
  - Built-in Node.js `fetch` / **`undici`** *(Recommended: fast, modern, low dependency footprint, full control over redirects, streams, timeouts, and SSL)*, or **`axios`** / **`got`**.
- **Schema & Validation:** **`zod`** for validating saved collection JSON files and message payloads between the Webview and Extension Host.
- **Form Data / File Uploads:** Built-in `FormData` / `Blob` (Node 18+) or `form-data` for `multipart/form-data`.
- **Testing & Assertions (Optional Phase 2+):** Node's built-in `node:test` or **`vitest`** + lightweight JSONPath (`jsonpath-plus`) for response assertions.

### 5. Build, Bundling & Publishing Tools (Must-Have)
- **Bundlers:**
  - **`esbuild`** (fast bundling of the Extension Host TypeScript into a single `dist/extension.js` — recommended by VS Code docs).
  - **`vite`** (fast bundling of the React Webview app into `dist/webview/`).
- **VS Code Packaging & CLI:**
  - **`@vscode/vsce`** to package `.vsix` installers and publish to the Visual Studio Marketplace.
  - **`ovsx`** (optional) to publish to Open VSX (for VSCodium, Cursor, Windsurf, Gitpod, etc.).
- **Testing:**
  - **Vitest / Jest** for unit testing HTTP builder, variable interpolation, and CRUD collection logic.
  - **`@vscode/test-electron`** / `@vscode/test-cli` for integration tests inside a real VS Code instance.

---

## Recommended Skill Learning Path (For a Developer Starting Out)

1. **Week 1 — TypeScript + Node.js HTTP:** Write a small TypeScript CLI that reads a JSON request definition, runs `GET`/`POST`/`PUT`/`DELETE` via `undici`/`fetch`, and prints status, latency, headers, and formatted JSON.
2. **Week 2 — Basic VS Code Extension:** Scaffold with `yo code`, register a command + `TreeDataProvider` sidebar, and test in the Extension Development Host (`F5`).
3. **Week 3 — Webview UI + Message Bridge:** Build a React + Vite Webview with Method selector, URL bar, Params/Headers/Body tabs, and Response pane wired to the Extension Host via `postMessage`.
4. **Week 4 — Persistence, Environments & Packaging:** Save collections to workspace JSON files, store tokens in `SecretStorage`, add `{{variable}}` interpolation, and package a `.vsix` with `vsce`.
