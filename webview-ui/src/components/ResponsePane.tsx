import React, { useMemo, useState } from "react";
import { ApiResponseResult } from "../types";
import { JsonViewer } from "./JsonViewer";

interface ResponsePaneProps {
  response: ApiResponseResult | null;
  loading: boolean;
  error: string | null;
  onSaveEnvVar: (key: string, value: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const ResponsePane: React.FC<ResponsePaneProps> = ({
  response,
  loading,
  error,
  onSaveEnvVar,
}) => {
  const [tab, setTab] = useState<"body" | "headers">("body");
  const [pretty, setPretty] = useState(true);
  const [copied, setCopied] = useState(false);
  const [headerFilter, setHeaderFilter] = useState("");
  const [captureKey, setCaptureKey] = useState("id");
  const [captureVarName, setCaptureVarName] = useState("userId");

  const formattedBody = useMemo(() => {
    if (!response) {
      return "";
    }
    if (pretty && response.isJson) {
      try {
        return JSON.stringify(JSON.parse(response.bodyText), null, 2);
      } catch {
        return response.bodyText;
      }
    }
    return response.bodyText;
  }, [response, pretty]);

  const topLevelJsonFields = useMemo(() => {
    if (!response || !response.isJson) {
      return null;
    }
    try {
      const parsed = JSON.parse(response.bodyText) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const keys = Object.keys(parsed as Record<string, unknown>);
        return keys.length > 0 ? (parsed as Record<string, unknown>) : null;
      }
    } catch {
      return null;
    }
    return null;
  }, [response]);

  const handleCopyBody = async () => {
    if (!formattedBody) {
      return;
    }
    try {
      await navigator.clipboard.writeText(formattedBody);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard API may be blocked in restricted contexts
    }
  };

  const handleCapture = () => {
    if (!topLevelJsonFields) {
      return;
    }
    const keys = Object.keys(topLevelJsonFields);
    const chosenKey = Object.prototype.hasOwnProperty.call(topLevelJsonFields, captureKey)
      ? captureKey
      : keys[0];
    const rawVal = topLevelJsonFields[chosenKey];
    if (rawVal === undefined || rawVal === null) {
      return;
    }
    const strVal = typeof rawVal === "object" ? JSON.stringify(rawVal) : String(rawVal);
    if (captureVarName.trim()) {
      onSaveEnvVar(captureVarName.trim(), strVal);
    }
  };

  if (loading) {
    return (
      <div className="response-pane">
        <div className="response-empty">
          <div className="spinner-lg" />
          <div>Dispatching request via Node.js Extension Host...</div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="response-pane">
        <div className="response-error">
          <strong>Request Failed:</strong> {error}
        </div>
      </div>
    );
  }

  if (!response) {
    return (
      <div className="response-pane">
        <div className="response-empty">
          <div className="empty-icon">⚡</div>
          <div className="empty-headline">
            Ready to test. Click <strong>Send</strong> or press <code>Ctrl+Enter</code>.
          </div>
          <div className="trust-pills">
            <span className="trust-pill">~86 KB Lightweight</span>
            <span className="trust-pill">Zero Telemetry</span>
            <span className="trust-pill">No Login Required</span>
            <span className="trust-pill">Git-Friendly .api-client/</span>
          </div>
        </div>
      </div>
    );
  }

  const isSuccess = response.status >= 200 && response.status < 300;
  const isRedirect = response.status >= 300 && response.status < 400;
  const statusClass = isSuccess
    ? "status-ok"
    : isRedirect
      ? "status-warn"
      : "status-err";

  const headerEntries = Object.entries(response.headers).filter(
    ([k, v]) =>
      !headerFilter.trim() ||
      k.toLowerCase().includes(headerFilter.toLowerCase()) ||
      v.toLowerCase().includes(headerFilter.toLowerCase())
  );

  return (
    <div className="response-pane">
      <div className="response-header">
        <div className="tabs">
          <button
            type="button"
            className={`tab-btn ${tab === "body" ? "active" : ""}`}
            onClick={() => setTab("body")}
          >
            Response Body
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === "headers" ? "active" : ""}`}
            onClick={() => setTab("headers")}
          >
            Headers ({Object.keys(response.headers).length})
          </button>
        </div>

        <div className="response-meta">
          <span className={`status-badge ${statusClass}`}>
            {response.status} {response.statusText}
          </span>
          <span className="meta-pill">{response.durationMs} ms</span>
          <span className="meta-pill">{formatBytes(response.sizeBytes)}</span>
          {tab === "body" && (
            <>
              {response.isJson && (
                <button
                  type="button"
                  className="secondary-btn small-btn"
                  onClick={() => setPretty((p) => !p)}
                >
                  {pretty ? "Raw" : "Pretty"}
                </button>
              )}
              <button
                type="button"
                className="secondary-btn small-btn"
                onClick={handleCopyBody}
              >
                {copied ? "Copied ✓" : "Copy"}
              </button>
            </>
          )}
        </div>
      </div>

      {response.truncated && (
        <div className="warning-banner">
          Response exceeded 5 MB preview limit and was truncated.
        </div>
      )}

      {tab === "body" && topLevelJsonFields && (
        <div className="capture-bar">
          <span className="muted-label">Capture field → env:</span>
          <select
            value={
              Object.prototype.hasOwnProperty.call(topLevelJsonFields, captureKey)
                ? captureKey
                : Object.keys(topLevelJsonFields)[0]
            }
            onChange={(e) => setCaptureKey(e.target.value)}
            aria-label="JSON field"
          >
            {Object.keys(topLevelJsonFields).map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
          <span>→</span>
          <input
            type="text"
            value={captureVarName}
            placeholder="env var name"
            onChange={(e) => setCaptureVarName(e.target.value)}
          />
          <button
            type="button"
            className="secondary-btn small-btn"
            onClick={handleCapture}
          >
            Save {"{{"}
            {captureVarName || "var"}
            {"}}"}
          </button>
        </div>
      )}

      {tab === "body" ? (
        pretty && response.isJson ? (
          <JsonViewer jsonText={formattedBody} />
        ) : (
          <pre className="response-body">{formattedBody || "(empty body)"}</pre>
        )
      ) : (
        <div className="headers-list">
          <input
            className="header-filter-input"
            type="text"
            placeholder="Filter response headers..."
            value={headerFilter}
            onChange={(e) => setHeaderFilter(e.target.value)}
          />
          <table className="kv-table">
            <thead>
              <tr>
                <th>Header</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              {headerEntries.map(([k, v]) => (
                <tr key={k}>
                  <td className="mono-cell">{k}</td>
                  <td className="mono-cell">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
