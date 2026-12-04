import type { HtmlTagDescriptor, Plugin } from "vite";

/** What the page shows before its code has loaded. */
export interface BootOptions {
  /**
   * Draw the parts of an arc-workbench `Workbench` (title bar, activity bar,
   * side bar, editor, panel, status bar) at the sizes and in the colours the
   * reader last left them: its `storageKey`.
   */
  readonly workbench: string;
  /** Said to a screen reader while the page loads: "Loading the Pact playground". */
  readonly label: string;
  /** The element the app renders into, empty in `index.html`. @default "app" */
  readonly root?: string;
  /** The document the workbench is, among several the build has. @default "/index.html" */
  readonly page?: string;
  /**
   * The cookie `ArcProvider`'s colour scheme is kept in, when it was given
   * another than `colorScheme()`'s. @default "theme"
   */
  readonly colorSchemeKey?: string;
}

/**
 * Before any stylesheet: the boot's own variables, which the record of the
 * last visit overrides, and with no record (a first visit) the browser's
 * canvas colours under the scheme the cookie chose.
 */
const STYLE = `
.barq-boot{--boot-bar:40px;--boot-activity:48px;--boot-side:240px;--boot-tabs:36px;--boot-panel:30%;--boot-aside:0px;--boot-status:24px;
--boot-background:Canvas;--boot-sunken:color-mix(in oklab,CanvasText 3%,Canvas);--boot-border:color-mix(in oklab,CanvasText 11%,Canvas);
--boot-primary:color-mix(in oklab,CanvasText 45%,Canvas);
position:fixed;inset:0;display:grid;grid-template-rows:var(--boot-bar) minmax(0,1fr) var(--boot-status);
background:var(--boot-background);color:CanvasText;font:13px/18px system-ui,sans-serif;overflow:hidden}
.barq-boot *{box-sizing:border-box}
.barq-boot-bar,.barq-boot-status,.barq-boot-activity,.barq-boot-side,.barq-boot-tabs{background:var(--boot-sunken);border:0 solid var(--boot-border)}
.barq-boot-bar{border-bottom-width:1px;display:flex;align-items:center;gap:12px;padding:0 12px}
.barq-boot-status{border-top-width:1px}
.barq-boot-body{display:grid;grid-template-columns:var(--boot-activity) var(--boot-side) minmax(0,1fr) var(--boot-aside);min-height:0}
.barq-boot-activity{border-right-width:1px;display:flex;flex-direction:column;align-items:center;gap:12px;padding-top:12px}
.barq-boot-side{border-right-width:1px;display:flex;flex-direction:column;gap:10px;padding:12px}
.barq-boot-main{display:grid;grid-template-rows:var(--boot-tabs) minmax(0,1fr) var(--boot-panel);min-height:0}
.barq-boot-tabs{border-bottom-width:1px;display:flex}
.barq-boot-tab{width:120px;border-right:1px solid var(--boot-border);background:var(--boot-background);box-shadow:inset 0 2px 0 var(--boot-primary)}
.barq-boot-code{display:flex;flex-direction:column;gap:9px;padding:14px 16px 0 56px}
.barq-boot-panel{border-top:1px solid var(--boot-border);display:flex;flex-direction:column}
.barq-boot-panel>.barq-boot-tabs{height:36px;background:var(--boot-background)}
.barq-boot-aside{border-left:1px solid var(--boot-border)}
.barq-boot-box{display:block;border-radius:4px;height:10px;background:var(--boot-border)}
.barq-boot-icon{width:20px;height:20px}
@media (prefers-reduced-motion:no-preference){.barq-boot-box{animation:barq-boot 1.6s ease-in-out infinite}}
@keyframes barq-boot{50%{opacity:.55}}
`.trim();

/**
 * Reads the record the workbench left and puts its sizes and colours on the
 * skeleton, the colours of the scheme the cookie chose; a part folded away
 * is 0 and drawn so.
 */
