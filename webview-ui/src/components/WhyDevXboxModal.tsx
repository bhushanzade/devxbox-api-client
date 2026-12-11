import React from "react";

interface WhyDevXboxModalProps {
  onClose: () => void;
}

export const WhyDevXboxModal: React.FC<WhyDevXboxModalProps> = ({ onClose }) => {
  return (
    <div className="why-modal" role="dialog" aria-label="Why DevXbox API Client">
      <div className="why-modal-header">
        <div className="why-modal-title">
          <span className="brand-badge">DX</span>
          <div>
            <strong>Why DevXbox API Client?</strong>
            <div className="why-subtitle">
              ~86 KB, zero-telemetry, git-friendly CRUD API client — no login, no cloud lock-in.
            </div>
          </div>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} title="Close">
          ×
        </button>
      </div>

      <div className="why-grid">
        <div className="why-card">
          <div className="why-card-title">⚡ Zero-Bloat &amp; Instant</div>
          <p>
            No heavy Electron desktop app, no forced account sign-in, and no cloud sync lock-in.
            Runs natively inside VS Code, Antigravity IDE, Cursor, Windsurf, and VSCodium.
          </p>
        </div>

        <div className="why-card">
          <div className="why-card-title">🔒 Security-First by Design</div>
          <p>
            Zero telemetry, zero <code>&apos;unsafe-inline&apos;</code> CSP, encrypted OS keychain{" "}
            <code>SecretStorage</code>, cross-origin redirect credential stripping, and{" "}
            <code>5 MB</code> streaming caps.
          </p>
        </div>

        <div className="why-card">
          <div className="why-card-title">📁 Git-Native CRUD</div>
          <p>
            Collections live in <code>.api-client/*.json</code> right inside your repo. Scaffold
            full <code>List / Get / Create / Update / Delete</code> endpoints in one click and
            capture <code>{"{{userId}}"}</code> straight from responses.
          </p>
        </div>

        <div className="why-card why-card-roadmap">
          <div className="why-card-title">
            🚀 Coming Next: Code-to-Request Magic <span className="badge-soft">Roadmap</span>
          </div>
          <p>
            Inline CodeLens <strong>▶ Send Request</strong> right above{" "}
            <strong>Express, NestJS, FastAPI, and Spring Boot</strong> routes — plus 1-click{" "}
            <code>.api-client/</code> CRUD generation from route files &amp; OpenAPI specs.
          </p>
          <pre className="codelens-preview">
            <span className="codelens-hint">▶ Send Request (DevXbox) | Generate CRUD</span>
            {"\n"}
            <span className="tok-boolean">@Get</span>(<span className="tok-string">&apos;/users/:id&apos;</span>)
            {"\n"}
            <span className="tok-key">async</span> getUser(id: string) {"{ ... }"}
          </pre>
        </div>
      </div>

      <div className="why-footer">
        <span>
          Built by <strong>Bhushan Zade</strong>
        </span>
        <div className="why-links">
          <a
            className="author-link"
            href="https://bhushanz.netlify.app/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Portfolio
          </a>
          <a
            className="author-link"
            href="https://github.com/bhushanzade"
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub
          </a>
          <a
            className="author-link"
            href="https://www.linkedin.com/in/bhushanzade"
            target="_blank"
            rel="noopener noreferrer"
          >
            LinkedIn
          </a>
        </div>
      </div>
    </div>
  );
};
