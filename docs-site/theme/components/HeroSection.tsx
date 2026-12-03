import { withBase } from '@rspress/core/runtime';
import { Link } from '@rspress/core/theme';
import { useState } from 'react';
import { HERO_CODE_TABS, INSTALL_METHODS } from '../data/landingData';
import { CodeView } from './CodeView';
import { InlineText } from './InlineText';

export function HeroSection() {
  const [installId, setInstallId] = useState(INSTALL_METHODS[0]!.id);
  const [installCopied, setInstallCopied] = useState(false);

  const [codeTabId, setCodeTabId] = useState(HERO_CODE_TABS[0]!.id);
  const [codeCopied, setCodeCopied] = useState(false);

  const activeInstall =
    INSTALL_METHODS.find((m) => m.id === installId) ?? INSTALL_METHODS[0]!;
  const activeTab =
    HERO_CODE_TABS.find((t) => t.id === codeTabId) ?? HERO_CODE_TABS[0]!;

  const handleCopyInstall = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(activeInstall.command);
      setInstallCopied(true);
      window.setTimeout(() => setInstallCopied(false), 1800);
    }
  };

  const handleCopyCode = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(activeTab.code);
      setCodeCopied(true);
      window.setTimeout(() => setCodeCopied(false), 1800);
    }
  };

  return (
    <section className="bq-hero" aria-label="Introduction">
      <div className="bq-hero-backdrop" aria-hidden="true">
        <div className="bq-hero-glow" />
        <div className="bq-hero-grid" />
        <div className="bq-hero-bolt-beam" />
      </div>

      <div className="bq-container bq-hero-inner">
        <div className="bq-hero-copy">
          <Link href="/compiler/diagnostics" className="bq-status-pill">
            <span className="bq-status-dot" aria-hidden="true" />
            <span>
              42 npm packages · Rust Oxc Compiler · 32 Diagnostics · Vite &amp;
              Rsbuild
            </span>
            <span className="bq-status-arrow" aria-hidden="true">
              →
            </span>
          </Link>

          <h1 className="bq-hero-title">
            Full-stack web apps,
            <br />
            <span className="bq-hero-title-accent">
              compiled at lightning speed.
            </span>
          </h1>

          <p className="bq-hero-lead">
            Barq pairs fine-grained signals with a native Rust JSX and atomic
            CSS compiler, typed file routing, streaming SSR, server functions,
            and a 3-tier accessible design system (<code>aria</code> →{' '}
            <code>ui</code> → <code>arc</code>) — all in one cohesive toolchain.
          </p>

          <div className="bq-hero-actions">
            <Link href="/guide/getting-started" className="bq-btn bq-btn-primary">
              Get Started
              <span aria-hidden="true">→</span>
            </Link>
            <a href={withBase('/ui/')} className="bq-btn bq-btn-secondary">
              UI Gallery
              <span aria-hidden="true">↗</span>
            </a>
            <a href={withBase('/arc/')} className="bq-btn bq-btn-secondary">
              Arc Gallery
              <span aria-hidden="true">↗</span>
            </a>
          </div>

          <div className="bq-install-box">
            <div className="bq-install-header">
              <div
                className="bq-install-tabs"
                role="tablist"
                aria-label="Package manager"
              >
                {INSTALL_METHODS.map((method) => {
                  const isActive = method.id === activeInstall.id;
                  return (
                    <button
                      key={method.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={`bq-install-tab${isActive ? ' is-active' : ''}`}
                      onClick={() => {
                        setInstallId(method.id);
                        setInstallCopied(false);
                      }}
                    >
                      {method.label}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                className={`bq-copy-btn${installCopied ? ' is-copied' : ''}`}
                onClick={handleCopyInstall}
                aria-label="Copy scaffold command"
              >
                {installCopied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="bq-install-cmd-row">
              <span className="bq-install-prompt" aria-hidden="true">
                $
              </span>
              <code className="bq-install-cmd">{activeInstall.command}</code>
            </div>
            <div className="bq-install-note">
              <InlineText text={activeInstall.note} />
            </div>
          </div>
        </div>

        <div className="bq-hero-terminal-wrap">
          <div className="bq-terminal">
            <div className="bq-terminal-bar">
              <div className="bq-terminal-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>

              <div
                className="bq-terminal-tabs"
                role="tablist"
                aria-label="Code examples"
              >
                {HERO_CODE_TABS.map((tab) => {
                  const isActive = tab.id === activeTab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={`bq-terminal-tab${isActive ? ' is-active' : ''}`}
                      onClick={() => {
                        setCodeTabId(tab.id);
                        setCodeCopied(false);
                      }}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                className={`bq-copy-btn bq-copy-btn-dark${codeCopied ? ' is-copied' : ''}`}
                onClick={handleCopyCode}
                aria-label="Copy code snippet"
              >
                {codeCopied ? 'Copied' : 'Copy'}
              </button>
            </div>

            <div className="bq-terminal-subbar">
              <span className="bq-terminal-file">{activeTab.filename}</span>
              <span className="bq-terminal-lang">{activeTab.language}</span>
            </div>

            <div className="bq-terminal-body">
              <CodeView code={activeTab.code} language={activeTab.language} />
            </div>

            <div className="bq-terminal-footer">
              <div className="bq-terminal-runline">
                <span className="bq-terminal-prompt" aria-hidden="true">
                  $
                </span>
                <span>{activeTab.terminalCmd}</span>
              </div>
              {activeTab.terminalLines.map((line) => (
                <div
                  key={line.text}
                  className={`bq-terminal-out bq-terminal-out-${line.tone ?? 'muted'}`}
                >
                  {line.text}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
