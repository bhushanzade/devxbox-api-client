# Changelog

All notable changes to **DevXbox API Client** will be documented in this file.

## [0.1.0] - 2026-12-12

### Added
- Initial production release of **DevXbox API Client** (`devxbox-api-client`).
- Activity Bar **Collections** and **History** views with 1-click **Generate CRUD Collection** wizard (`List`, `Get`, `Create`, `Update`, `Delete`).
- Modern React Webview request & response editor with Vertical/Horizontal split toggle, live `{{variable}}` URL preview, inline `{ } Vars` environment editor, JSON beautify/minify/validation, syntax-highlighted JSON viewer, and 1-click JSON field capture.
- cURL import & clipboard export (with automatic secret masking).
- Security hardening: strict zero-`unsafe-inline` Webview CSP, Zod IPC & JSON validation, `http://`/`https://` URL allowlist, CRLF header injection protection, cross-origin redirect credential stripping, `5 MB` streaming response cap, `SecretStorage` integration, and Workspace Trust isolation.
