# 3. Simple CRUD Workflows & Data Schemas

To make **Create, Read, Update, and Delete (CRUD)** API testing effortless inside VS Code, the extension should model requests cleanly, auto-apply `Content-Type: application/json` for JSON bodies, support `{{variable}}` placeholders, and provide quick CRUD templates.

---

## Core Data Models (`src/types/models.ts`)

```ts
export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";

export interface KeyValuePair {
  id: string;
  key: string;
  value: string;
  enabled: boolean;
}

export type AuthConfig =
  | { type: "none" }
  | { type: "bearer"; token: string }
  | { type: "basic"; username: string; password: string }
  | { type: "apikey"; key: string; value: string; addTo: "header" | "query" };

export type BodyConfig =
  | { mode: "none" }
  | { mode: "json"; raw: string }
  | { mode: "text"; raw: string }
  | { mode: "urlencoded"; entries: KeyValuePair[] }
  | { mode: "formdata"; entries: KeyValuePair[] };

export interface ApiRequestItem {
  id: string;
  name: string;
  method: HttpMethod;
  url: string;
  params: KeyValuePair[];
  headers: KeyValuePair[];
  auth: AuthConfig;
  body: BodyConfig;
  updatedAt: string;
}

export interface ApiCollection {
  id: string;
  name: string;
  requests: ApiRequestItem[];
}

export interface ApiResponseResult {
  status: number;
  statusText: string;
  durationMs: number;
  sizeBytes: number;
  headers: Record<string, string>;
  bodyText: string;
  isJson: boolean;
}
```

---

## How Simple CRUD Works End-to-End

Assume a developer is testing a standard REST resource (for example, `{{baseUrl}}/users`, where `baseUrl = http://localhost:3000/api`).

| CRUD Operation | HTTP Method | Endpoint Pattern | Request Body | Expected Status |
| --- | --- | --- | --- | --- |
| **Create** | `POST` | `{{baseUrl}}/users` | JSON payload (`{ "name": "Ada", "role": "admin" }`) | `201 Created` |
| **Read (List)** | `GET` | `{{baseUrl}}/users?page=1&limit=10` | None | `200 OK` |
| **Read (One)** | `GET` | `{{baseUrl}}/users/{{userId}}` | None | `200 OK` |
| **Update (Full)** | `PUT` | `{{baseUrl}}/users/{{userId}}` | Full JSON resource object | `200 OK` |
| **Update (Partial)** | `PATCH` | `{{baseUrl}}/users/{{userId}}` | Partial JSON fields (`{ "role": "owner" }`) | `200 OK` |
| **Delete** | `DELETE` | `{{baseUrl}}/users/{{userId}}` | None | `200 OK` or `204 No Content` |

### UX Features That Make CRUD Fast in VS Code
1. **"Generate CRUD Collection" Command:** Prompt for a base URL + resource name (e.g., `users`), and automatically scaffold all 5 requests (`List`, `Get by ID`, `Create`, `Update`, `Delete`) into `.api-client/collections/users.json`.
2. **Smart JSON Defaults:** When the user switches the method to `POST`, `PUT`, or `PATCH`, automatically focus the Body tab in `JSON` mode and inject `Content-Type: application/json` if not already set.
3. **One-Click Variable Capture:** From a `POST` response (e.g., `{ "id": "u_42" }`), allow right-clicking `"id"` in the Response Viewer -> **"Save value to {{userId}}"** so the subsequent `GET`, `PATCH`, and `DELETE` calls work immediately without copy-pasting.

---

## Variable Interpolation (`VariableResolver.ts`)

Before sending any request, resolve `{{variableName}}` across:
- `url`
- enabled `params` keys & values
- enabled `headers` keys & values
- `auth` fields
- `body.raw` / `urlencoded` values

```ts
export function interpolateString(
  input: string,
  variables: Record<string, string>
): string {
  return input.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (match, key) => {
    return Object.prototype.hasOwnProperty.call(variables, key)
      ? variables[key]
      : match;
  });
}
```

**Resolution Priority (lowest to highest):**
1. Global variables
2. Active Environment variables (`.api-client/environments/dev.json`)
3. Secret overrides from `vscode.SecretStorage`

---

## Request Execution Engine (`HttpRunner.ts`)

