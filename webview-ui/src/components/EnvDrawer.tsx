import React, { useState } from "react";

interface EnvDrawerProps {
  envName: string;
  variables: Record<string, string>;
  onSaveVar: (key: string, value: string) => void;
  onDeleteVar: (key: string) => void;
  onClose: () => void;
}

export const EnvDrawer: React.FC<EnvDrawerProps> = ({
  envName,
  variables,
  onSaveVar,
  onDeleteVar,
  onClose,
}) => {
  const [newKey, setNewKey] = useState("");
  const [newVal, setNewVal] = useState("");

  const entries = Object.entries(variables);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const k = newKey.trim();
    if (!k) {
      return;
    }
    onSaveVar(k, newVal);
    setNewKey("");
    setNewVal("");
  };

  return (
    <div className="env-drawer" role="region" aria-label="Environment Variables">
      <div className="env-drawer-header">
        <div className="env-drawer-title">
          <span className="accent-dot" />
          <strong>Environment Variables</strong>
          <span className="badge-soft">{envName}</span>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} title="Close">
          ×
        </button>
      </div>

      <div className="env-drawer-body">
        {entries.length === 0 ? (
          <div className="muted-hint">No variables in {envName} yet. Add one below!</div>
        ) : (
          <table className="kv-table">
            <thead>
              <tr>
                <th>Variable</th>
                <th>Value</th>
                <th className="col-action" />
              </tr>
            </thead>
            <tbody>
              {entries.map(([k, v]) => (
                <tr key={k}>
                  <td className="mono-cell">{`{{${k}}}`}</td>
                  <td>
                    <input
                      className="cell-input mono-cell"
                      type="text"
                      defaultValue={v}
                      onBlur={(e) => {
                        if (e.target.value !== v) {
                          onSaveVar(k, e.target.value);
                        }
                      }}
                    />
                  </td>
                  <td className="center-cell">
                    <button
                      type="button"
                      className="icon-btn"
                      title={`Delete {{${k}}}`}
                      onClick={() => onDeleteVar(k)}
                    >
                      ×
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <form className="env-add-form" onSubmit={handleAdd}>
          <input
            type="text"
            placeholder="Variable name (e.g., baseUrl)"
            value={newKey}
            onChange={(e) => setNewKey(e.target.value)}
          />
          <input
            type="text"
            placeholder="Value (e.g., http://localhost:3000/api)"
            value={newVal}
            onChange={(e) => setNewVal(e.target.value)}
          />
          <button type="submit" className="secondary-btn small-btn">
            + Set Variable
          </button>
        </form>
      </div>
    </div>
  );
};
