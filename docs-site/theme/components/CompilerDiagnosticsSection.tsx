import { Link } from '@rspress/core/theme';
import { useState } from 'react';
import { DIAGNOSTIC_CASES } from '../data/landingData';
import { CodeView } from './CodeView';
import { InlineText } from './InlineText';

export function CompilerDiagnosticsSection() {
  const [selectedCode, setSelectedCode] = useState(DIAGNOSTIC_CASES[0]!.code);
  const [showFix, setShowFix] = useState(false);

  const active =
    DIAGNOSTIC_CASES.find((d) => d.code === selectedCode) ??
    DIAGNOSTIC_CASES[0]!;

  return (
    <section
      className="bq-section bq-section-alt"
      aria-labelledby="bq-diag-heading"
    >
      <div className="bq-container">
        <div className="bq-section-header">
          <span className="bq-eyebrow">
            Compiler Diagnostics · BARQ001–BARQ035
          </span>
          <h2 id="bq-diag-heading" className="bq-section-title">
            Catch fine-grained bugs before the browser ever loads.
          </h2>
          <p className="bq-section-desc">
            The Rust compiler enforces 32 active rules across reactivity, server
            boundaries, typed routes, atomic CSS, and HTML hydration safety. Run{' '}
            <code>barq check --json --fix</code> in CI or feed structured
            findings straight to coding agents via{' '}
            <code>@barqjs/diagnostics</code>.
          </p>
        </div>

        <div className="bq-diag-layout">
          <div
            className="bq-diag-list"
            role="tablist"
            aria-label="Compiler diagnostic examples"
          >
            {DIAGNOSTIC_CASES.map((item) => {
              const isActive = item.code === active.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`bq-diag-item${isActive ? ' is-active' : ''}`}
                  onClick={() => {
                    setSelectedCode(item.code);
                    setShowFix(false);
                  }}
                >
                  <div className="bq-diag-item-top">
                    <span className="bq-diag-code">{item.code}</span>
                    <span className={`bq-diag-badge bq-diag-badge-${item.level}`}>
                      {item.level}
                    </span>
                    <span className="bq-diag-cat">{item.category}</span>
                  </div>
                  <div className="bq-diag-item-title">{item.title}</div>
                </button>
              );
            })}
          </div>

          <div className="bq-diag-stage" role="tabpanel">
            <div className="bq-terminal">
              <div className="bq-terminal-bar bq-diag-bar">
                <div className="bq-diag-loc">
                  <span className={`bq-diag-badge bq-diag-badge-${active.level}`}>
                    {active.code}
                  </span>
                  <span className="bq-terminal-file">
                    {active.filename}:{active.line}:{active.column}
                  </span>
                </div>

                <div className="bq-diag-toggle" role="group" aria-label="View mode">
                  <button
                    type="button"
                    className={`bq-diag-toggle-btn${!showFix ? ' is-active' : ''}`}
                    onClick={() => setShowFix(false)}
                  >
                    Failing code
                  </button>
                  <button
                    type="button"
                    className={`bq-diag-toggle-btn${showFix ? ' is-active' : ''}`}
                    onClick={() => setShowFix(true)}
                  >
                    Fixed code
                  </button>
                </div>
              </div>

              <div className="bq-terminal-body">
                <CodeView
                  code={showFix ? active.fixedCode : active.badCode}
                  language="tsx"
                  highlightLine={showFix ? undefined : active.line}
                />
              </div>

              <div className="bq-diag-output">
                {!showFix ? (
                  <>
                    <div
                      className={`bq-diag-output-head bq-diag-output-${active.level}`}
                    >
                      <span>
                        {active.level}[{active.code}]: {active.title}
                      </span>
                    </div>
                    <p className="bq-diag-output-msg">
                      <InlineText text={active.message} />
                    </p>
                    <div className="bq-diag-output-fix">
                      <span className="bq-diag-fix-label">help:</span>{' '}
                      <span>
                        <InlineText text={active.fixSummary} />
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="bq-diag-output-pass">
                    <span className="bq-diag-pass-mark">✓</span>
                    <span>
                      <strong>0 diagnostics</strong> — {active.filename} passes{' '}
                      <code>barq check</code>
                      {active.autoFixable ? ' (applied automatically by --fix)' : ''}.
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="bq-diag-links">
              <Link href="/compiler/diagnostics" className="bq-inline-link">
                Browse all 32 diagnostic codes
                <span aria-hidden="true">→</span>
              </Link>
              <Link href="/compiler/ai-and-agents" className="bq-inline-link">
                AI &amp; agent diagnostics artifact
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
