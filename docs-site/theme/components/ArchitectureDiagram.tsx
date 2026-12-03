import { Link } from '@rspress/core/theme';
import { ARCH_LAYERS } from '../data/landingData';
import { InlineText } from './InlineText';

export function ArchitectureDiagram() {
  return (
    <section
      className="bq-section bq-section-alt"
      aria-labelledby="bq-arch-heading"
    >
      <div className="bq-container">
        <div className="bq-section-header">
          <span className="bq-eyebrow">Compilation &amp; Runtime Pipeline</span>
          <h2 id="bq-arch-heading" className="bq-section-title">
            One Rust pass from TSX to cloned DOM, atomic CSS, and server stubs.
          </h2>
          <p className="bq-section-desc">
            No runtime CSS engine, no virtual DOM diffing, and no separate Babel
            toolchain. The same Oxc-powered compiler drives Vite, Rsbuild, and{' '}
            <code>barq check</code>.
          </p>
        </div>

        <div className="bq-arch-grid">
          {ARCH_LAYERS.map((layer, index) => (
            <div
              key={layer.step}
              className={`bq-arch-layer bq-arch-layer-${layer.accent}`}
            >
              <div className="bq-arch-layer-head">
                <span className="bq-arch-step">{layer.step}</span>
                <div>
                  <h3 className="bq-arch-title">{layer.title}</h3>
                  <p className="bq-arch-subtitle">{layer.subtitle}</p>
                </div>
              </div>

              <div className="bq-arch-items">
                {layer.items.map((item) => (
                  <div key={item.name} className="bq-arch-item">
                    <div className="bq-arch-item-name">{item.name}</div>
                    <div className="bq-arch-item-detail">
                      <InlineText text={item.detail} />
                    </div>
                  </div>
                ))}
              </div>

              {index < ARCH_LAYERS.length - 1 && (
                <div className="bq-arch-connector" aria-hidden="true">
                  ↓
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="bq-arch-footer">
          <Link href="/compiler/how-it-works" className="bq-inline-link">
            Deep dive into the compiler architecture
            <span aria-hidden="true">→</span>
          </Link>
          <Link href="/compiler/build-plugins" className="bq-inline-link">
            Compare Vite &amp; Rsbuild plugins
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
