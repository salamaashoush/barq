import { Link } from '@rspress/core/theme';
import { BENCHMARK_ROWS } from '../data/landingData';

function formatNumber(value: number, unit: string): string {
  if (unit === 'renders/s') {
    return `${value.toLocaleString('en-US')} ${unit}`;
  }
  return `${value} ${unit}`;
}

export function BenchmarksSection() {
  return (
    <section className="bq-section" aria-labelledby="bq-bench-heading">
      <div className="bq-container">
        <div className="bq-section-header">
          <span className="bq-eyebrow">Verified Measurements · No Cherry-Picking</span>
          <h2 id="bq-bench-heading" className="bq-section-title">
            Transparent numbers against Solid 2.0 and Solid 1.9.
          </h2>
          <p className="bq-section-desc">
            Measured on an Apple M5 Max (Bun 1.4.2, headless Chrome 155) using
            shared source files and interleaved rounds. We publish both our wins
            and open work — including where our DOM runtime bundle is still
            larger than Solid 1.9.
          </p>
        </div>

        <div className="bq-bench-grid">
          {BENCHMARK_ROWS.map((row) => {
            const values = [
              row.barq,
              row.solid2,
              ...(row.solid19 !== undefined ? [row.solid19] : []),
            ];
            const maxVal = Math.max(...values);

            const widthPct = (val: number) =>
              `${Math.max(8, Math.round((val / maxVal) * 100))}%`;

            return (
              <article key={row.label} className="bq-bench-card">
                <div className="bq-bench-card-head">
                  <h3 className="bq-bench-title">{row.label}</h3>
                  <span className="bq-bench-meta">{row.metric}</span>
                </div>

                <div className="bq-bench-bars">
                  <div className="bq-bench-row">
                    <div className="bq-bench-row-label">
                      <span className="bq-bench-name bq-bench-name-barq">
                        barq
                      </span>
                      <span className="bq-bench-val bq-bench-val-barq">
                        {formatNumber(row.barq, row.unit)}
                      </span>
                    </div>
                    <div className="bq-bench-track">
                      <div
                        className="bq-bench-fill bq-bench-fill-barq"
                        style={{ width: widthPct(row.barq) }}
                      />
                    </div>
                  </div>

                  <div className="bq-bench-row">
                    <div className="bq-bench-row-label">
                      <span className="bq-bench-name">Solid 2.0</span>
                      <span className="bq-bench-val">
                        {formatNumber(row.solid2, row.unit)}
                      </span>
                    </div>
                    <div className="bq-bench-track">
                      <div
                        className="bq-bench-fill bq-bench-fill-ref"
                        style={{ width: widthPct(row.solid2) }}
                      />
                    </div>
                  </div>

                  {row.solid19 !== undefined && (
                    <div className="bq-bench-row">
                      <div className="bq-bench-row-label">
                        <span className="bq-bench-name">Solid 1.9</span>
                        <span className="bq-bench-val">
                          {formatNumber(row.solid19, row.unit)}
                        </span>
                      </div>
                      <div className="bq-bench-track">
                        <div
                          className="bq-bench-fill bq-bench-fill-muted"
                          style={{ width: widthPct(row.solid19) }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <p className="bq-bench-note">{row.note}</p>
              </article>
            );
          })}
        </div>

        <div className="bq-bench-callout">
          <p>
            <strong>Full transparency:</strong> On initial JFB row creation
            (1,000 rows: 1.645 ms vs Solid 2.0&apos;s 1.487 ms) and hello-world
            gzip size (15.4 KB vs Solid 2.0&apos;s 12.5 KB), Barq still has
            known headroom documented in our open benchmark report.
          </p>
          <div className="bq-bench-callout-links">
            <Link href="/reference/benchmarks" className="bq-inline-link">
              Full methodology &amp; tables
              <span aria-hidden="true">→</span>
            </Link>
            <Link href="/reference/comparison" className="bq-inline-link">
              Compare with React, Solid &amp; Next.js
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
