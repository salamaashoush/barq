import mermaid, { type MermaidConfig } from 'mermaid';
import { useEffect, useId, useRef, useState } from 'react';

interface BarqMermaidProps {
  code: string;
}

function getThemeCss(isDark: boolean): string {
  const base = `
    .node rect, .node polygon, .node path, .node .label-container { rx: 10px; ry: 10px; stroke-width: 1.5px; filter: none; }
    .cluster rect { rx: 12px; ry: 12px; stroke-dasharray: 5 4; stroke-width: 1.25px; filter: none; }
    .cluster-label span, .cluster-label p {
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .nodeLabel, .cluster-label { line-height: 1.38; font-size: 13px; font-weight: 500; }
    .nodeLabel p, .edgeLabel p, .cluster-label p { margin: 0; padding: 0; line-height: 1.38; }
    .edgeLabel {
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace;
      font-size: 11px;
      padding: 2px 6px;
      border-radius: 5px;
    }
    rect.actor { rx: 8px; ry: 8px; }
    rect.note { rx: 8px; ry: 8px; stroke-width: 1.25px; }
  `;

  if (isDark) {
    return `${base}
      .cluster rect { fill: rgba(251, 191, 36, 0.05); stroke: rgba(251, 191, 36, 0.28); }
      .cluster-label span, .cluster-label p { color: #fbbf24; }
      .node.bqAmber .label-container, .node.bqAmber rect, .node.bqAmber polygon, .node.bqAmber path { fill: #241b0b; stroke: #fbbf24; }
      .node.bqAmber .nodeLabel, .node.bqAmber .nodeLabel p { color: #fef3c7; }
      .node.bqCyan .label-container, .node.bqCyan rect, .node.bqCyan polygon, .node.bqCyan path { fill: #0c2231; stroke: #38bdf8; }
      .node.bqCyan .nodeLabel, .node.bqCyan .nodeLabel p { color: #e0f2fe; }
      .node.bqEmerald .label-container, .node.bqEmerald rect, .node.bqEmerald polygon, .node.bqEmerald path { fill: #0b241c; stroke: #34d399; }
      .node.bqEmerald .nodeLabel, .node.bqEmerald .nodeLabel p { color: #d1fae5; }
      .node.bqSlate .label-container, .node.bqSlate rect, .node.bqSlate polygon, .node.bqSlate path { fill: #121827; stroke: rgba(148, 163, 184, 0.36); }
      .node.bqSlate .nodeLabel, .node.bqSlate .nodeLabel p { color: #f1f5f9; }
      .flowchart-link { stroke: #64748b; }
      .arrowheadPath, marker path { fill: #fbbf24; stroke: #fbbf24; }
      .edgeLabel { color: #cbd5e1; background-color: #0b0f1a; }
      .messageText { fill: #f1f5f9; }
      .loopLine { stroke: rgba(251, 191, 36, 0.35); }
      .labelBox { fill: #241b0b; stroke: rgba(251, 191, 36, 0.4); }
      .labelText, .loopText { fill: #fef3c7; }
      rect.note { fill: rgba(56, 189, 248, 0.12); stroke: rgba(56, 189, 248, 0.45); }
      text.noteText, text.noteText tspan { fill: #e0f2fe; }
    `;
  }

  return `${base}
    .cluster rect { fill: #f4f4f2; stroke: rgba(217, 119, 6, 0.32); }
    .cluster-label span, .cluster-label p { color: #b45309; }
    .node.bqAmber .label-container, .node.bqAmber rect, .node.bqAmber polygon, .node.bqAmber path { fill: #fffbeb; stroke: #d97706; }
    .node.bqAmber .nodeLabel, .node.bqAmber .nodeLabel p { color: #78350f; }
    .node.bqCyan .label-container, .node.bqCyan rect, .node.bqCyan polygon, .node.bqCyan path { fill: #eff6ff; stroke: #2563eb; }
    .node.bqCyan .nodeLabel, .node.bqCyan .nodeLabel p { color: #1e3a8a; }
    .node.bqEmerald .label-container, .node.bqEmerald rect, .node.bqEmerald polygon, .node.bqEmerald path { fill: #ecfdf5; stroke: #059669; }
    .node.bqEmerald .nodeLabel, .node.bqEmerald .nodeLabel p { color: #064e3b; }
    .node.bqSlate .label-container, .node.bqSlate rect, .node.bqSlate polygon, .node.bqSlate path { fill: #ffffff; stroke: rgba(15, 23, 42, 0.24); }
    .node.bqSlate .nodeLabel, .node.bqSlate .nodeLabel p { color: #0f172a; }
    rect.note { fill: #ecfeff; stroke: rgba(8, 145, 178, 0.4); }
    text.noteText, text.noteText tspan { fill: #155e75; }
  `;
}

