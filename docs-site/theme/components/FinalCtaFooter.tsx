import { withBase } from '@rspress/core/runtime';
import { Link } from '@rspress/core/theme';

export function FinalCtaFooter() {
  return (
    <section className="bq-cta-section" aria-labelledby="bq-cta-heading">
      <div className="bq-container">
        <div className="bq-cta-card">
          <div className="bq-cta-glow" aria-hidden="true" />
          <div className="bq-cta-content">
            <span className="bq-eyebrow">Start Building</span>
            <h2 id="bq-cta-heading" className="bq-cta-title">
              One Rust compiler, one signal model, zero glue code.
            </h2>
            <p className="bq-cta-desc">
              Scaffold a full-stack Barq app with{' '}
              <code>bun create barq my-app</code>, run <code>barq check</code>{' '}
              to verify zero diagnostics, or browse every accessible component
              live in the UI and Arc galleries.
            </p>
            <div className="bq-cta-actions">
              <Link
                href="/guide/getting-started"
                className="bq-btn bq-btn-primary"
              >
                Read the Docs
                <span aria-hidden="true">→</span>
              </Link>
              <a href={withBase('/ui/')} className="bq-btn bq-btn-secondary">
                Explore UI Gallery
                <span aria-hidden="true">↗</span>
              </a>
              <a href={withBase('/arc/')} className="bq-btn bq-btn-secondary">
                Explore Arc Gallery
                <span aria-hidden="true">↗</span>
              </a>
              <a
                href="https://github.com/salamaashoush/barq"
                target="_blank"
                rel="noreferrer"
                className="bq-btn bq-btn-ghost"
              >
                GitHub
                <span aria-hidden="true">↗</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
