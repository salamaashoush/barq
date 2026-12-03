import '../styles/landing.css';
import { ArchitectureDiagram } from './ArchitectureDiagram';
import { BenchmarksSection } from './BenchmarksSection';
import { CompilerDiagnosticsSection } from './CompilerDiagnosticsSection';
import { DesignSystemShowcaseSection } from './DesignSystemShowcaseSection';
import { EcosystemMatrixSection } from './EcosystemMatrixSection';
import { FinalCtaFooter } from './FinalCtaFooter';
import { FourPillarsSection } from './FourPillarsSection';
import { HeroSection } from './HeroSection';
import { ProofStrip } from './ProofStrip';

export function LandingPage() {
  return (
    <div className="bq-landing">
      <HeroSection />
      <ProofStrip />
      <FourPillarsSection />
      <CompilerDiagnosticsSection />
      <DesignSystemShowcaseSection />
      <ArchitectureDiagram />
      <BenchmarksSection />
      <EcosystemMatrixSection />
      <FinalCtaFooter />
    </div>
  );
}