function getMermaidConfig(isDark: boolean): MermaidConfig {
  const shared = {
    securityLevel: 'loose' as const,
    startOnLoad: false,
    theme: 'base' as const,
    look: 'neo' as const,
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
    themeCSS: getThemeCss(isDark),
    flowchart: {
      curve: 'basis' as const,
      nodeSpacing: 34,
      rankSpacing: 44,
      padding: 20,
      wrappingWidth: 260,
      htmlLabels: true,
    },
    sequence: {
      mirrorActors: false,
      actorMargin: 32,
      width: 150,
      height: 46,
      messageMargin: 34,
      boxMargin: 10,
      noteMargin: 12,
      diagramMarginX: 16,
      diagramMarginY: 16,
      useMaxWidth: true,
    },
  };

  if (isDark) {
    return {
      ...shared,
      themeVariables: {
        darkMode: true,
        background: 'transparent',
        fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
        fontSize: '13px',
        primaryColor: '#1f180b',
        primaryTextColor: '#fef3c7',
        primaryBorderColor: '#fbbf24',
        secondaryColor: '#0c2231',
        secondaryTextColor: '#e0f2fe',
        secondaryBorderColor: '#38bdf8',
        tertiaryColor: '#0b241c',
        tertiaryTextColor: '#d1fae5',
        tertiaryBorderColor: '#34d399',
        lineColor: '#64748b',
        textColor: '#f1f5f9',
        mainBkg: '#121827',
        nodeBorder: '#fbbf24',
        clusterBkg: 'rgba(251, 191, 36, 0.05)',
        clusterBorder: 'rgba(251, 191, 36, 0.3)',
        defaultLinkColor: '#64748b',
        titleColor: '#f8fafc',
        edgeLabelBackground: '#0b0f1a',
        actorBkg: '#121827',
        actorBorder: '#fbbf24',
        actorTextColor: '#f1f5f9',
        actorLineColor: 'rgba(251, 191, 36, 0.32)',
        signalColor: '#94a3b8',
        signalTextColor: '#f1f5f9',
        labelBoxBkgColor: '#1f180b',
        labelBoxBorderColor: 'rgba(251, 191, 36, 0.4)',
        labelTextColor: '#fef3c7',
        loopTextColor: '#fef3c7',
        noteBkgColor: 'rgba(56, 189, 248, 0.12)',
        noteBorderColor: 'rgba(56, 189, 248, 0.45)',
        noteTextColor: '#e0f2fe',
        sequenceNumberColor: '#07090f',
      },
    };
  }

  return {
    ...shared,
    themeVariables: {
      darkMode: false,
      background: 'transparent',
      fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
      fontSize: '13px',
      primaryColor: '#fffbeb',
      primaryTextColor: '#78350f',
      primaryBorderColor: '#d97706',
      secondaryColor: '#eff6ff',
      secondaryTextColor: '#1e3a8a',
      secondaryBorderColor: '#2563eb',
      tertiaryColor: '#ecfdf5',
      tertiaryTextColor: '#064e3b',
      tertiaryBorderColor: '#059669',
      lineColor: '#64748b',
      textColor: '#0f172a',
      mainBkg: '#ffffff',
      nodeBorder: '#d97706',
      clusterBkg: '#f4f4f2',
      clusterBorder: 'rgba(217, 119, 6, 0.3)',
      defaultLinkColor: '#64748b',
      titleColor: '#0f172a',
      edgeLabelBackground: '#fafaf9',
      actorBkg: '#ffffff',
      actorBorder: '#d97706',
      actorTextColor: '#0f172a',
      actorLineColor: 'rgba(15, 23, 42, 0.2)',
      signalColor: '#475569',
      signalTextColor: '#0f172a',
      labelBoxBkgColor: '#fffbeb',
      labelBoxBorderColor: 'rgba(217, 119, 6, 0.4)',
      labelTextColor: '#92400e',
      loopTextColor: '#92400e',
      noteBkgColor: '#ecfeff',
      noteBorderColor: 'rgba(8, 145, 178, 0.35)',
      noteTextColor: '#155e75',
      sequenceNumberColor: '#ffffff',
    },
  };
}

export default function BarqMermaid({ code }: BarqMermaidProps) {
  const id = `bq-diag-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [svg, setSvg] = useState('');
  const [zoom, setZoom] = useState(1);
  const [renderError, setRenderError] = useState(false);
  const lastKey = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const render = async () => {
      const rootClass = document.documentElement.classList;
      const isDark =
        rootClass.contains('dark') || rootClass.contains('rp-dark');
      const key = `${isDark ? 'dark' : 'light'}:${code}`;
      if (lastKey.current === key) return;
      lastKey.current = key;

      try {
        mermaid.initialize(getMermaidConfig(isDark));
        const { svg: rendered } = await mermaid.render(
          `${id}-${isDark ? 'd' : 'l'}`,
          code,
        );
        const shadowCss = isDark
          ? 'filter:drop-shadow(0 4px 12px rgba(0,0,0,0.45));'
          : 'filter:drop-shadow(0 2px 6px rgba(15,23,42,0.08));';
        const cleaned = rendered.replace(
          /filter:\s*drop-shadow\([^;]*\);?/g,
          shadowCss,
        );
        if (!cancelled) {
          setSvg(cleaned);
          setRenderError(false);
        }
      } catch {
        lastKey.current = null;
        if (!cancelled) setRenderError(true);
      }
    };

    void render();
    const observer = new MutationObserver(() => {
      void render();
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [code, id]);

  if (renderError) return null;

  const zoomOut = () => setZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)));
  const zoomIn = () => setZoom((z) => Math.min(1.6, +(z + 0.15).toFixed(2)));
  const zoomReset = () => setZoom(1);

  return (
    <div className="bq-diagram-card">
      <div className="bq-diagram-toolbar">
        <span className="bq-diagram-badge">DIAGRAM</span>
        <fieldset className="bq-diagram-controls" aria-label="Diagram zoom">
          <button
            type="button"
            className="bq-diagram-btn"
            onClick={zoomOut}
            aria-label="Zoom out diagram"
          >
            −
          </button>
          <button
            type="button"
            className="bq-diagram-btn bq-diagram-btn-pct"
            onClick={zoomReset}
            aria-label="Reset diagram zoom"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            className="bq-diagram-btn"
            onClick={zoomIn}
            aria-label="Zoom in diagram"
          >
            +
          </button>
        </fieldset>
      </div>
      <div className="bq-diagram-canvas">
        <div
          className="bq-diagram-svg"
          style={
            zoom !== 1
              ? { transform: `scale(${zoom})`, transformOrigin: 'top center' }
              : undefined
          }
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      </div>
    </div>
  );
}
