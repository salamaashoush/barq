/**
 * Build-time generator for `/theme-boot.js`, a small synchronous render-blocking
 * script loaded at the end of `<head>` before `<body>` parses.
 *
 * Why a blocking boot script: statically prerendered HTML cannot know the
 * visitor's URL query string (`?theme=orange&baseColor=zinc&style=lyra&radius=0&dark=1`)
 * or saved dark preference at build time. Running this synchronously before
 * first paint applies EVERY themeable choice — dark mode, base color, accent
 * theme, chart color ramp, radius, body/heading/mono fonts, RTL direction, and
 * non-default style stylesheet/class — so frame 0 matches hydrated frame 1 with
 * zero flash or spacing/font/color flicker.
 */

import type { Plugin } from "vite";

import { ACCENT_THEMES, BASE_THEMES } from "../../ui/src/theme/themes.ts";

const STYLE_NAMES = ["vega", "nova", "maia", "lyra", "mira", "luma", "sera", "rhea"] as const;

const FONT_MAP: Readonly<Record<string, string | null>> = {
  geist: '"Geist Variable", sans-serif',
  system: null,
  humanist: '"Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif',
  geometric: '"Century Gothic", "Avant Garde", "Futura", "Trebuchet MS", sans-serif',
  grotesque: '"Helvetica Neue", Helvetica, "Arial Nova", Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", Times, serif',
  slab: '"Rockwell", "Roboto Slab", "Bookman Old Style", Georgia, serif',
  "old-style": '"Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif',
  mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
};

const HEADING_MAP: Readonly<Record<string, string | null>> = {
  inherit: null,
  ...FONT_MAP,
};

const MONO_MAP: Readonly<Record<string, string | null>> = {
  "geist-mono": '"Geist Mono Variable", monospace',
  system: null,
  menlo: 'Menlo, Monaco, "Courier New", monospace',
  consolas: 'Consolas, "Lucida Console", monospace',
  courier: '"Courier New", Courier, monospace',
};

const RADII_SET: Readonly<Record<string, 1>> = {
  "0": 1,
  "0.45rem": 1,
  "0.625rem": 1,
  "0.875rem": 1,
};

