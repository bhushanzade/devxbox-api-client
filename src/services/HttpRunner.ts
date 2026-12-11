import { ApiRequestItem, ApiResponseResult, HttpMethod, KeyValuePair } from "../types/models.js";
import { interpolateString } from "./VariableResolver.js";

const MAX_RESPONSE_BYTES = 5 * 1024 * 1024; // 5 MB streaming preview cap
const MAX_REDIRECTS = 5;
const METHODS_WITH_BODY = new Set<HttpMethod>(["POST", "PUT", "PATCH", "DELETE"]);
const SENSITIVE_HEADER_NAMES = new Set([
  "authorization",
  "proxy-authorization",
  "cookie",
  "set-cookie",
  "x-api-key",
  "x-auth-token",
]);

export interface PreparedHttpRequest {
  url: URL;
  method: HttpMethod;
  headers: Headers;
  body: string | URLSearchParams | undefined;
}

function assertSafeUrl(rawUrl: string): URL {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error("Request URL is empty.");
  }

  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  const candidate = hasScheme ? trimmed : `http://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error("Invalid request URL.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Unsupported URL protocol "${parsed.protocol}". Only http: and https: are allowed.`);
  }

  return parsed;
}

function assertNoCrLf(value: string, label: string): void {
  if (/[\r\n]/.test(value)) {
    throw new Error(`Invalid ${label}: newline characters are not permitted.`);
  }
}

function isSensitiveKey(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    SENSITIVE_HEADER_NAMES.has(lower) ||
    lower.includes("token") ||
    lower.includes("secret") ||
    lower.includes("password") ||
    lower.includes("api-key") ||
    lower.includes("api_key") ||
    lower.includes("apikey") ||
    lower.includes("auth") ||
    lower.includes("session")
  );
}

/**
 * Builds the resolved URL, headers, auth, and body prior to execution or cURL export.
 */
export function prepareHttpRequest(
  req: ApiRequestItem,
  variables: Record<string, string>
): PreparedHttpRequest {
  const rawUrl = interpolateString(req.url.trim(), variables);
  const url = assertSafeUrl(rawUrl);

  for (const param of req.params) {
    if (param.enabled && param.key.trim()) {
      url.searchParams.append(
        interpolateString(param.key, variables),
        interpolateString(param.value, variables)
      );
    }
  }

  const headers = new Headers();
  for (const h of req.headers) {
    if (h.enabled && h.key.trim()) {
      const k = interpolateString(h.key, variables);
      const v = interpolateString(h.value, variables);
      assertNoCrLf(k, "header name");
      assertNoCrLf(v, "header value");
      headers.set(k, v);
    }
  }

  if (req.auth.type === "bearer" && req.auth.token) {
    const token = interpolateString(req.auth.token, variables);
    assertNoCrLf(token, "bearer token");
    headers.set("Authorization", `Bearer ${token}`);
  } else if (req.auth.type === "basic") {
    const user = interpolateString(req.auth.username, variables);
    const pass = interpolateString(req.auth.password, variables);
    assertNoCrLf(user, "username");
    assertNoCrLf(pass, "password");
    const encoded = Buffer.from(`${user}:${pass}`, "utf-8").toString("base64");
    headers.set("Authorization", `Basic ${encoded}`);
  } else if (req.auth.type === "apikey" && req.auth.key.trim()) {
    const k = interpolateString(req.auth.key, variables);
    const v = interpolateString(req.auth.value, variables);
    assertNoCrLf(k, "API key name");
    assertNoCrLf(v, "API key value");
    if (req.auth.addTo === "header") {
      headers.set(k, v);
    } else {
      url.searchParams.set(k, v);
    }
  }

  let body: string | URLSearchParams | undefined;
  if (METHODS_WITH_BODY.has(req.method) && req.body.mode !== "none") {
    if (req.body.mode === "json") {
      if (!headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }
      body = interpolateString(req.body.raw, variables);
    } else if (req.body.mode === "text") {
      if (!headers.has("Content-Type")) {
        headers.set("Content-Type", "text/plain");
      }
      body = interpolateString(req.body.raw, variables);
    } else if (req.body.mode === "urlencoded") {
      const form = new URLSearchParams();
      for (const entry of req.body.entries) {
        if (entry.enabled && entry.key.trim()) {
          form.append(
            interpolateString(entry.key, variables),
            interpolateString(entry.value, variables)
          );
        }
      }
      body = form;
    }
  }

  return { url, method: req.method, headers, body };
}

