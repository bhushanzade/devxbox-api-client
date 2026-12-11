import React, { useMemo } from "react";

interface JsonViewerProps {
  jsonText: string;
}

type TokenKind = "key" | "string" | "number" | "boolean" | "null" | "punct" | "plain";

interface Token {
  kind: TokenKind;
  text: string;
}

const JSON_TOKEN_REGEX =
  /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(?:\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}\[\],:])/g;

function tokenizeJsonLine(line: string): Token[] {
  const tokens: Token[] = [];
  let lastIndex = 0;

  for (const match of line.matchAll(JSON_TOKEN_REGEX)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      tokens.push({ kind: "plain", text: line.slice(lastIndex, idx) });
    }
    const raw = match[0];
    let kind: TokenKind = "punct";
    if (raw.startsWith('"')) {
      kind = raw.endsWith(":") ? "key" : "string";
    } else if (raw === "true" || raw === "false") {
      kind = "boolean";
    } else if (raw === "null") {
      kind = "null";
    } else if (/^-?\d/.test(raw)) {
      kind = "number";
    }
    tokens.push({ kind, text: raw });
    lastIndex = idx + raw.length;
  }

  if (lastIndex < line.length) {
    tokens.push({ kind: "plain", text: line.slice(lastIndex) });
  }

  return tokens;
}

export const JsonViewer: React.FC<JsonViewerProps> = ({ jsonText }) => {
  const lines = useMemo(() => {
    const rawLines = jsonText.split("\n");
    return rawLines.map((line) => tokenizeJsonLine(line));
  }, [jsonText]);

  return (
    <div className="json-viewer" role="region" aria-label="JSON Response">
      {lines.map((tokens, lineIdx) => (
        <div key={lineIdx} className="json-line">
          <span className="line-num">{lineIdx + 1}</span>
          <span className="line-code">
            {tokens.map((tok, tokIdx) => (
              <span key={tokIdx} className={`tok-${tok.kind}`}>
                {tok.text}
              </span>
            ))}
          </span>
        </div>
      ))}
    </div>
  );
};