function buildBootSource(
  styleUrls: Readonly<Record<string, string>>,
  fontPreloads: readonly string[],
): string {
  const baseMap = Object.fromEntries(
    BASE_THEMES.map((t) => [t.name, { l: t.light, d: t.dark }] as const),
  );
  const accentMap = Object.fromEntries(
    ACCENT_THEMES.map((t) => [t.name, { l: t.light, d: t.dark }] as const),
  );

  return `(function(){try{
var B=${JSON.stringify(baseMap)};
var A=${JSON.stringify(accentMap)};
var F=${JSON.stringify(FONT_MAP)};
var H=${JSON.stringify(HEADING_MAP)};
var M=${JSON.stringify(MONO_MAP)};
var R=${JSON.stringify(RADII_SET)};
var S=${JSON.stringify(styleUrls)};
var P=${JSON.stringify(fontPreloads)};
var q=new URLSearchParams(location.search);
var rd=q.get("dark");
var dark=rd==="1"||(rd!=="0"&&localStorage.getItem("barq-ui-dark")==="1");
var root=document.documentElement;
if(dark){root.classList.add("dark");root.style.colorScheme="dark";}
var style=q.get("style");
if(!style||!(style==="none"||S[style]))style="nova";
var base=q.get("baseColor");
if(!base||!B[base])base="neutral";
var theme=q.get("theme");
if(!theme||!A[theme])theme="none";
var chart=q.get("chartColor");
if(!chart||!A[chart])chart="none";
var radius=q.get("radius");
if(!radius||!R[radius])radius="none";
var font=q.get("font");
if(!font||!(font in F))font="geist";
var heading=q.get("fontHeading");
if(!heading||!(heading in H))heading="inherit";
var mono=q.get("mono");
if(!mono||!(mono in M))mono="geist-mono";
var rtl=q.get("rtl")==="1";
var path=location.pathname.replace(/\\/+$/,"");
var onCreate=path.endsWith("/create");
var effRadius=style==="lyra"?"0":radius;
var customized=base!=="neutral"||theme!=="none"||chart!=="none"||effRadius!=="none"||font!=="geist"||heading!=="inherit"||mono!=="geist-mono";
if(font==="geist"&&P.length>0){
  for(var pi=0;pi<P.length;pi++){
    var pl=document.createElement("link");
    pl.rel="preload";pl.as="font";pl.type="font/woff2";pl.crossOrigin="";pl.href=P[pi];
    document.head.appendChild(pl);
  }
}
if(customized){
  var bt=B[base];
  var at=theme==="none"?null:A[theme];
  var ck=chart!=="none"?chart:(theme==="none"&&base==="neutral"?"blue":null);
  var ct=ck?A[ck]:null;
  var light=Object.assign({},bt.l,at?at.l:null);
  var night=Object.assign({},bt.d,at?at.d:null);
  if(ct){
    for(var i=1;i<=5;i++){
      var k="chart-"+i;
      if(ct.l[k])light[k]=ct.l[k];
      if(ct.d[k])night[k]=ct.d[k];
    }
  }
  if(effRadius!=="none")light.radius=effRadius;
  if(F[font])light["font-sans"]=F[font];
  if(M[mono])light["font-mono"]=M[mono];
  if(heading!=="inherit"&&H[heading])light["font-heading"]=H[heading];
  function decls(o){var s="";for(var k in o)s+="  --"+k+": "+o[k]+";\\n";return s;}
  var lCss=decls(light),dCss=decls(night);
  var css="@layer barq.theme {\\n";
  if(onCreate){
    css+='[data-slot="preview"] {\\n'+lCss+"}\\n";
    css+='.dark [data-slot="preview"], [data-slot="preview"].dark {\\n'+dCss+"}\\n";
  }else{
    css+=":root {\\n"+lCss+"}\\n.dark {\\n"+dCss+"}\\n";
    css+='[data-slot="demo"] {\\n'+lCss+"}\\n";
    css+='.dark [data-slot="demo"], [data-slot="demo"].dark {\\n'+dCss+"}\\n";
  }
  css+="}";
  var st=document.createElement("style");
  st.id="barq-boot-theme";
  st.textContent=css;
  document.head.appendChild(st);
}
if(style!=="nova"&&style!=="none"&&S[style]){
  document.write('<link rel="stylesheet" href="'+S[style]+'" data-barq-boot-style="'+style+'">');
  var bl=document.head.querySelector('link[data-barq-boot-style="'+style+'"]');
  var al=document.head.querySelector('link[data-barq-atoms]');
  if(bl&&al)al.before(bl);
}
window.__BARQ_BOOT__={style:style,rtl:rtl,dark:dark,onCreate:onCreate};
var needDomSync=(onCreate&&(style!=="nova"||rtl||dark))||(!onCreate&&style!=="nova"&&style!=="none");
if(needDomSync){
  var sync=function(){
    var done=true;
    if(onCreate){
      var p=document.querySelector('[data-slot="preview"]');
      if(!p){done=false;}else{
        if(style!=="nova"){p.classList.remove("style-nova");if(style!=="none")p.classList.add("style-"+style);}
        if(rtl)p.setAttribute("dir","rtl");
        if(dark)p.classList.add("dark");
      }
    }else if(style!=="nova"&&style!=="none"){
      var m=document.querySelector("main");
      if(!m){done=false;}else{m.classList.add("style-"+style);}
    }
    return done;
  };
  var mo=new MutationObserver(function(){if(sync())mo.disconnect();});
  mo.observe(root,{childList:true,subtree:true});
  document.addEventListener("DOMContentLoaded",function(){sync();mo.disconnect();},{once:true});
}
}catch(e){}})();
`;
}

export function themeBootPlugin(): Plugin {
  let base = "/";

  return {
    name: "barq-site-theme-boot",
    configResolved(config) {
      base = config.base.endsWith("/") ? config.base : `${config.base}/`;
    },
    configureServer(server) {
      const devUrls: Record<string, string> = {};
      for (const name of STYLE_NAMES) {
        devUrls[name] = `/@fs${server.config.root}/../ui/styles/${name}.css`;
      }
      const source = buildBootSource(devUrls, []);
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
    generateBundle(_options, bundle) {
      if (this.environment?.name === "ssr") return;
      const styleUrls: Record<string, string> = {};
      const fontPreloads: string[] = [];
      for (const [fileName, item] of Object.entries(bundle)) {
        if (item.type !== "asset") continue;
        const match = /^assets\/([a-z]+)-[A-Za-z0-9_-]+\.css$/.exec(fileName);
        if (match !== null) {
          const candidate = match[1];
          if (candidate !== undefined && (STYLE_NAMES as readonly string[]).includes(candidate)) {
            styleUrls[candidate] = `${base}${fileName}`;
          }
        }
        if (/^assets\/geist-latin-wght-normal-[A-Za-z0-9_-]+\.woff2$/.test(fileName)) {
          fontPreloads.push(`${base}${fileName}`);
        }
      }
      this.emitFile({
        type: "asset",
        fileName: "theme-boot.js",
        source: buildBootSource(styleUrls, fontPreloads),
      });
    },
  };
}
