import { Link } from '@rspress/core/theme';
import { useState } from 'react';
import { PILLAR_TABS } from '../data/landingData';
import { CodeView } from './CodeView';
import { InlineText } from './InlineText';

export function FourPillarsSection() {
  const [activeId, setActiveId] = useState(PILLAR_TABS[0]!.id);
  const active = PILLAR_TABS.find((t) => t.id === activeId) ?? PILLAR_TABS[0]!;

  return (
    <section className="bq-section" aria-labelledby="bq-pillars-heading">
      <div className="bq-container">
        <div className="bq-section-header">
          <span className="bq-eyebrow">Four Pillars · One Toolchain</span>
          <h2 id="bq-pillars-heading" className="bq-section-title">
            Every layer engineered together, not bolted on after the fact.
          </h2>
          <p className="bq-section-desc">
            Signals, Rust compilation, zero-runtime atomic styles, typed routing
            with streaming SSR, and accessible UI components share one AST pass
            and one set of conventions.
          </p>
        </div>

        <div
          className="bq-pillar-tabs"
          role="tablist"
          aria-label="Barq architecture pillars"
        >
          {PILLAR_TABS.map((pillar, idx) => {
            const isActive = pillar.id === active.id;
            return (
              <button
                key={pillar.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`bq-pillar-tab${isActive ? ' is-active' : ''}`}
                onClick={() => setActiveId(pillar.id)}
              >
                <span className="bq-pillar-num">0{idx + 1}</span>
                <span>{pillar.label}</span>
              </button>
            );
          })}
        </div>

        <div className="bq-pillar-panel" role="tabpanel">
          <div className="bq-pillar-copy">
            <span className="bq-pillar-eyebrow">{active.eyebrow}</span>
            <h3 className="bq-pillar-title">{active.title}</h3>
            <p className="bq-pillar-desc">
              <InlineText text={active.description} />
            </p>
            <ul className="bq-pillar-list">
              {active.bullets.map((bullet) => (
                <li key={bullet}>
                  <InlineText text={bullet} />
                </li>
              ))}
            </ul>
            <Link href={active.docHref} className="bq-inline-link">
              {active.docLabel}
              <span aria-hidden="true">→</span>
            </Link>
          </div>

          <div className="bq-terminal bq-terminal-compact">
            <div className="bq-terminal-subbar bq-terminal-subbar-top">
              <span className="bq-terminal-file">{active.filename}</span>
              <span className="bq-terminal-lang">{active.language}</span>
            </div>
            <div className="bq-terminal-body">
              <CodeView code={active.code} language={active.language} />
            </div>
            <div className="bq-terminal-footer">
              <div className="bq-terminal-output-label">
                {active.outputLabel}
              </div>
              {active.outputLines.map((line) => (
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
