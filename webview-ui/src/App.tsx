import React, { useEffect, useMemo, useState } from "react";
import { AuthPanel } from "./components/AuthPanel";
import { BodyEditor } from "./components/BodyEditor";
import { EnvDrawer } from "./components/EnvDrawer";
import { KeyValueTable } from "./components/KeyValueTable";
import { ResponsePane } from "./components/ResponsePane";
import { WhyDevXboxModal } from "./components/WhyDevXboxModal";
import {
  ApiRequestItem,
  ApiResponseResult,
  EnvironmentSummary,
  HostToWebviewMessage,
  HttpMethod,
} from "./types";
import { postToHost } from "./vscodeApi";

type RequestTab = "params" | "headers" | "auth" | "body";
type SplitMode = "vertical" | "horizontal";

const HTTP_METHODS: HttpMethod[] = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
];

function resolvePreviewUrl(rawUrl: string, vars: Record<string, string>): string {
  return rawUrl.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? vars[key] : match
  );
}

export const App: React.FC = () => {
  const [request, setRequest] = useState<ApiRequestItem | null>(null);
  const [environments, setEnvironments] = useState<EnvironmentSummary[]>([]);
  const [activeEnvVars, setActiveEnvVars] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<RequestTab>("params");
  const [splitMode, setSplitMode] = useState<SplitMode>("vertical");
  const [showEnvDrawer, setShowEnvDrawer] = useState(false);
  const [showWhyModal, setShowWhyModal] = useState(false);
  const [response, setResponse] = useState<ApiResponseResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  useEffect(() => {
    const handler = (event: MessageEvent<HostToWebviewMessage>) => {
      const msg = event.data;
      switch (msg.type) {
        case "LOAD_REQUEST":
          setRequest(msg.payload);
          setEnvironments(msg.environments);
          setActiveEnvVars(msg.activeEnvVariables);
          setDirty(false);
          if (
            msg.payload.body.mode !== "none" &&
            ["POST", "PUT", "PATCH"].includes(msg.payload.method)
          ) {
            setActiveTab("body");
          }
          break;
        case "REQUEST_STARTED":
          setLoading(true);
          setError(null);
          break;
        case "RESPONSE_RECEIVED":
          setLoading(false);
          setResponse(msg.payload);
          break;
        case "REQUEST_ERROR":
          setLoading(false);
          setError(msg.error);
          break;
        case "SAVE_CONFIRMED":
          setDirty(false);
          setSaveNotice("Saved ✓");
          setTimeout(() => setSaveNotice(null), 1800);
          break;
        case "ENVIRONMENTS_UPDATED":
          setEnvironments(msg.environments);
          setActiveEnvVars(msg.activeEnvVariables);
          break;
      }
    };

    window.addEventListener("message", handler);
    postToHost({ type: "WEBVIEW_READY", requestId: "init" });
    return () => window.removeEventListener("message", handler);
  }, []);

  const updateRequest = (patch: Partial<ApiRequestItem>) => {
    setRequest((prev) => (prev ? { ...prev, ...patch } : prev));
    setDirty(true);
  };

  const handleMethodChange = (nextMethod: HttpMethod) => {
    if (!request) {
      return;
    }
    const patch: Partial<ApiRequestItem> = { method: nextMethod };
    if (["POST", "PUT", "PATCH"].includes(nextMethod) && request.body.mode === "none") {
      patch.body = { mode: "json", raw: "{\n  \n}" };
      setActiveTab("body");
    }
    updateRequest(patch);
  };

  const handleSend = () => {
    if (!request || loading) {
      return;
    }
    postToHost({ type: "SEND_REQUEST", payload: request });
  };

  const handleSave = () => {
    if (!request) {
      return;
    }
    postToHost({ type: "SAVE_REQUEST", payload: request });
  };

  const addJsonHeaderPreset = () => {
    if (!request) {
      return;
    }
    const exists = request.headers.some(
      (h) => h.key.toLowerCase() === "content-type" && h.enabled
    );
    if (exists) {
      return;
    }
    updateRequest({
      headers: [
        ...request.headers,
        {
          id: `h_${crypto.randomUUID().slice(0, 8)}`,
          key: "Content-Type",
          value: "application/json",
          enabled: true,
        },
      ],
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        handleSend();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleSave();
      } else if (e.key === "Escape" && loading && request) {
        postToHost({ type: "CANCEL_REQUEST", requestId: request.id });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const resolvedUrlPreview = useMemo(() => {
    if (!request || !request.url.includes("{{")) {
      return null;
    }
    return resolvePreviewUrl(request.url, activeEnvVars);
  }, [request, activeEnvVars]);

  if (!request) {
    return (
      <div className="loading-screen">
        <div className="spinner-lg" />
        <span>Loading DevXbox API Client...</span>
      </div>
    );
  }

  const activeEnv = environments.find((e) => e.isActive);
  const enabledParams = request.params.filter((p) => p.enabled && p.key).length;
  const enabledHeaders = request.headers.filter((h) => h.enabled && h.key).length;

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand-title-wrap">
          <span className="brand-badge" title="DevXbox API Client">
            DX
          </span>
          <input
            className="request-name-input"
            type="text"
            value={request.name}
            aria-label="Request name"
            onChange={(e) => updateRequest({ name: e.target.value })}
          />
          {dirty && <span className="unsaved-dot" title="Unsaved changes" />}
        </div>

        <div className="top-actions">
          <select
            className="env-select"
            aria-label="Active environment"
            value={activeEnv?.id ?? ""}
            onChange={(e) =>
              postToHost({ type: "SELECT_ENVIRONMENT", environmentId: e.target.value })
            }
          >
            {environments.map((env) => (
              <option key={env.id} value={env.id}>
                Env: {env.name} ({env.variableCount})
              </option>
            ))}
          </select>

          <button
            type="button"
            className={`secondary-btn small-btn ${showEnvDrawer ? "btn-active" : ""}`}
            onClick={() => setShowEnvDrawer((s) => !s)}
            title="View & edit active environment variables"
          >
            {"{ }"} Vars
          </button>

          <button
            type="button"
            className="secondary-btn small-btn"
            onClick={() =>
              setSplitMode((m) => (m === "vertical" ? "horizontal" : "vertical"))
            }
            title="Toggle Vertical / Horizontal Split"
          >
            {splitMode === "vertical" ? "◫ Side" : "⊟ Stack"}
          </button>

          <button
            type="button"
            className={`secondary-btn small-btn ${showWhyModal ? "btn-active" : ""}`}
            onClick={() => setShowWhyModal((s) => !s)}
            title="Why DevXbox API Client & Roadmap"
          >
            ⚡ Why DevXbox
          </button>

          <button
            type="button"
            className="secondary-btn small-btn"
            onClick={() => postToHost({ type: "COPY_AS_CURL", payload: request })}
          >
            Copy cURL
          </button>

          <button type="button" className="secondary-btn small-btn" onClick={handleSave}>
            {saveNotice ? saveNotice : dirty ? "Save *" : "Save"}
          </button>
        </div>
      </header>

      {showEnvDrawer && (
        <EnvDrawer
          envName={activeEnv?.name ?? "Local"}
          variables={activeEnvVars}
          onSaveVar={(key, value) => postToHost({ type: "SAVE_ENV_VAR", key, value })}
          onDeleteVar={(key) => postToHost({ type: "DELETE_ENV_VAR", key })}
          onClose={() => setShowEnvDrawer(false)}
        />
      )}

      {showWhyModal && <WhyDevXboxModal onClose={() => setShowWhyModal(false)} />}

      <div className="url-bar-shell">
        <div className="url-bar">
          <select
            className={`method-select method-${request.method.toLowerCase()}`}
            value={request.method}
            onChange={(e) => handleMethodChange(e.target.value as HttpMethod)}
          >
            {HTTP_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <input
            className="url-input"
            type="text"
            placeholder="https://api.example.com/resource or {{baseUrl}}/users"
            value={request.url}
            onChange={(e) => updateRequest({ url: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                handleSend();
              }
            }}
          />

          {loading ? (
            <button
              type="button"
              className="danger-btn send-btn"
              onClick={() => postToHost({ type: "CANCEL_REQUEST", requestId: request.id })}
            >
              Cancel
            </button>
          ) : (
            <button type="button" className="primary-btn send-btn" onClick={handleSend}>
              Send ⚡
            </button>
          )}
        </div>

        {resolvedUrlPreview && (
          <div className="resolved-preview">
            <span className="resolved-label">Resolved</span>
            <code className="resolved-url">{resolvedUrlPreview}</code>
          </div>
        )}
      </div>

      <main className={`split-layout split-${splitMode}`}>
        <section className="request-pane">
          <div className="tabs-row">
            <div className="tabs">
              <button
                type="button"
                className={`tab-btn ${activeTab === "params" ? "active" : ""}`}
                onClick={() => setActiveTab("params")}
              >
                Params {enabledParams > 0 && <span className="count-pill">{enabledParams}</span>}
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === "headers" ? "active" : ""}`}
                onClick={() => setActiveTab("headers")}
              >
                Headers {enabledHeaders > 0 && <span className="count-pill">{enabledHeaders}</span>}
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === "auth" ? "active" : ""}`}
                onClick={() => setActiveTab("auth")}
              >
                Auth {request.auth.type !== "none" && <span className="accent-dot" />}
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === "body" ? "active" : ""}`}
                onClick={() => setActiveTab("body")}
              >
                Body {request.body.mode !== "none" && <span className="count-pill">{request.body.mode}</span>}
              </button>
            </div>

            {activeTab === "headers" && (
              <button
                type="button"
                className="secondary-btn small-btn preset-btn"
                onClick={addJsonHeaderPreset}
              >
                + JSON Header
              </button>
            )}
          </div>

          <div className="tab-content">
            {activeTab === "params" && (
              <KeyValueTable
                items={request.params}
                onChange={(params) => updateRequest({ params })}
                keyPlaceholder="Query Param"
                valuePlaceholder="Value"
              />
            )}
            {activeTab === "headers" && (
              <KeyValueTable
                items={request.headers}
                onChange={(headers) => updateRequest({ headers })}
                keyPlaceholder="Header"
                valuePlaceholder="Value"
              />
            )}
            {activeTab === "auth" && (
              <AuthPanel
                auth={request.auth}
                onChange={(auth) => updateRequest({ auth })}
              />
            )}
            {activeTab === "body" && (
              <BodyEditor
                body={request.body}
                onChange={(body) => updateRequest({ body })}
              />
            )}
          </div>
        </section>

        <ResponsePane
          response={response}
          loading={loading}
          error={error}
          onSaveEnvVar={(key, value) => postToHost({ type: "SAVE_ENV_VAR", key, value })}
        />
      </main>

      <footer className="shortcut-bar">
        <span>
          DevXbox API Client &nbsp;•&nbsp; by{" "}
          <a
            className="author-link"
            href="https://bhushanz.netlify.app/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Bhushan Zade
          </a>
        </span>
        <span>
          <kbd>Ctrl+Enter</kbd> Send &nbsp;•&nbsp; <kbd>Ctrl+S</kbd> Save &nbsp;•&nbsp; <kbd>Esc</kbd> Cancel
        </span>
      </footer>
    </div>
  );
};
