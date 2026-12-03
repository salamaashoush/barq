import { withBase } from '@rspress/core/runtime';
import { Link } from '@rspress/core/theme';
import { ARC_SUBPACKAGES, DESIGN_TIERS } from '../data/landingData';
import { InlineText } from './InlineText';

export function DesignSystemShowcaseSection() {
  return (
    <section className="bq-section" aria-labelledby="bq-ds-heading">
      <div className="bq-container">
        <div className="bq-section-header">
          <span className="bq-eyebrow">
            3-Tier Accessible Design Stack · Aria → UI → Arc
          </span>
          <h2 id="bq-ds-heading" className="bq-section-title">
            Start headless, copy base primitives, or ship complete product UI.
          </h2>
          <p className="bq-section-desc">
            Every tier builds directly on the layer beneath it — sharing
            fine-grained signals, zero-runtime compiled stylesheets, 24 colour
            themes, keyboard &amp; RTL accessibility, and SSR hydration.
          </p>
        </div>

        <div className="bq-ds-grid">
          {DESIGN_TIERS.map((tier) => (
            <article
              key={tier.id}
              className={`bq-ds-card bq-ds-card-${tier.id}`}
            >
              <div className="bq-ds-card-top">
                <span className="bq-ds-tier">{tier.tier}</span>
                <span className="bq-ds-metric">{tier.metric}</span>
              </div>

              <code className="bq-ds-pkg">{tier.pkg}</code>
              <h3 className="bq-ds-title">{tier.title}</h3>
              <p className="bq-ds-desc">
                <InlineText text={tier.description} />
              </p>

              <ul className="bq-ds-list">
                {tier.highlights.map((item) => (
                  <li key={item}>
                    <InlineText text={item} />
                  </li>
                ))}
              </ul>

              <div className="bq-ds-card-footer">
                {tier.actionKind === 'static' ? (
                  <a
                    href={withBase(tier.actionHref)}
                    className="bq-btn bq-btn-secondary bq-btn-sm"
                  >
                    {tier.actionLabel}
                    <span aria-hidden="true">↗</span>
                  </a>
                ) : (
                  <Link href={tier.actionHref} className="bq-inline-link">
                    {tier.actionLabel}
                    <span aria-hidden="true">→</span>
                  </Link>
                )}
              </div>
            </article>
          ))}
        </div>

        <div className="bq-subpkg-panel">
          <div className="bq-subpkg-head">
            <div>
              <span className="bq-eyebrow">
                Split Domain Packages + Diagram
              </span>
              <h3 className="bq-subpkg-title">
                Heavy surfaces stay opt-in, never bloating your core app bundle.
              </h3>
            </div>
            <div className="bq-subpkg-actions">
              <a
                href={withBase('/ui/')}
                className="bq-btn bq-btn-secondary bq-btn-sm"
              >
                UI Gallery ↗
              </a>
              <a
                href={withBase('/arc/')}
                className="bq-btn bq-btn-primary bq-btn-sm"
              >
                Arc Gallery ↗
              </a>
            </div>
          </div>

          <div className="bq-subpkg-grid">
            {ARC_SUBPACKAGES.map((pkg) => (
              <div key={pkg.name} className="bq-subpkg-card">
                <code className="bq-subpkg-name">{pkg.name}</code>
                <p className="bq-subpkg-summary">{pkg.summary}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