Using Node.js 18+ built-in `fetch` (powered by `undici`) with `AbortController` for timeouts and user cancellation:

```ts
export async function executeRequest(
  req: ApiRequestItem,
  variables: Record<string, string>,
  signal: AbortSignal,
  timeoutMs = 30_000
): Promise<ApiResponseResult> {
  const resolvedUrl = interpolateString(req.url.trim(), variables);
  const url = new URL(resolvedUrl);

  for (const param of req.params) {
    if (param.enabled && param.key) {
      url.searchParams.append(
        interpolateString(param.key, variables),
        interpolateString(param.value, variables)
      );
    }
  }

  const headers = new Headers();
  for (const h of req.headers) {
    if (h.enabled && h.key) {
      headers.set(
        interpolateString(h.key, variables),
        interpolateString(h.value, variables)
      );
    }
  }

  // Apply Auth
  if (req.auth.type === "bearer" && req.auth.token) {
    headers.set("Authorization", `Bearer ${interpolateString(req.auth.token, variables)}`);
  } else if (req.auth.type === "basic") {
    const user = interpolateString(req.auth.username, variables);
    const pass = interpolateString(req.auth.password, variables);
    headers.set("Authorization", `Basic ${Buffer.from(`${user}:${pass}`).toString("base64")}`);
  } else if (req.auth.type === "apikey" && req.auth.key) {
    const k = interpolateString(req.auth.key, variables);
    const v = interpolateString(req.auth.value, variables);
    if (req.auth.addTo === "header") headers.set(k, v);
    else url.searchParams.set(k, v);
  }

  // Apply Body (only for methods that carry a body)
  let body: string | URLSearchParams | undefined;
  const methodsWithBody = new Set(["POST", "PUT", "PATCH", "DELETE"]);
  if (methodsWithBody.has(req.method) && req.body.mode !== "none") {
    if (req.body.mode === "json") {
      if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
      body = interpolateString(req.body.raw, variables);
    } else if (req.body.mode === "text") {
      if (!headers.has("Content-Type")) headers.set("Content-Type", "text/plain");
      body = interpolateString(req.body.raw, variables);
    } else if (req.body.mode === "urlencoded") {
      const form = new URLSearchParams();
      for (const entry of req.body.entries) {
        if (entry.enabled && entry.key) {
          form.append(
            interpolateString(entry.key, variables),
            interpolateString(entry.value, variables)
          );
        }
      }
      body = form;
    }
  }

  const timeoutController = new AbortController();
  const timer = setTimeout(() => timeoutController.abort(), timeoutMs);
  const combinedSignal = AbortSignal.any([signal, timeoutController.signal]);

  const startedAt = performance.now();
  try {
    const res = await fetch(url, {
      method: req.method,
      headers,
      body,
      signal: combinedSignal,
    });

    const buffer = await res.arrayBuffer();
    const durationMs = Math.round(performance.now() - startedAt);
    const bodyText = new TextDecoder("utf-8").decode(buffer);

    const resHeaders: Record<string, string> = {};
    res.headers.forEach((value, key) => {
      resHeaders[key] = value;
    });

    const contentType = res.headers.get("content-type") ?? "";
    const isJson = contentType.includes("application/json") || contentType.includes("+json");

    return {
      status: res.status,
      statusText: res.statusText,
      durationMs,
      sizeBytes: buffer.byteLength,
      headers: resHeaders,
      bodyText,
      isJson,
    };
  } finally {
    clearTimeout(timer);
  }
}
```

---

## Example Saved Collection File (`.api-client/collections/users.json`)

```json
{
  "id": "col_users",
  "name": "Users CRUD",
  "requests": [
    {
      "id": "req_create_user",
      "name": "Create User",
      "method": "POST",
      "url": "{{baseUrl}}/users",
      "params": [],
      "headers": [
        { "id": "h1", "key": "Content-Type", "value": "application/json", "enabled": true }
      ],
      "auth": { "type": "bearer", "token": "{{apiToken}}" },
      "body": {
        "mode": "json",
        "raw": "{\n  \"name\": \"Ada Lovelace\",\n  \"email\": \"ada@example.com\"\n}"
      },
      "updatedAt": "2026-12-12T00:00:00.000Z"
    }
  ]
}
```