async function readResponseWithCap(
  res: Response,
  maxBytes: number
): Promise<{ bodyText: string; sizeBytes: number; truncated: boolean }> {
  if (!res.body) {
    return { bodyText: "", sizeBytes: 0, truncated: false };
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalCollected = 0;
  let truncated = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (!value || value.byteLength === 0) {
        continue;
      }
      const remaining = maxBytes - totalCollected;
      if (value.byteLength > remaining) {
        if (remaining > 0) {
          chunks.push(value.subarray(0, remaining));
          totalCollected += remaining;
        }
        truncated = true;
        await reader.cancel("Response preview size limit reached");
        break;
      }
      chunks.push(value);
      totalCollected += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(totalCollected);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const bodyText = new TextDecoder("utf-8").decode(merged);
  return { bodyText, sizeBytes: totalCollected, truncated };
}

function stripSensitiveHeaders(headers: Headers): void {
  for (const key of Array.from(headers.keys())) {
    if (isSensitiveKey(key)) {
      headers.delete(key);
    }
  }
}

/**
 * Executes an HTTP request in the Node.js Extension Host (no CORS restrictions).
 * Enforces http/https-only URLs, streaming size caps, timeouts, and cross-origin
 * credential stripping on redirects.
 */
export async function executeRequest(
  req: ApiRequestItem,
  variables: Record<string, string>,
  externalSignal?: AbortSignal,
  timeoutMs = 30_000
): Promise<ApiResponseResult> {
  const prepared = prepareHttpRequest(req, variables);

  const timeoutController = new AbortController();
  const timer = setTimeout(() => timeoutController.abort(new Error("Request timed out")), timeoutMs);
  const signal = externalSignal
    ? AbortSignal.any([externalSignal, timeoutController.signal])
    : timeoutController.signal;

  const startedAt = performance.now();
  try {
    let currentUrl = prepared.url;
    let currentMethod: string = prepared.method;
    const currentHeaders = new Headers(prepared.headers);
    let currentBody = prepared.body;
    let res: Response | undefined;

    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      res = await fetch(currentUrl, {
        method: currentMethod,
        headers: currentHeaders,
        body: currentBody,
        redirect: "manual",
        signal,
      });

      const isRedirect =
        res.status === 301 ||
        res.status === 302 ||
        res.status === 303 ||
        res.status === 307 ||
        res.status === 308;

      if (!isRedirect) {
        break;
      }

      const location = res.headers.get("location");
      if (!location) {
        break;
      }
      await res.body?.cancel();

      if (hop === MAX_REDIRECTS) {
        throw new Error(`Too many redirects (>${MAX_REDIRECTS}).`);
      }

      const nextUrl = assertSafeUrl(new URL(location, currentUrl).toString());
      if (nextUrl.origin !== currentUrl.origin) {
        stripSensitiveHeaders(currentHeaders);
      }

      if (
        res.status === 303 ||
        ((res.status === 301 || res.status === 302) && currentMethod === "POST")
      ) {
        currentMethod = "GET";
        currentBody = undefined;
        currentHeaders.delete("content-type");
        currentHeaders.delete("content-length");
      }

      currentUrl = nextUrl;
    }

    if (!res) {
      throw new Error("No HTTP response received.");
    }

    const { bodyText, sizeBytes, truncated } = await readResponseWithCap(res, MAX_RESPONSE_BYTES);
    const durationMs = Math.round(performance.now() - startedAt);

    const resHeaders: Record<string, string> = {};
    res.headers.forEach((value, key) => {
      resHeaders[key] = value;
    });

    const contentType = res.headers.get("content-type") ?? "";
    const isJson =
      contentType.toLowerCase().includes("application/json") ||
      contentType.toLowerCase().includes("+json") ||
      looksLikeJson(bodyText);

    return {
      status: res.status,
      statusText: res.statusText,
      durationMs,
      sizeBytes,
      truncated,
      headers: resHeaders,
      bodyText,
      isJson,
    };
  } finally {
    clearTimeout(timer);
  }
}

function looksLikeJson(text: string): boolean {
  const trimmed = text.trim();
  if (!(trimmed.startsWith("{") || trimmed.startsWith("["))) {
    return false;
  }
  try {
    JSON.parse(trimmed);
    return true;
  } catch {
    return false;
  }
}

