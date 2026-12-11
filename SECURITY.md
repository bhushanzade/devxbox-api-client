# Security Policy & Trust Guarantees — DevXbox API Client

DevXbox API Client is designed to be transparent, local-first, and safe for everyday developer use.

## Security Controls Implemented

1. **Zero Telemetry & Local-Only Execution**
   - No analytics, tracking, crash reporting, or remote backend servers.
   - HTTP requests go directly from your machine to the URL you configure.

2. **Strict Webview Content Security Policy (CSP)**
   - Webviews enforce `default-src 'none'`, `style-src ${webview.cspSource}`, and `script-src 'nonce-<128-bit-random>'` with **zero `'unsafe-inline'`** scripts or styles.
   - Webview filesystem access (`localResourceRoots`) is locked strictly to `dist/webview`.
   - API responses are rendered as React text/token nodes (never `innerHTML` or `eval`).

3. **Encrypted Secret Management**
   - API tokens stored via **Set Secret Variable** use `vscode.SecretStorage` (OS keychain) and are never written to `.api-client/*.json` or sent to the Webview UI.
   - **Copy as cURL** masks `SecretStorage` keys as `<REDACTED:name>` so secrets are not copied to the clipboard in plaintext.
   - **History** redacts `Authorization`, `Cookie`, `X-API-Key`, token/secret/password headers, query parameters, and form fields.
   - Error messages scrub known secret values before display.

4. **Network & Redirect Protections**
   - Only `http://` and `https://` URLs are allowed (`file://`, `ftp://`, `javascript:`, etc. are rejected).
   - Header names and values reject CR/LF characters to prevent header injection.
   - Cross-origin redirects strip sensitive headers (`Authorization`, `Cookie`, `X-API-Key`, etc.) and cap redirect hops at `5`.
   - Responses are read via a streaming cap (`5 MB` preview limit) and `30s` default timeout (`AbortController`) to prevent memory exhaustion or hanging requests.

5. **Workspace Trust & Storage Safety**
   - Declares `capabilities.untrustedWorkspaces: "limited"`. In untrusted workspaces, `.api-client/` files inside the repository are not read or written; the extension isolates storage to VS Code's `globalStorageUri`.
   - All IPC messages from Webview to Extension Host and saved JSON files are validated with `zod`, guarded against prototype pollution (`__proto__`/`constructor`/`prototype`), path traversal, and oversized (`> 2 MB`) JSON files.

## Maintainer & Security Contact

- **Author:** Bhushan Zade
- **GitHub:** https://github.com/bhushanzade
- **LinkedIn:** https://www.linkedin.com/in/bhushanzade
- **Portfolio:** https://bhushanz.netlify.app/
