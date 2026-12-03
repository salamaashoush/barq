/**
 * Build-time generator for `/theme-boot.js` on the Arc Gallery.
 *
 * Runs synchronously at the end of `<head>` (after default stylesheets, before
 * `<body>` parses) so URL-selected preset (`?theme=acme`, `?theme=blue`, etc.),
 * density (`?density=compact|spacious`), high contrast (`?contrast=high`), and
 * direction (`?dir=rtl`) apply on frame 0 with zero flicker on statically
 * prerendered pages.
 */

import type { Plugin } from "vite";

import {
  ARC_CONTRAST_DARK,
  ARC_CONTRAST_LIGHT,
  ARC_DARK,
  ARC_LIGHT,
  DENSITY,
} from "../../arc/src/theme/tokens.ts";
import { ACCENT_THEMES, BASE_THEMES, type ThemeTokens } from "../../ui/src/theme/themes.ts";

interface PresetSpec {
  readonly base: string;
  readonly accent?: string;
  readonly chart?: string;
  readonly radius?: string;
  readonly light?: ThemeTokens;
  readonly dark?: ThemeTokens;
}

const PRESET_SPECS: Readonly<Record<string, PresetSpec>> = {
  neutral: { base: "neutral" },
  stone: { base: "stone" },
  zinc: { base: "zinc" },
  mauve: { base: "mauve" },
  olive: { base: "olive" },
  mist: { base: "mist" },
  taupe: { base: "taupe" },
  blue: { base: "neutral", accent: "blue" },
  violet: { base: "neutral", accent: "violet" },
  emerald: { base: "neutral", accent: "emerald" },
  rose: { base: "neutral", accent: "rose" },
  amber: { base: "neutral", accent: "amber" },
  teal: { base: "neutral", accent: "teal" },
  acme: {
    base: "stone",
    chart: "orange",
    radius: "0.875rem",
    light: {
      brand: "oklch(0.56 0.17 38)",
      "brand-ink": "oklch(0.99 0 0)",
      primary: "oklch(0.56 0.17 38)",
      "primary-foreground": "oklch(0.99 0 0)",
      ring: "oklch(0.56 0.17 38)",
      link: "oklch(0.5 0.16 38)",
      selection: "oklch(0.56 0.17 38 / 0.18)",
      "sidebar-primary": "oklch(0.56 0.17 38)",
      "sidebar-primary-foreground": "oklch(0.99 0 0)",
      "sidebar-ring": "oklch(0.56 0.17 38)",
    },
    dark: {
      brand: "oklch(0.72 0.14 45)",
      "brand-ink": "oklch(0.2 0.02 40)",
      primary: "oklch(0.72 0.14 45)",
      "primary-foreground": "oklch(0.2 0.02 40)",
      ring: "oklch(0.72 0.14 45)",
      link: "oklch(0.78 0.12 45)",
      selection: "oklch(0.72 0.14 45 / 0.3)",
      "sidebar-primary": "oklch(0.72 0.14 45)",
      "sidebar-primary-foreground": "oklch(0.2 0.02 40)",
      "sidebar-ring": "oklch(0.72 0.14 45)",
    },
  },
};

const ALL_THEMES = [...BASE_THEMES, ...ACCENT_THEMES];
const CHART_KEYS = ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"] as const;

interface ResolvedPreset {
  readonly l: ThemeTokens;
  readonly d: ThemeTokens;
}

function resolvePreset(spec: PresetSpec): ResolvedPreset {
  const base = ALL_THEMES.find((t) => t.name === spec.base);
  const accent =
    spec.accent === undefined ? undefined : ALL_THEMES.find((t) => t.name === spec.accent);
  const chart =
    spec.chart === undefined ? undefined : ALL_THEMES.find((t) => t.name === spec.chart);
  const chartLight: Record<string, string> = {};
  const chartDark: Record<string, string> = {};
  if (chart !== undefined) {
    for (const key of CHART_KEYS) {
      if (chart.light[key] !== undefined) chartLight[key] = chart.light[key];
      if (chart.dark[key] !== undefined) chartDark[key] = chart.dark[key];
    }
  }
  return {
    l: {
      ...base?.light,
      ...accent?.light,
      ...chartLight,
      ...(spec.radius === undefined ? {} : { radius: spec.radius }),
      ...ARC_LIGHT,
      ...spec.light,
    },
    d: {
      ...base?.dark,
      ...accent?.dark,
      ...chartDark,
      ...ARC_DARK,
      ...spec.dark,
    },
  };
}

function buildBootSource(): string {
  const presets = Object.fromEntries(
    Object.entries(PRESET_SPECS).map(([id, spec]) => [id, resolvePreset(spec)] as const),
  );

  return `(function(){try{
var P=${JSON.stringify(presets)};
var D=${JSON.stringify(DENSITY)};
var CL=${JSON.stringify(ARC_CONTRAST_LIGHT)};
var CD=${JSON.stringify(ARC_CONTRAST_DARK)};
var q=new URLSearchParams(location.search);
var dir=q.get("dir")==="rtl"?"rtl":"ltr";
var root=document.documentElement;
if(dir==="rtl"){root.dir="rtl";root.lang="ar-EG";}
var theme=q.get("theme");
if(!theme||!P[theme])theme="neutral";
var density=q.get("density");
if(!density||!D[density])density="comfortable";
var contrast=q.get("contrast")==="high";
if(theme==="neutral"&&density==="comfortable"&&!contrast)return;
var base=P[theme];
var light=Object.assign({},base.l,D[density],contrast?CL:null);
var dark=Object.assign({},base.d,contrast?CD:null);
function decls(o){var s="";for(var k in o)s+="  --"+k+": "+o[k]+";\\n";return s;}
var css="@layer barq.theme {\\n:root {\\n"+decls(light)+"}\\n.dark {\\n"+decls(dark)+"}\\n}";
var st=document.createElement("style");
st.id="barq-boot-theme";
st.textContent=css;
document.head.appendChild(st);
}catch(e){}})();
`;
}

export function themeBootPlugin(): Plugin {
  let base = "/";
  const source = buildBootSource();

  return {
    name: "barq-arc-gallery-theme-boot",
    configResolved(config) {
      base = config.base.endsWith("/") ? config.base : `${config.base}/`;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split("?")[0];
        if (url === `${base}theme-boot.js` || url === "/theme-boot.js") {
          res.setHeader("Content-Type", "application/javascript; charset=utf-8");
          res.end(source);
          return;
        }
        next();
      });
    },
    generateBundle() {
      if (this.environment?.name === "ssr") return;
      this.emitFile({
        type: "asset",
        fileName: "theme-boot.js",
        source,
      });
    },
  };
}
