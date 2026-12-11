import React, { useMemo } from "react";
import { BodyConfig } from "../types";
import { KeyValueTable } from "./KeyValueTable";

interface BodyEditorProps {
  body: BodyConfig;
  onChange: (next: BodyConfig) => void;
}

export const BodyEditor: React.FC<BodyEditorProps> = ({ body, onChange }) => {
  const jsonValidation = useMemo(() => {
    if (body.mode !== "json") {
      return null;
    }
    const trimmed = body.raw.trim();
    if (!trimmed) {
      return { valid: true, message: "Empty JSON" };
    }
    // Allow {{var}} placeholders inside JSON validation preview
    const placeholderSafe = trimmed.replace(/\{\{\s*[a-zA-Z0-9_.-]+\s*\}\}/g, "0");
    try {
      JSON.parse(placeholderSafe);
      return { valid: true, message: "Valid JSON" };
    } catch (err) {
      return {
        valid: false,
        message: err instanceof Error ? err.message : "Invalid JSON",
      };
    }
  }, [body]);

  const handleModeChange = (mode: BodyConfig["mode"]) => {
    switch (mode) {
      case "none":
        onChange({ mode: "none" });
        break;
      case "json":
        onChange({
          mode: "json",
          raw: body.mode === "json" || body.mode === "text" ? body.raw : "{\n  \n}",
        });
        break;
      case "text":
        onChange({
          mode: "text",
          raw: body.mode === "json" || body.mode === "text" ? body.raw : "",
        });
        break;
      case "urlencoded":
        onChange({
          mode: "urlencoded",
          entries: body.mode === "urlencoded" ? body.entries : [],
        });
        break;
    }
  };

  const formatJson = () => {
    if (body.mode !== "json") {
      return;
    }
    try {
      const parsed = JSON.parse(body.raw);
      onChange({ mode: "json", raw: JSON.stringify(parsed, null, 2) });
    } catch {
      // Leave invalid JSON untouched so user can fix syntax
    }
  };

  const minifyJson = () => {
    if (body.mode !== "json") {
      return;
    }
    try {
      const parsed = JSON.parse(body.raw);
      onChange({ mode: "json", raw: JSON.stringify(parsed) });
    } catch {
      // Leave invalid JSON untouched
    }
  };

  return (
    <div className="panel-section">
      <div className="body-toolbar">
        <div className="segmented-pills">
          {(["none", "json", "text", "urlencoded"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              className={`seg-pill ${body.mode === mode ? "active" : ""}`}
              onClick={() => handleModeChange(mode)}
            >
              {mode === "urlencoded" ? "Form URL" : mode.toUpperCase()}
            </button>
          ))}
        </div>

        {body.mode === "json" && (
          <div className="body-actions">
            {jsonValidation && (
              <span
                className={`json-status ${jsonValidation.valid ? "ok" : "err"}`}
                title={jsonValidation.message}
              >
                {jsonValidation.valid ? "✓ Valid JSON" : "✕ Invalid JSON"}
              </span>
            )}
            <button type="button" className="secondary-btn small-btn" onClick={formatJson}>
              Beautify
            </button>
            <button type="button" className="secondary-btn small-btn" onClick={minifyJson}>
              Minify
            </button>
          </div>
        )}
      </div>

      {body.mode === "none" && (
        <div className="empty-state-box">
          No body payload configured. Switch to <strong>JSON</strong> or <strong>Form URL</strong> to send data.
        </div>
      )}

      {(body.mode === "json" || body.mode === "text") && (
        <textarea
          className="code-textarea"
          spellCheck={false}
          value={body.raw}
          placeholder={
            body.mode === "json" ? '{\n  "name": "Ada Lovelace",\n  "role": "admin"\n}' : "Raw text payload..."
          }
          onChange={(e) =>
            onChange(
              body.mode === "json"
                ? { mode: "json", raw: e.target.value }
                : { mode: "text", raw: e.target.value }
            )
          }
        />
      )}

      {body.mode === "urlencoded" && (
        <KeyValueTable
          items={body.entries}
          onChange={(entries) => onChange({ mode: "urlencoded", entries })}
          keyPlaceholder="Field"
          valuePlaceholder="Value"
        />
      )}
    </div>
  );
};
