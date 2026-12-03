import { Link } from '@rspress/core/theme';
import { ECOSYSTEM_FAMILIES } from '../data/landingData';
import { InlineText } from './InlineText';

export function EcosystemMatrixSection() {
  return (
    <section
      className="bq-section bq-section-alt"
      aria-labelledby="bq-eco-heading"
    >
      <div className="bq-container">
        <div className="bq-section-header">
          <span className="bq-eyebrow">42 Publishable Packages · One Monorepo</span>
          <h2 id="bq-eco-heading" className="bq-section-title">
            Adopt one layer or the entire stack — everything versioned together.
          </h2>
          <p className="bq-section-desc">
            Every Barq package shares the same signal semantics, TypeScript
            conventions, SSR guarantees, and strict compiler checks.
          </p>
        </div>

        <div className="bq-eco-grid">
          {ECOSYSTEM_FAMILIES.map((family) => (
            <article key={family.id} className="bq-eco-card">
              <div className="bq-eco-card-head">
                <span className="bq-eco-eyebrow">{family.eyebrow}</span>
                <h3 className="bq-eco-title">{family.title}</h3>
                <p className="bq-eco-desc">{family.description}</p>
              </div>

              <ul className="bq-eco-list">
                {family.packages.map((pkg) => (
                  <li key={pkg.name} className="bq-eco-row">
                    <code className="bq-eco-pkg">{pkg.name}</code>
                    <span className="bq-eco-role">
                      <InlineText text={pkg.role} />
                    </span>
                  </li>
                ))}
              </ul>

              <div className="bq-eco-footer">
                <Link href={family.docHref} className="bq-inline-link">
                  Explore {family.eyebrow}
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