function shellEscape(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`;
}

/**
 * Exports a request draft as a copy-pasteable cURL command.
 * Any keys present in secretKeys are masked as <REDACTED:key> so secrets
 * are not copied to the OS clipboard in plaintext.
 */
export function buildCurlCommand(
  req: ApiRequestItem,
  nonSecretVariables: Record<string, string>,
  secretKeys: Iterable<string> = []
): string {
  const maskedVars: Record<string, string> = { ...nonSecretVariables };
  for (const key of secretKeys) {
    maskedVars[key] = `<REDACTED:${key}>`;
  }

  const prepared = prepareHttpRequest(req, maskedVars);
  const parts: string[] = [`curl -X ${prepared.method}`, shellEscape(prepared.url.toString())];

  prepared.headers.forEach((val, key) => {
    parts.push(`-H ${shellEscape(`${key}: ${val}`)}`);
  });

  if (prepared.body !== undefined) {
    const bodyStr =
      prepared.body instanceof URLSearchParams ? prepared.body.toString() : prepared.body;
    parts.push(`-d ${shellEscape(bodyStr)}`);
  }

  return parts.join(" \\\n  ");
}

/**
 * Parses basic cURL commands into an ApiRequestItem draft.
 */
export function parseCurlCommand(
  curlText: string,
  collectionId: string,
  idFactory: () => string
): ApiRequestItem {
  const normalized = curlText.replace(/\\\r?\n/g, " ").trim();
  const tokens = tokenizeShellArgs(normalized);
  if (tokens.length === 0 || tokens[0].toLowerCase() !== "curl") {
    throw new Error("Input must start with 'curl'.");
  }

  let method: HttpMethod | undefined;
  let url = "";
  const headers: KeyValuePair[] = [];
  let rawBody: string | undefined;

  for (let i = 1; i < tokens.length; i++) {
    const tok = tokens[i];
    if ((tok === "-X" || tok === "--request") && tokens[i + 1]) {
      const candidate = tokens[++i].toUpperCase();
      if (["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].includes(candidate)) {
        method = candidate as HttpMethod;
      }
    } else if ((tok === "-H" || tok === "--header") && tokens[i + 1]) {
      const headerLine = tokens[++i];
      const colonIdx = headerLine.indexOf(":");
      if (colonIdx > 0) {
        headers.push({
          id: idFactory(),
          key: headerLine.slice(0, colonIdx).trim(),
          value: headerLine.slice(colonIdx + 1).trim(),
          enabled: true,
        });
      }
    } else if (
      (tok === "-d" || tok === "--data" || tok === "--data-raw" || tok === "--data-binary") &&
      tokens[i + 1]
    ) {
      rawBody = tokens[++i];
    } else if (!tok.startsWith("-") && !url) {
      url = tok;
    }
  }

  const parsedUrl = assertSafeUrl(url);
  const resolvedMethod: HttpMethod = method ?? (rawBody !== undefined ? "POST" : "GET");
  const isJsonBody =
    rawBody !== undefined &&
    (headers.some(
      (h) => h.key.toLowerCase() === "content-type" && h.value.toLowerCase().includes("json")
    ) ||
      looksLikeJson(rawBody));

  return {
    id: idFactory(),
    collectionId,
    name: `${resolvedMethod} ${parsedUrl.pathname || parsedUrl.hostname}`,
    method: resolvedMethod,
    url: parsedUrl.toString(),
    params: [],
    headers,
    auth: { type: "none" },
    body:
      rawBody === undefined
        ? { mode: "none" }
        : isJsonBody
          ? { mode: "json", raw: rawBody }
          : { mode: "text", raw: rawBody },
    updatedAt: new Date().toISOString(),
  };
}

function tokenizeShellArgs(input: string): string[] {
  const args: string[] = [];
  let current = "";
  let quote: "'" | '"' | null = null;
  let escape = false;

  for (const ch of input) {
    if (escape) {
      current += ch;
      escape = false;
      continue;
    }
    if (ch === "\\" && quote !== "'") {
      escape = true;
      continue;
    }
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
    } else if (ch === "'" || ch === '"') {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current.length > 0) {
        args.push(current);
        current = "";
      }
    } else {
      current += ch;
    }
  }
  if (current.length > 0) {
    args.push(current);
  }
  return args;
}

/**
 * Clones a request with sensitive auth, headers, query params, and form fields masked
 * before storing in History.
 */
export function redactRequestForHistory(req: ApiRequestItem): ApiRequestItem {
  const maskedHeaders = req.headers.map((h) =>
    isSensitiveKey(h.key) ? { ...h, value: "••••••••" } : h
  );

  const maskedParams = req.params.map((p) =>
    isSensitiveKey(p.key) ? { ...p, value: "••••••••" } : p
  );

  let maskedBody = req.body;
  if (req.body.mode === "urlencoded") {
    maskedBody = {
      mode: "urlencoded",
      entries: req.body.entries.map((entry) =>
        isSensitiveKey(entry.key) ? { ...entry, value: "••••••••" } : entry
      ),
    };
  }

  let maskedAuth = req.auth;
  if (req.auth.type === "bearer") {
    maskedAuth = { type: "bearer", token: "••••••••" };
  } else if (req.auth.type === "basic") {
    maskedAuth = { type: "basic", username: req.auth.username, password: "••••••••" };
  } else if (req.auth.type === "apikey") {
    maskedAuth = { ...req.auth, value: "••••••••" };
  }

  return {
    ...req,
    params: maskedParams,
    headers: maskedHeaders,
    auth: maskedAuth,
    body: maskedBody,
  };
}

/**
 * Scrubs any known secret values out of error messages before displaying or logging.
 */
export function redactSecretsFromText(
  text: string,
  secretValues: Iterable<string>
): string {
  let output = text;
  for (const secret of secretValues) {
    if (secret && secret.length >= 4) {
      output = output.split(secret).join("••••••••");
    }
  }
  return output;
}
