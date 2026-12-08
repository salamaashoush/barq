/**
 * Zero-infrastructure `srcdoc` preview transport for single-origin static hosts
 * (such as GitHub Pages) when no dedicated cross-origin preview host is configured.
 *
 * Security model:
 * - The iframe uses `sandbox="allow-scripts allow-forms allow-modals allow-popups"`
 *   with NO `allow-same-origin`, giving it an opaque `"null"` origin that cannot
 *   touch the IDE's DOM, cookies, `localStorage`, or IndexedDB (wallet keys).
 * - Compiled workspace modules and prebundled npm chunks are turned into
 *   in-iframe `blob:` URLs mapped by a `<script type="importmap">` using bare
 *   `__barq__/` specifiers (valid in opaque origins across Chrome, Firefox, and Safari).
 * - Relative `fetch()` / `EventSource` requests (such as `/chainweb/*`, `/@npm/*`,
 *   `/dev/events`, `/contracts/*`) and `PreviewBridge.call()` RPCs cross a
 *   `MessageChannel` port validated against a per-mount random token and `iframe.contentWindow`.
 */

import { type PreviewService, answerRoute, routeOf } from "./adapter.ts";
import { extensionOf, splitUrl } from "./files.ts";
import type { PreviewNetworkEvent } from "./host.ts";
import { PREVIEW_BRIDGE_KEY, type PreviewRequest, type PreviewResponse } from "./protocol.ts";
import type { PreviewBuildSnapshot, PreviewServer } from "./server.ts";
import { type PreviewSession, previewSession } from "./session.ts";

/** Strict opaque-origin sandbox (no `allow-same-origin`, no `allow-top-navigation`). */
export const SRCDOC_SANDBOX = ["allow-scripts", "allow-forms", "allow-modals", "allow-popups"].join(
  " ",
);

const SPECIFIER_PREFIX = "__barq__";
const VIRTUAL_ORIGIN = "https://preview.barq.invalid";
const TAILWIND_BROWSER_SCRIPT =
  '<script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>';

const encoder = new TextEncoder();

/**
 * Rewrites root-relative ES module specifiers (`"/src/App.tsx"`, `"/@deps/..."`)
 * into bare `__barq__/...` specifiers so an opaque `about:srcdoc` importmap can
 * resolve every module cleanly across Chrome, Firefox, and Safari.
 */
