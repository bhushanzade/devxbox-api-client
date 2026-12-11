# Postman-Style VS Code Extension — Full Documentation

Welcome to the documentation for building a lightweight, Postman-like API client (supporting simple CRUD operations and beyond) deployed as a **Visual Studio Code Extension**.

---

## Documentation Index

| Document | Purpose |
| --- | --- |
| [01-tech-stack-and-skills.md](./01-tech-stack-and-skills.md) | Answers **Java vs. Python vs. JavaScript/TypeScript**, required technical skills, and recommended libraries for a VS Code extension. |
| [02-architecture-and-design.md](./02-architecture-and-design.md) | System architecture (Extension Host vs. Webview UI), data models, variable interpolation, persistence, and security. |
| [03-simple-crud-workflows.md](./03-simple-crud-workflows.md) | How simple CRUD (`POST`, `GET`, `PUT`/`PATCH`, `DELETE`) requests work end-to-end, including schemas, request/response lifecycle, and assertions. |
| [04-vscode-extension-setup-and-deployment.md](./04-vscode-extension-setup-and-deployment.md) | Project scaffolding, `package.json` contribution points, bundling (`esbuild` + `vite`), testing, `.vsix` packaging, and publishing to the VS Code Marketplace. |

---

## Quick Summary

- **Primary Language:** **TypeScript (JavaScript)** — mandatory for the VS Code Extension Host and Webview UI.
- **Why not Java or Python?** VS Code extensions run inside VS Code's Node.js Extension Host and render custom UIs in Chromium Webviews. Java/Python cannot run natively as the extension runtime without shipping heavy external runtimes/IPC bridges.
- **Recommended Stack:** TypeScript + Node.js (`fetch` / `undici` / `axios`) + VS Code Extension API + React (for the Webview UI) + `esbuild` / `vite` + `@vscode/vsce`.
- **Target Scope:** Fast, git-friendly CRUD API client inside VS Code (similar in spirit to Thunder Client or Bruno inside VS Code).

---

## Suggested Build Roadmap

1. **Phase 1 — MVP (Simple CRUD Runner)**
   - Sidebar TreeView for saved requests & collections (stored as local JSON files).
   - Webview tab to pick HTTP method (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`), URL, query params, headers, and JSON body.
   - Extension Host executes HTTP request and returns status, timing, response headers, and formatted JSON body.
2. **Phase 2 — Developer Productivity**
   - Environments & `{{variable}}` interpolation (`dev`, `staging`, `prod`).
   - Auth helpers (Bearer Token, Basic Auth, API Key) backed by VS Code `SecretStorage`.
   - Request History and cURL import/export.
3. **Phase 3 — Testing, Automation & Marketplace Release**
   - Lightweight post-response assertions (status code, JSON path checks).
   - Collection runner & OpenAPI/Postman collection import.
   - Packaging (`.vsix`) and publishing to Visual Studio Marketplace / Open VSX.
