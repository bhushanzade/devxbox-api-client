# 4. VS Code Extension Setup, Build & Deployment

This guide covers scaffolding, configuring `package.json`, bundling, testing, packaging a `.vsix` file, and publishing to the **Visual Studio Marketplace** (and Open VSX).

---

## 1. Prerequisites

- **Node.js 20+ LTS** (includes npm and modern `fetch`/`undici`)
- **Visual Studio Code**
- **Git**
- **Yeoman + VS Code Extension Generator** (for initial scaffold):
  ```bash
  npm install -g yo generator-code
  ```
- **VS Code Extension CLI (`@vscode/vsce`)** (for packaging & publishing):
  ```bash
  npm install -D @vscode/vsce
  ```

---

## 2. Project Scaffolding

Run the official generator and pick **New Extension (TypeScript)** with **esbuild**:

```bash
yo code
```

Recommended choices:
- **Type:** `New Extension (TypeScript)`
- **Bundler:** `esbuild`
- **Package manager:** `npm` (or `pnpm`)

Then initialize the React Webview inside `webview-ui/`:

```bash
npm create vite@latest webview-ui -- --template react-ts
cd webview-ui
npm install
```

Configure `webview-ui/vite.config.ts` so it builds into `../dist/webview` with predictable asset filenames (no random hashes needed if loaded dynamically, or read `manifest.json` / `index.html` from the Extension Host):

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "../dist/webview",
    emptyOutDir: true,
    rollupOptions: {
      output: {
        entryFileNames: "assets/index.js",
        chunkFileNames: "assets/[name].js",
        assetFileNames: "assets/[name].[ext]",
      },
    },
  },
});
```

---

## 3. Extension Manifest (`package.json`)

Key fields required for an API client with an Activity Bar icon, Sidebar Collections view, and Commands:

```json
{
  "name": "simple-api-client",
  "displayName": "Simple API Client",
  "description": "Lightweight Postman-like CRUD API client inside VS Code",
  "version": "0.1.0",
  "publisher": "your-publisher-id",
  "engines": {
    "vscode": "^1.90.0"
  },
  "categories": ["Testing", "Other"],
  "icon": "resources/icon.png",
  "activationEvents": [
    "onView:apiClient.collections",
    "onCommand:apiClient.newRequest"
  ],
  "main": "./dist/extension.js",
  "contributes": {
    "viewsContainers": {
      "activitybar": [
        {
          "id": "api-client-sidebar",
          "title": "API Client",
          "icon": "resources/activity-icon.svg"
        }
      ]
    },
    "views": {
      "api-client-sidebar": [
        {
          "id": "apiClient.collections",
          "name": "Collections"
        },
        {
          "id": "apiClient.history",
          "name": "History"
        }
      ]
    },
    "commands": [
      {
        "command": "apiClient.newRequest",
        "title": "New API Request",
        "icon": "$(add)"
      },
      {
        "command": "apiClient.generateCrud",
        "title": "Generate CRUD Collection"
      },
      {
        "command": "apiClient.deleteRequest",
        "title": "Delete Request",
        "icon": "$(trash)"
      }
    ],
    "menus": {
      "view/title": [
        {
          "command": "apiClient.newRequest",
          "when": "view == apiClient.collections",
          "group": "navigation"
        }
      ],
      "view/item/context": [
        {
          "command": "apiClient.deleteRequest",
          "when": "view == apiClient.collections && viewItem == requestItem",
          "group": "inline"
        }
      ]
    }
  },
  "scripts": {
    "build:ext": "node esbuild.config.mjs --production",
    "build:ui": "npm --prefix webview-ui run build",
    "build": "npm run build:ext && npm run build:ui",
    "watch:ext": "node esbuild.config.mjs --watch",
    "watch:ui": "npm --prefix webview-ui run build -- --watch",
    "test": "vitest run",
    "package": "npm run build && vsce package"
  }
}
```

> **Note:** `icon` must be a `128x128` (or larger square) PNG (not SVG) for the Marketplace listing. The Activity Bar icon (`resources/activity-icon.svg`) should be a monochrome SVG.

---

## 4. Webview HTML Shell with Nonce & CSP

When creating a `WebviewPanel` in `RequestPanelManager.ts`:

```ts
const scriptUri = webview.asWebviewUri(
  vscode.Uri.joinPath(extensionUri, "dist", "webview", "assets", "index.js")
);
const styleUri = webview.asWebviewUri(
  vscode.Uri.joinPath(extensionUri, "dist", "webview", "assets", "index.css")
);
const nonce = crypto.randomBytes(16).toString("hex");
```

Embed inside the HTML `<head>`:

```html
<meta
  http-equiv="Content-Security-Policy"
  content="default-src 'none';
           style-src ${webview.cspSource} 'unsafe-inline';
           img-src ${webview.cspSource} data:;
           font-src ${webview.cspSource};
           script-src 'nonce-${nonce}';"
