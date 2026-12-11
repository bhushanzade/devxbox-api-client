# 5. Distribution, Demo GIF & Launch Playbook

This guide covers publishing **DevXbox API Client** to both **Visual Studio Marketplace** and **Open VSX**, recording a high-converting 20–30 second demo GIF, and launching across developer communities.

---

## 1. Publish to Both Marketplaces

### A. Visual Studio Code Marketplace
```powershell
npx.cmd vsce login devxbox
npx.cmd vsce publish
```

### B. Open VSX Registry (Reaches Cursor, Windsurf, VSCodium & Antigravity IDE)
1. Create an account & namespace (`devxbox`) at https://open-vsx.org and generate an Access Token.
2. Publish the packaged `.vsix`:
```powershell
npx.cmd ovsx publish devxbox-api-client-0.1.0.vsix -p <OPEN_VSX_TOKEN>
```

---

## 2. 20–30 Second Demo GIF Script

Record at `1280x720` (e.g., using ScreenToGif or OBS) so text stays crisp in `README.md` and social feeds:

1. **(0–5s) Generate CRUD Collection:** Click the rocket icon (`Generate CRUD Collection`), enter `users` + `http://localhost:3000/api`.
2. **(5–12s) Send `POST`:** Open `Create user`, hit `Ctrl+Enter` → show `201 Created` syntax-highlighted JSON response.
3. **(12–18s) 1-Click Variable Capture:** In the capture bar, save `id` → `{{userId}}`.
4. **(18–26s) Chain `GET` / `PUT` / `DELETE`:** Switch to `Get user by ID` / `Update user` / `Delete user` and hit `Send ⚡` showing `{{userId}}` resolved live below the URL bar.
5. **(26–30s) Wrap:** Click `⚡ Why DevXbox` to show the zero-telemetry & Code-to-Request roadmap card.

Upload the GIF to `docs/demo.gif` in your GitHub repo and uncomment the image block at the top of `README.md`.

---

## 3. Ready-to-Use Launch Posts

### LinkedIn / X (Twitter)
> Tired of heavy API clients forcing logins and cloud sync just to test `localhost` CRUD endpoints?
>
> I built **DevXbox API Client** — an ~86 KB, zero-telemetry, git-friendly REST & CRUD API client inside VS Code, Antigravity IDE, Cursor & Windsurf:
> - 1-click CRUD collection generator (`List / Get / Create / Update / Delete`)
> - 1-click response field capture into `{{variables}}`
> - Git-native `.api-client/*.json` collections + OS keychain `SecretStorage`
> - Zero `'unsafe-inline'` CSP & zero telemetry
>
> Next on the roadmap: **Code-to-Request** CodeLens (`▶ Send Request`) directly above Express, NestJS, FastAPI & Spring Boot routes!
>
> Try it & inspect the source: https://github.com/bhushanzade/devxbox-api-client

### Reddit (`r/vscode`, `r/webdev`, `r/javascript`) & Dev.to
- **Title:** *I built an ~86 KB, zero-telemetry, git-friendly CRUD API client inside VS Code (no login, no cloud lock-in)*
- **Body highlights:**
  - Share why you built it (lightweight alternative when all you need is fast CRUD testing in `.api-client/` JSON files committed alongside your code).
  - Include the 20–30s GIF right at the top.
  - Link `SECURITY.md` so security-conscious devs can verify zero telemetry, strict CSP, and cross-origin redirect credential stripping.
  - Ask for feedback on which backend framework to prioritize first for CodeLens **Code-to-Request** (`Express`, `NestJS`, `FastAPI`, or `Spring Boot`).
