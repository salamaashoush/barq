import { PROOF_STATS } from '../data/landingData';

export function ProofStrip() {
  return (
    <section className="bq-proof" aria-label="Key metrics">
      <div className="bq-container">
        <div className="bq-proof-grid">
          {PROOF_STATS.map((stat) => (
            <div key={stat.label} className="bq-proof-card">
              <div className="bq-proof-metric">
                <span className="bq-proof-value">{stat.value}</span>
                <span className="bq-proof-unit">{stat.unit}</span>
              </div>
              <div className="bq-proof-label">{stat.label}</div>
              <div className="bq-proof-detail">{stat.detail}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