/>
```

---

## 5. Local Debugging & Testing

1. **Run in Extension Development Host:**
   - Open the project in VS Code.
   - Start watchers (`watch:ext` and `watch:ui`) via `.vscode/tasks.json`.
   - Press **`F5`** — a second VS Code window (`[Extension Development Host]`) opens with your extension loaded.
   - Open DevTools inside the Webview anytime via Command Palette -> **Developer: Open Webview Developer Tools**.
2. **Unit Tests (Fast, No VS Code UI needed):**
   - Test `VariableResolver.ts`, `HttpRunner.ts` (against a local `http.createServer` mock in Node), and `StorageService.ts` using **Vitest**.
3. **VS Code Integration Tests:**
   - Use `@vscode/test-cli` / `@vscode/test-electron` to verify extension activation, commands, and `TreeDataProvider` registration inside a real VS Code binary.

---

## 6. Packaging as `.vsix` & Keeping Package Size Small

Add a `.vscodeignore` file so source files, `node_modules`, and `webview-ui/src` are excluded from the final package (only `dist/`, `resources/`, `package.json`, `README.md`, `LICENSE` should ship):

```text
.vscode/**
.vscode-test/**
src/**
webview-ui/**
test/**
esbuild.config.mjs
tsconfig.json
*.ts
*.map
```

Build and package locally:

```bash
npm run package
# Outputs: simple-api-client-0.1.0.vsix
```

Install locally to verify before publishing:

```bash
code --install-extension simple-api-client-0.1.0.vsix
```

---

## 7. Publishing / Deployment to Marketplaces

### Option A: Visual Studio Code Marketplace (Official Microsoft Store)
1. Create an Azure DevOps organization at `https://dev.azure.com`.
2. Create a **Personal Access Token (PAT)** with scope **Marketplace -> Manage** (organization: *All accessible organizations*).
3. Create a Publisher account at `https://marketplace.visualstudio.com/manage` matching `"publisher"` in `package.json`.
4. Log in and publish using `vsce`:
   ```bash
   npx vsce login your-publisher-id
   npx vsce publish
   ```
5. To bump versions automatically:
   ```bash
   npx vsce publish patch   # 0.1.0 -> 0.1.1
   npx vsce publish minor   # 0.1.0 -> 0.2.0
   ```

### Option B: Open VSX Registry (For VSCodium, Cursor, Windsurf, Eclipse Theia)
```bash
npm install -D ovsx
npx ovsx publish simple-api-client-0.1.0.vsix -p <OPEN_VSX_TOKEN>
```

### Option C: Internal / Private Distribution
If this tool is for your company or personal use without public publishing, distribute the `.vsix` via GitHub Releases or an internal artifact server and install via:
```bash
code --install-extension simple-api-client-0.1.0.vsix
```
Or in VS Code UI: **Extensions view (`Ctrl+Shift+X`) -> `...` menu -> Install from VSIX...**