function restoreScript(key: string): string {
  return `(function(k){try{var s=document.currentScript.parentElement,r=JSON.parse(localStorage.getItem(k)||"null");if(!r)return;var p=["bar","activity","side","tabs","panel","aside","status"];for(var i=0;i<p.length;i++)if(typeof r[p[i]]==="number")s.style.setProperty("--boot-"+p[i],r[p[i]]+"px");var c=r.colours&&r.colours[document.documentElement.classList.contains("dark")?"dark":"light"];if(c)for(var n in c)if(c[n])s.style.setProperty("--boot-"+n,c[n]);var v=s.querySelector(".barq-boot-activity");if(v&&r.views>0)while(v.children.length>r.views)v.lastElementChild.remove()}catch(_){}})(${JSON.stringify(key).replaceAll("<", "\\u003c")})`;
}

function box(width: string, extra = ""): string {
  return `<span class="barq-boot-box" style="width:${width}${extra}"></span>`;
}

function skeleton(options: BootOptions): string {
  const icons = Array.from(
    { length: 6 },
    () => '<span class="barq-boot-box barq-boot-icon"></span>',
  ).join("");
  const files = ["64%", "72%", "58%", "48%", "66%"].map((width) => box(width)).join("");
  const code = [
    ["28%", ""],
    ["46%", ";margin-left:16px"],
    ["54%", ";margin-left:16px"],
    ["38%", ";margin-left:32px"],
    ["60%", ";margin-left:32px"],
    ["22%", ""],
    ["44%", ";margin-left:16px"],
  ]
    .map(([width, extra]) => box(width ?? "", extra))
    .join("");
  const label = options.label
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;");
  return (
    `<div class="barq-boot" role="status" aria-busy="true" aria-label="${label}">` +
    `<div class="barq-boot-bar">${box("96px")}${box("140px", ";margin-inline:auto;height:22px")}${box("64px")}</div>` +
    `<div class="barq-boot-body"><div class="barq-boot-activity">${icons}</div>` +
    `<div class="barq-boot-side">${box("72px")}${files}</div>` +
    `<div class="barq-boot-main"><div class="barq-boot-tabs"><span class="barq-boot-tab"></span></div>` +
    `<div class="barq-boot-code">${code}</div>` +
    `<div class="barq-boot-panel"><div class="barq-boot-tabs"></div></div></div>` +
    `<div class="barq-boot-aside"></div></div>` +
    `<div class="barq-boot-status"></div>` +
    `<script>${restoreScript(`arc-workbench:${options.workbench}:boot`)}</script>` +
    `</div>`
  );
}

/**
 * The first frame of a client-rendered workbench: the colour scheme the
 * reader chose put on `<html>` before anything paints (the same script and
 * cookie as `colorScheme()`), and a skeleton of the workbench's parts in the
 * root element, which the app's `render` replaces.
 */
export function bootPlugin(options: BootOptions): Plugin {
  const root = options.root ?? "app";
  const empty = new RegExp(`(<div\\s+id=["']${root}["'][^>]*>)\\s*(</div>)`);
  let warn: (message: string) => void = () => {};
  return {
    name: "barq:boot",
    configResolved(config) {
      warn = (message) => config.logger.warn(message);
    },
    async transformIndexHtml(html, context) {
      if (context.path !== (options.page ?? "/index.html")) return undefined;
      const { colorSchemeScript } = await import("@barqjs/primitives/color-scheme");
      const script = colorSchemeScript(
        options.colorSchemeKey === undefined ? undefined : { key: options.colorSchemeKey },
      );
      const tags: HtmlTagDescriptor[] = [
        { tag: "script", children: script, injectTo: "head-prepend" },
        { tag: "style", attrs: { id: "barq-boot" }, children: STYLE, injectTo: "head-prepend" },
      ];
      if (!empty.test(html)) {
        warn(`[barq] \`boot\` draws into an empty <div id="${root}">, and index.html has none.`);
        return tags;
      }
      return { html: html.replace(empty, `$1${skeleton(options)}$2`), tags };
    },
  };
}