export function rewriteSrcdocSpecifiers(code: string): string {
  // Static `from "/..."`, side-effect `import "/..."`, and dynamic `import("/...")`.
  return code
    .replace(
      /(\b(?:from|import)\s*)(["'])(\/[^"'\n]+)\2/g,
      (_m, lead: string, quote: string, spec: string) =>
        `${lead}${quote}${SPECIFIER_PREFIX}${stripQuery(spec)}${quote}`,
    )
    .replace(
      /(\bimport\s*\(\s*)(["'])(\/[^"'\n]+)\2(\s*\))/g,
      (_m, open: string, quote: string, spec: string, close: string) =>
        `${open}${quote}${SPECIFIER_PREFIX}${stripQuery(spec)}${quote}${close}`,
    );
}

function stripQuery(spec: string): string {
  const at = spec.indexOf("?");
  return at === -1 ? spec : spec.slice(0, at);
}

function makeToken(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function escapeScriptJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function sourceOf(url: string): PreviewNetworkEvent["source"] {
  if (url.startsWith("/@deps/")) return "deps";
  if (url.startsWith("/@npm/")) return "npm";
  return "workspace";
}

interface SrcdocPayload {
  token: string;
  revision: number;
  startPath: string;
  modules: Record<string, string>;
  imports: Record<string, string>;
  providers: string[];
  entries: string[];
  inlineModules: string[];
}

interface ExtractedHtmlEntries {
  cleanedHtml: string;
  entries: string[];
  inlineModules: string[];
}

interface SrcdocFetchMessage {
  type?: string;
  id?: number;
  request?: PreviewRequest;
}

interface SrcdocWindowMessage {
  type?: string;
  token?: string;
  url?: string;
  kind?: "load" | "push" | "replace" | "pop";
}

function extractHtmlEntries(
  html: string,
  files: PreviewBuildSnapshot["files"],
): ExtractedHtmlEntries {
  const entries: string[] = [];
  const inlineModules: string[] = [];

  // Inline local `<link rel="stylesheet" href="/...">` directly as `<style>`.
  let cleaned = html.replace(
    /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*\/?>/gi,
    (full, href: string) => {
      if (/^[a-z][a-z\d+.-]*:/i.test(href) || href.startsWith("//")) return full;
      const cleanPath = splitUrl(href).path;
      const found = files.get(cleanPath) ?? files.get(`public/${cleanPath}`);
      if (found?.text === undefined) return "";
      return `<style data-barq-css="${cleanPath}">${found.text.replace(/<\/style/gi, "<\\/style")}</style>`;
    },
  );

  // Extract `<script type="module" src="/...">` and inline `<script type="module">...</script>`
  // so they run strictly AFTER the dynamic importmap and adapter providers have booted.
  cleaned = cleaned.replace(
    /<script\b([^>]*)>([\s\S]*?)<\/script>/gi,
    (full, attrs: string, body: string) => {
      const isModule = /\btype\s*=\s*["']module["']/i.test(attrs);
      if (!isModule) return full;
      const srcMatch = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(attrs);
      if (srcMatch?.[1] !== undefined) {
        const src = srcMatch[1];
        if (/^[a-z][a-z\d+.-]*:/i.test(src) || src.startsWith("//")) return full;
        const path = splitUrl(src).path;
        entries.push(`${SPECIFIER_PREFIX}/${path}`);
        return "";
      }
      if (body.trim() !== "") {
        inlineModules.push(rewriteSrcdocSpecifiers(body));
        return "";
      }
      return "";
    },
  );

  return { cleanedHtml: cleaned, entries, inlineModules };
}

/**
 * Compiles a `PreviewBuildSnapshot` into a self-contained `srcdoc` HTML string
 * ready to mount inside `<iframe sandbox={SRCDOC_SANDBOX} srcdoc={...} />`.
 */
export function buildSrcdocHtml(
  snapshot: PreviewBuildSnapshot,
  token: string,
  startPath = "/",
): string {
  const indexHtml =
    snapshot.files.get("index.html")?.text ??
    '<!doctype html><html><head><meta charset="utf-8"><title>Preview</title></head><body><div id="root"></div></body></html>';

  const modules: Record<string, string> = {};
  for (const [path, served] of snapshot.files) {
    if (served.module !== undefined) {
      modules[`/${path}`] = rewriteSrcdocSpecifiers(served.module);
    } else if (extensionOf(path) === "css" && served.text !== undefined) {
      modules[`/${path}`] =
        `const id=${JSON.stringify(path)};let el=document.querySelector('style[data-barq-css='+JSON.stringify(id)+']');if(!el){el=document.createElement('style');el.setAttribute('data-barq-css',id);document.head.appendChild(el);}el.textContent=${JSON.stringify(served.text)};export default ${JSON.stringify(served.text)};`;
    }
  }

  const imports: Record<string, string> = {};
  for (const [spec, target] of Object.entries(snapshot.imports)) {
    imports[spec] = target.startsWith("/") ? `${SPECIFIER_PREFIX}${stripQuery(target)}` : target;
  }

  const providers = snapshot.providers.map((url) =>
    url.startsWith("/") ? `${SPECIFIER_PREFIX}${stripQuery(url)}` : url,
  );

  const { cleanedHtml, entries, inlineModules } = extractHtmlEntries(indexHtml, snapshot.files);

  const payload: SrcdocPayload = {
    token,
    revision: snapshot.revision,
    startPath,
    modules,
    imports,
    providers,
    entries,
    inlineModules,
  };

  const bootstrap = buildBootstrapScript(payload);
  const tailwindTag = snapshot.tailwind ? TAILWIND_BROWSER_SCRIPT : "";
  const injected = `${tailwindTag}<script>${bootstrap}</script>`;

  for (const tag of [/<head\b[^>]*>/i, /<html\b[^>]*>/i, /<!doctype[^>]*>/i]) {
    const found = tag.exec(cleanedHtml);
    if (found !== null) {
      const end = found.index + found[0].length;
      return cleanedHtml.slice(0, end) + injected + cleanedHtml.slice(end);
    }
  }
  return injected + cleanedHtml;
}

function buildBootstrapScript(payload: SrcdocPayload): string {
  const serialized = escapeScriptJson(payload);
  return `(function(){
var P=${serialized};
var VIRTUAL_ORIGIN=${JSON.stringify(VIRTUAL_ORIGIN)};
var BRIDGE_KEY=Symbol.for(${JSON.stringify(PREVIEW_BRIDGE_KEY)});

// 1. In-memory storage fallback for opaque null origin (avoids SecurityError in libraries).
function memStorage(){
  var m=Object.create(null);
  return {
    get length(){return Object.keys(m).length;},
    key:function(i){return Object.keys(m)[i]??null;},
    getItem:function(k){return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null;},
    setItem:function(k,v){m[String(k)]=String(v);},
    removeItem:function(k){delete m[String(k)];},
    clear:function(){m=Object.create(null);}
  };
}
try{void window.localStorage;}catch(_){try{Object.defineProperty(window,"localStorage",{value:memStorage(),configurable:true});}catch(_2){}}
try{void window.sessionStorage;}catch(_){try{Object.defineProperty(window,"sessionStorage",{value:memStorage(),configurable:true});}catch(_2){}}

// 2. Patch URL constructor so \`new URL("/@npm/foo.wasm", import.meta.url)\` resolves cleanly
//    when \`import.meta.url\` is an opaque \`blob:null/...\` URL.
var OrigURL=window.URL;
function PatchedURL(input,base){
  if(base!==undefined){
    var b=String(base);
    if(b.indexOf("blob:")===0||b==="about:srcdoc"||b==="null"){
      return new OrigURL(input,VIRTUAL_ORIGIN+"/");
    }
  }
  return base===undefined?new OrigURL(input):new OrigURL(input,base);
}
PatchedURL.prototype=OrigURL.prototype;
PatchedURL.createObjectURL=OrigURL.createObjectURL.bind(OrigURL);
PatchedURL.revokeObjectURL=OrigURL.revokeObjectURL.bind(OrigURL);
if(OrigURL.canParse)PatchedURL.canParse=OrigURL.canParse.bind(OrigURL);
if(OrigURL.parse)PatchedURL.parse=OrigURL.parse.bind(OrigURL);
window.URL=PatchedURL;

// 3. Virtual history shim so SPA routers do not throw SecurityError on pushState in srcdoc.
var currentPath=P.startPath||"/";
var historyStack=[currentPath];
var historyIdx=0;
function reportLocation(kind){
  try{window.parent.postMessage({type:"barq-preview:srcdoc-location",token:P.token,url:currentPath,kind:kind},"*");}catch(_){}
}
function normalizePath(u){
  if(u==null)return currentPath;
  var s=String(u);
  if(s.indexOf(VIRTUAL_ORIGIN)===0)s=s.slice(VIRTUAL_ORIGIN.length)||"/";
  return s.charAt(0)==="/"?s:"/"+s;
}
try{
  history.pushState=function(_s,_t,u){
    currentPath=normalizePath(u);
    historyStack=historyStack.slice(0,historyIdx+1);
    historyStack.push(currentPath);
    historyIdx=historyStack.length-1;
    reportLocation("push");
  };
  history.replaceState=function(_s,_t,u){
    currentPath=normalizePath(u);
    historyStack[historyIdx]=currentPath;
    reportLocation("replace");
  };
}catch(_){}

// 4. Connect fetch port + console/service port to host via MessageChannel.
var fetchPort=null;
var pendingFetch=new Map();
var nextReqId=1;
var fetchQueue=[];
var consolePort=null;
var pendingCalls=new Map();
var nextCallId=1;
var consoleQueue=[];

function sendConsole(msg){
  if(consolePort){try{consolePort.postMessage(msg);}catch(_){}}
  else consoleQueue.push(msg);
}

function sendFetchReq(req){
  return new Promise(function(resolve,reject){
    var id=nextReqId++;
    pendingFetch.set(id,{resolve:resolve,reject:reject});
    var msg={type:"request",id:id,request:req};
    if(fetchPort)fetchPort.postMessage(msg,req.body?[req.body]:[]);
    else fetchQueue.push({msg:msg,transfer:req.body?[req.body]:[]});
  });
}

// Install PreviewBridge global (used by Dev Wallet & domain adapters).
globalThis[BRIDGE_KEY]={
  call:function(service,args){
    return new Promise(function(resolve,reject){
      var id=nextCallId++;
      pendingCalls.set(id,{resolve:resolve,reject:reject});
      sendConsole({type:"call",id:id,service:service,args:args});
    });
  }
};

// 5. Console & uncaught error forwarding into PreviewConsole (matches protocol.ts).
function toRemoteValue(v){
  if(v instanceof Error){
    return {kind:"object",ref:0,className:v.name||"Error",subtype:"error",description:(v.name||"Error")+": "+(v.message||"")};
  }
  if(typeof v==="string")return {kind:"string",text:v};
  if(typeof v==="number")return {kind:"number",text:String(v)};
  if(typeof v==="boolean")return {kind:"boolean",text:String(v)};
  if(v===null)return {kind:"null",text:"null"};
  if(v===undefined)return {kind:"undefined",text:"undefined"};
  try{return {kind:"string",text:JSON.stringify(v)};}
  catch(_){return {kind:"string",text:String(v)};}
}
var LEVELS=["log","info","warn","error","debug"];
for(var li=0;li<LEVELS.length;li++){
  (function(level){
    var orig=console[level]?console[level].bind(console):function(){};
    console[level]=function(){
      orig.apply(console,arguments);
      var vals=[];
      for(var a=0;a<arguments.length;a++)vals.push(toRemoteValue(arguments[a]));
      sendConsole({type:"console",level:level,method:level,args:vals,time:Date.now()});
    };
  })(LEVELS[li]);
}
window.addEventListener("error",function(ev){
  var err=ev.error||new Error(ev.message||"Uncaught error");
  sendConsole({
    type:"exception",
    kind:"error",
    value:toRemoteValue(err),
    time:Date.now()
  });
});
window.addEventListener("unhandledrejection",function(ev){
  var r=ev.reason;
  var err=r instanceof Error?r:new Error(String(r));
  sendConsole({
    type:"exception",
    kind:"unhandledrejection",
    value:toRemoteValue(err),
    time:Date.now()
  });
});

// 6. Intercept relative / VIRTUAL_ORIGIN fetch() and EventSource calls over fetchPort.
var origFetch=window.fetch.bind(window);
function toRelativeUrl(input){
  var raw=typeof input==="string"?input:(input instanceof URL?input.href:(input&&input.url?input.url:String(input)));
  if(raw.charAt(0)==="/")return raw;
  if(raw.indexOf(VIRTUAL_ORIGIN+"/")===0)return raw.slice(VIRTUAL_ORIGIN.length);
  return null;
}
window.fetch=function(input,init){
  var rel=toRelativeUrl(input);
  if(rel===null)return origFetch(input,init);
  var method=(init&&init.method)||(input&&input.method)||"GET";
  var hdrs={};
  var srcHdrs=(init&&init.headers)||(input&&input.headers);
  if(srcHdrs){
    try{new Headers(srcHdrs).forEach(function(v,k){hdrs[k]=v;});}catch(_){}
  }
  var bodyPromise=Promise.resolve(undefined);
  if(init&&init.body!==undefined&&init.body!==null){
    bodyPromise=new Response(init.body).arrayBuffer();
  }else if(input&&typeof input==="object"&&"arrayBuffer" in input&&method!=="GET"&&method!=="HEAD"){
    bodyPromise=input.clone().arrayBuffer().catch(function(){return undefined;});
  }
  return bodyPromise.then(function(buf){
    return sendFetchReq({
      url:rel,
      method:String(method).toUpperCase(),
      destination:"",
      headers:hdrs,
      body:buf&&buf.byteLength>0?buf:undefined
    });
  }).then(function(res){
    return new Response(res.body,{status:res.status,headers:res.headers});
  });
};

// Lightweight EventSource shim for relative SSE routes (e.g. /dev/events).
var OrigEventSource=window.EventSource;
window.EventSource=function(url,init){
  var rel=toRelativeUrl(url);
  if(rel===null)return new OrigEventSource(url,init);
  var closed=false;
  var listeners=Object.create(null);
  var es={
    url:rel,readyState:0,withCredentials:false,
    onopen:null,onmessage:null,onerror:null,
    addEventListener:function(t,fn){(listeners[t]=listeners[t]||[]).push(fn);},
    removeEventListener:function(t,fn){
      var list=listeners[t];if(!list)return;
      var i=list.indexOf(fn);if(i!==-1)list.splice(i,1);
    },
    close:function(){closed=true;es.readyState=2;}
  };
  function emit(t,ev){
    if(t==="open"&&es.onopen)es.onopen(ev);
    if(t==="message"&&es.onmessage)es.onmessage(ev);
    if(t==="error"&&es.onerror)es.onerror(ev);
    var list=listeners[t]||[];
    for(var i=0;i<list.length;i++){try{list[i](ev);}catch(_){}}
  }
  function poll(){
    if(closed)return;
    window.fetch(rel,{headers:{accept:"text/event-stream"}}).then(function(r){
      if(closed)return;
      if(es.readyState===0){es.readyState=1;emit("open",new Event("open"));}
      return r.text();
    }).then(function(text){
      if(closed||typeof text!=="string")return;
      var blocks=text.split(/\\r?\\n\\r?\\n/);
      for(var b=0;b<blocks.length;b++){
        var lines=blocks[b].split(/\\r?\\n/);
        var evName="message";
        var dataLines=[];
        for(var k=0;k<lines.length;k++){
          var ln=lines[k];
          if(ln.indexOf("event:")===0)evName=ln.slice(6).trim();
          else if(ln.indexOf("data:")===0)dataLines.push(ln.slice(5).trim());
        }
        if(dataLines.length>0){
          emit(evName,new MessageEvent(evName,{data:dataLines.join("\\n")}));
        }
      }
      if(!closed)setTimeout(poll,50);
    }).catch(function(){
      if(!closed){emit("error",new Event("error"));setTimeout(poll,1500);}
    });
  }
  setTimeout(poll,0);
  return es;
};

// 7. Create in-iframe opaque-origin blob URLs and install dynamic <script type="importmap">.
var blobUrls={};
var importMap={imports:{}};
var paths=Object.keys(P.modules);
for(var i=0;i<paths.length;i++){
  var p=paths[i];
  var blobUrl=OrigURL.createObjectURL(new Blob([P.modules[p]],{type:"text/javascript; charset=utf-8"}));
  blobUrls[p]=blobUrl;
  importMap.imports[${JSON.stringify(SPECIFIER_PREFIX)}+p]=blobUrl;
}
var bareKeys=Object.keys(P.imports);
for(var bi=0;bi<bareKeys.length;bi++){
  var k=bareKeys[bi];
  var v=P.imports[k];
  importMap.imports[k]=importMap.imports[v]||v;
}
var mapEl=document.createElement("script");
mapEl.type="importmap";
mapEl.textContent=JSON.stringify(importMap);
document.head.appendChild(mapEl);

// 8. Wire host MessageChannel handshake, then boot providers and app entry modules.
window.addEventListener("message",function(ev){
  var d=ev.data;
  if(!d||typeof d!=="object"||d.token!==P.token)return;
  if(d.type==="barq-preview:srcdoc-ports"&&ev.ports&&ev.ports.length>=2){
    fetchPort=ev.ports[0];
    consolePort=ev.ports[1];
    fetchPort.onmessage=function(me){
      var m=me.data;
      if(!m||m.type!=="response")return;
      var slot=pendingFetch.get(m.id);
      if(!slot)return;
      pendingFetch.delete(m.id);
      slot.resolve(m.response);
    };
    fetchPort.start();
    for(var fq=0;fq<fetchQueue.length;fq++){
      fetchPort.postMessage(fetchQueue[fq].msg,fetchQueue[fq].transfer);
    }
    fetchQueue.length=0;

    consolePort.onmessage=function(me){
      var m=me.data;
      if(!m)return;
      if(m.type==="reply"){
        var slot=pendingCalls.get(m.id);
        if(!slot)return;
        pendingCalls.delete(m.id);
        if(m.error===undefined)slot.resolve(m.value);
        else slot.reject(new Error(m.error||"Service call failed"));
      }
    };
    consolePort.start();
    for(var cq=0;cq<consoleQueue.length;cq++){
      consolePort.postMessage(consoleQueue[cq]);
    }
    consoleQueue.length=0;
    reportLocation("load");
    bootModules();
  }else if(d.type==="barq-preview:navigate"){
    if(d.action==="back"&&historyIdx>0){
      historyIdx--;currentPath=historyStack[historyIdx];
      window.dispatchEvent(new PopStateEvent("popstate"));reportLocation("pop");
    }else if(d.action==="forward"&&historyIdx<historyStack.length-1){
      historyIdx++;currentPath=historyStack[historyIdx];
      window.dispatchEvent(new PopStateEvent("popstate"));reportLocation("pop");
    }else if(d.action==="go"&&d.url){
      history.pushState({}, "", d.url);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  }
});

var booted=false;
function bootModules(){
  if(booted)return;
  booted=true;
  function run(){
    var chain=Promise.resolve();
    for(var pi=0;pi<P.providers.length;pi++){
      (function(spec){chain=chain.then(function(){return import(spec);});})(P.providers[pi]);
    }
    for(var ei=0;ei<P.entries.length;ei++){
      (function(spec){chain=chain.then(function(){return import(spec);});})(P.entries[ei]);
    }
    for(var ii=0;ii<P.inlineModules.length;ii++){
      (function(code){
        chain=chain.then(function(){
          var u=OrigURL.createObjectURL(new Blob([code],{type:"text/javascript; charset=utf-8"}));
          return import(u);
        });
      })(P.inlineModules[ii]);
    }
    chain.catch(function(err){
      console.error(err);
      sendConsole({
        type:"exception",
        kind:"error",
        value:toRemoteValue(err instanceof Error?err:new Error(String(err))),
        time:Date.now()
      });
    });
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",run,{once:true});
  else run();
}

window.parent.postMessage({type:"barq-preview:srcdoc-ready",token:P.token,url:currentPath,revision:P.revision},"*");
})();`;
}

export interface SrcdocHostOptions {
  server: PreviewServer;
  /** Returns the currently mounted iframe element. */
  getFrame: () => HTMLIFrameElement | undefined;
  /** Returns the active mount token of the current `srcdoc`. */
  getToken: () => string;
  onLocation?: (url: string, kind: "load" | "push" | "replace" | "pop") => void;
  onSession?: (session: PreviewSession) => void;
  onNetwork?: (event: PreviewNetworkEvent) => void;
  services?: Readonly<Record<string, PreviewService>>;
}

/**
 * Host-side companion to `buildSrcdocHtml`: authenticates the opaque-origin
 * iframe by `(event.source === frame.contentWindow && token === currentToken)`,
 * wires its fetch port to `server.respond` / `adapter.routes`, and wires its
 * console & service port to `previewSession`.
 */
export function hostSrcdocPreview(options: SrcdocHostOptions): () => void {
  let activeFetchPort: MessagePort | undefined;
  let activeSession: PreviewSession | undefined;
  let requests = 0;

  function closeActive(): void {
    activeFetchPort?.close();
    activeFetchPort = undefined;
    activeSession?.close();
    activeSession = undefined;
  }

  function serveFetch(port: MessagePort): void {
    port.addEventListener("message", (event: MessageEvent<unknown>) => {
      const data = event.data as SrcdocFetchMessage | null;
      if (data?.type !== "request" || data.id === undefined || data.request === undefined) return;
      const id = data.id;
      const request = data.request;
      const start = Date.now();
      const route = routeOf(options.server.adapter?.routes, request.url);

      function send(response: PreviewResponse): void {
        const size =
          typeof response.body === "string"
            ? encoder.encode(response.body).byteLength
            : response.body.byteLength;
        port.postMessage(
          { type: "response", id, response },
          typeof response.body === "string" ? [] : [response.body],
        );
        options.onNetwork?.({
          id: ++requests,
          method: request.method,
          url: request.url,
          destination: request.destination,
          status: response.status,
          start,
          duration: Date.now() - start,
          size,
          source: route === undefined ? sourceOf(request.url) : "route",
        });
      }

      const answered =
        route === undefined
          ? options.server.respond(request)
          : answerRoute(route, VIRTUAL_ORIGIN, request);
      answered.then(send, (error: unknown) =>
        send({
          status: 500,
          headers: { "content-type": "text/plain; charset=utf-8" },
          body: error instanceof Error ? error.message : String(error),
        }),
      );
    });
    port.start();
  }

  function onMessage(event: MessageEvent<unknown>): void {
    const frame = options.getFrame();
    if (frame?.contentWindow === null || event.source !== frame?.contentWindow) return;
    const data = event.data as SrcdocWindowMessage | null;
    if (data === null || typeof data !== "object" || data.token !== options.getToken()) return;

    if (data.type === "barq-preview:srcdoc-ready") {
      closeActive();
      const fetchChannel = new MessageChannel();
      const consoleChannel = new MessageChannel();
      serveFetch(fetchChannel.port1);
      activeFetchPort = fetchChannel.port1;

      const services =
        options.services === undefined
          ? options.server.adapter?.services
          : { ...options.server.adapter?.services, ...options.services };
      const session = previewSession(consoleChannel.port1, frame.contentWindow, data.url ?? "/", {
        reloaded: false,
        ...(services === undefined ? {} : { services }),
      });
      activeSession = session;
      options.onSession?.(session);

      frame.contentWindow.postMessage(
        { type: "barq-preview:srcdoc-ports", token: data.token },
        "*",
        [fetchChannel.port2, consoleChannel.port2],
      );
      return;
    }

    if (data.type === "barq-preview:srcdoc-location" && data.url !== undefined) {
      options.onLocation?.(data.url, data.kind ?? "load");
    }
  }

  window.addEventListener("message", onMessage);
  return () => {
    window.removeEventListener("message", onMessage);
    closeActive();
  };
}

/** Whether `origin` is a valid, distinct cross-origin preview host (Tier 2 SW mode). */
export function hasCrossOriginPreview(origin: string | undefined): boolean {
  if (origin === undefined || origin.trim() === "") return false;
  try {
    const parsed = new URL(origin);
    if (typeof location === "undefined") return true;
    return parsed.origin !== location.origin;
  } catch {
    return false;
  }
}

export { makeToken as createSrcdocToken };
