import React from "react";
import { AuthConfig } from "../types";

interface AuthPanelProps {
  auth: AuthConfig;
  onChange: (next: AuthConfig) => void;
}

export const AuthPanel: React.FC<AuthPanelProps> = ({ auth, onChange }) => {
  const handleTypeChange = (nextType: AuthConfig["type"]) => {
    switch (nextType) {
      case "none":
        onChange({ type: "none" });
        break;
      case "bearer":
        onChange({ type: "bearer", token: "" });
        break;
      case "basic":
        onChange({ type: "basic", username: "", password: "" });
        break;
      case "apikey":
        onChange({ type: "apikey", key: "X-API-Key", value: "", addTo: "header" });
        break;
    }
  };

  return (
    <div className="panel-section">
      <div className="field-row">
        <label htmlFor="auth-type">Auth Type</label>
        <select
          id="auth-type"
          value={auth.type}
          onChange={(e) => handleTypeChange(e.target.value as AuthConfig["type"])}
        >
          <option value="none">No Auth</option>
          <option value="bearer">Bearer Token</option>
          <option value="basic">Basic Auth</option>
          <option value="apikey">API Key</option>
        </select>
      </div>

      {auth.type === "bearer" && (
        <div className="field-row">
          <label htmlFor="bearer-token">Token</label>
          <input
            id="bearer-token"
            type="text"
            placeholder="e.g., {{apiToken}}"
            value={auth.token}
            onChange={(e) => onChange({ type: "bearer", token: e.target.value })}
          />
        </div>
      )}

      {auth.type === "basic" && (
        <>
          <div className="field-row">
            <label htmlFor="basic-user">Username</label>
            <input
              id="basic-user"
              type="text"
              value={auth.username}
              onChange={(e) => onChange({ ...auth, username: e.target.value })}
            />
          </div>
          <div className="field-row">
            <label htmlFor="basic-pass">Password</label>
            <input
              id="basic-pass"
              type="password"
              value={auth.password}
              onChange={(e) => onChange({ ...auth, password: e.target.value })}
            />
          </div>
        </>
      )}

      {auth.type === "apikey" && (
        <>
          <div className="field-row">
            <label htmlFor="apikey-name">Key</label>
            <input
              id="apikey-name"
              type="text"
              value={auth.key}
              onChange={(e) => onChange({ ...auth, key: e.target.value })}
            />
          </div>
          <div className="field-row">
            <label htmlFor="apikey-val">Value</label>
            <input
              id="apikey-val"
              type="text"
              placeholder="e.g., {{apiKey}}"
              value={auth.value}
              onChange={(e) => onChange({ ...auth, value: e.target.value })}
            />
          </div>
          <div className="field-row">
            <label htmlFor="apikey-target">Add To</label>
            <select
              id="apikey-target"
              value={auth.addTo}
              onChange={(e) =>
                onChange({ ...auth, addTo: e.target.value as "header" | "query" })
              }
            >
              <option value="header">Header</option>
              <option value="query">Query Params</option>
            </select>
          </div>
        </>
      )}
    </div>
  );
};
