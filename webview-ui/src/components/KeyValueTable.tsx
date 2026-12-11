import React from "react";
import { KeyValuePair } from "../types";

interface KeyValueTableProps {
  items: KeyValuePair[];
  onChange: (next: KeyValuePair[]) => void;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
}

export const KeyValueTable: React.FC<KeyValueTableProps> = ({
  items,
  onChange,
  keyPlaceholder = "Key",
  valuePlaceholder = "Value",
}) => {
  const addRow = () => {
    onChange([
      ...items,
      {
        id: `kv_${crypto.randomUUID().slice(0, 8)}`,
        key: "",
        value: "",
        enabled: true,
      },
    ]);
  };

  const updateRow = (id: string, patch: Partial<KeyValuePair>) => {
    onChange(items.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const removeRow = (id: string) => {
    onChange(items.filter((row) => row.id !== id));
  };

  return (
    <div className="kv-table-wrap">
      <table className="kv-table">
        <thead>
          <tr>
            <th className="col-check">On</th>
            <th>{keyPlaceholder}</th>
            <th>{valuePlaceholder}</th>
            <th className="col-action" />
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td colSpan={4} className="empty-cell">
                No entries yet. Click &ldquo;+ Add Row&rdquo; below.
              </td>
            </tr>
          ) : (
            items.map((row) => (
              <tr key={row.id}>
                <td className="center-cell">
                  <input
                    type="checkbox"
                    checked={row.enabled}
                    onChange={(e) => updateRow(row.id, { enabled: e.target.checked })}
                  />
                </td>
                <td>
                  <input
                    className="cell-input"
                    type="text"
                    value={row.key}
                    placeholder={keyPlaceholder}
                    onChange={(e) => updateRow(row.id, { key: e.target.value })}
                  />
                </td>
                <td>
                  <input
                    className="cell-input"
                    type="text"
                    value={row.value}
                    placeholder={valuePlaceholder}
                    onChange={(e) => updateRow(row.id, { value: e.target.value })}
                  />
                </td>
                <td className="center-cell">
                  <button
                    type="button"
                    className="icon-btn"
                    title="Remove row"
                    onClick={() => removeRow(row.id)}
                  >
                    ×
                  </button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <button type="button" className="secondary-btn small-btn" onClick={addRow}>
        + Add Row
      </button>
    </div>
  );
};
