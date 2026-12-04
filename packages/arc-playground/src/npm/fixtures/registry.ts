import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";

/** A package as the fixture registry publishes it. */
export interface FixturePackage {
  name: string;
  version: string;
  files: Readonly<Record<string, string | Uint8Array>>;
  deprecated?: string;
}

/** `add(a, b)` for two i32s. */
export const ADD_WASM = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x07, 0x01, 0x60, 0x02, 0x7f, 0x7f, 0x01,
  0x7f, 0x03, 0x02, 0x01, 0x00, 0x07, 0x07, 0x01, 0x03, 0x61, 0x64, 0x64, 0x00, 0x00, 0x0a, 0x09,
  0x01, 0x07, 0x00, 0x20, 0x00, 0x20, 0x01, 0x6a, 0x0b,
]);

const FONT = new Uint8Array([0x77, 0x4f, 0x46, 0x32, 0, 1, 2, 3]);

function json(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

/**
 * React as it ships: CommonJS, an entry that picks a build by NODE_ENV and
 * re-exports it whole, and a JSX runtime that requires `react` by name. Its
 * `instance` is one object per copy of the module, so two copies show.
 */
function react(version: string): FixturePackage {
  return {
    name: "react",
    version,
    files: {
      "package.json": json({
        name: "react",
        version,
        main: "index.js",
        exports: {
          ".": { "react-server": "./react.react-server.js", default: "./index.js" },
          "./jsx-runtime": "./jsx-runtime.js",
          "./package.json": "./package.json",
        },
      }),
      "index.js": `'use strict';
if (process.env.NODE_ENV === 'production') {
  module.exports = require('./cjs/react.production.js');
} else {
  module.exports = require('./cjs/react.development.js');
}
`,
      "react.react-server.js": "throw new Error('the react-server condition was used');\n",
      "jsx-runtime.js": `'use strict';
if (process.env.NODE_ENV === 'production') {
  module.exports = require('./cjs/react-jsx-runtime.production.js');
} else {
  module.exports = require('./cjs/react-jsx-runtime.development.js');
}
`,
      "cjs/react.development.js": `'use strict';
var instance = { copy: Math.random() };
exports.instance = instance;
exports.version = ${JSON.stringify(version)};
exports.mode = 'development';
exports.useState = function (initial) { return [initial, function () {}]; };
exports['__CLIENT_INTERNALS'] = { instance: instance };
`,
      "cjs/react.production.js": `'use strict';
exports.mode = 'production';
`,
      "cjs/react-jsx-runtime.development.js": `'use strict';
var React = require('react');
exports.jsx = function (type, props) { return { type: type, props: props, owner: React.instance }; };
exports.Fragment = Symbol.for('react.fragment');
`,
      "cjs/react-jsx-runtime.production.js": "'use strict';\nexports.jsx = null;\n",
    },
  };
}

function queryCore(version: string): FixturePackage {
  return {
    name: "@tanstack/query-core",
    version,
    files: {
      "package.json": json({
        name: "@tanstack/query-core",
        version,
        type: "module",
        exports: {
          ".": { import: "./build/modern/index.js", require: "./build/legacy/index.cjs" },
        },
      }),
      "build/modern/index.js": `let clients = 0;
export class QueryClient { constructor() { this.id = ++clients; } }
export const core = ${JSON.stringify(version)};
`,
      "build/legacy/index.cjs": "throw new Error('the require condition was used');\n",
    },
  };
}

/**
 * A React library as react-query ships: ES modules, React as a peer, the
 * query core as a dependency, and an `exports` map whose `import` and
 * `require` conditions name different builds.
 */
function reactQuery(version: string): FixturePackage {
  return {
    name: "@tanstack/react-query",
    version,
    files: {
      "package.json": json({
        name: "@tanstack/react-query",
        version,
        type: "module",
        exports: {
          ".": {
            import: { types: "./build/modern/index.d.ts", default: "./build/modern/index.js" },
            require: "./build/legacy/index.cjs",
          },
        },
        dependencies: { "@tanstack/query-core": version },
        peerDependencies: { react: "^18 || ^19" },
      }),
      "build/modern/index.js": `export { QueryClient } from "@tanstack/query-core";
export { useQuery } from "./useQuery.js";
`,
      "build/modern/useQuery.js": `import * as React from "react";
import { jsx } from "react/jsx-runtime";
export function useQuery(options) {
  const [data] = React.useState(options.initialData);
  return { data, react: React.instance, element: jsx("div", {}) };
}
`,
      "build/modern/index.d.ts": "export {};\n",
      "build/legacy/index.cjs": "throw new Error('the require condition was used');\n",
    },
  };
}

const DATE_FUNCTIONS = ["format", "addDays", "subDays", "isBefore", "isAfter", "startOfDay"];

/** A library of many small ES modules behind one index, as date-fns ships. */
function dateFns(version: string): FixturePackage {
  const files: Record<string, string> = {
    "package.json": json({
      name: "date-fns",
      version,
      type: "module",
      main: "index.cjs",
      module: "index.js",
      exports: {
        ".": { import: "./index.js", require: "./index.cjs" },
        "./*": { import: "./*.js", require: "./*.cjs" },
      },
    }),
    "index.js": DATE_FUNCTIONS.map((name) => `export * from "./${name}.js";`).join("\n"),
    "index.cjs": "throw new Error('the require condition was used');\n",
    "_lib/toDate.js": "export function toDate(value) { return new Date(value); }\n",
  };
  for (const name of DATE_FUNCTIONS) {
    files[`${name}.js`] =
      name === "format"
        ? `import { toDate } from "./_lib/toDate.js";
export function format(value) { return ${JSON.stringify(version)} + ":" + toDate(value).toISOString().slice(0, 10); }
`
        : `import { toDate } from "./_lib/toDate.js";
export function ${name}(value) { return toDate(value); }
`;
  }
  return { name: "date-fns", version, files };
}

/** A package that ships a stylesheet with a font beside it, as `exports` names it. */
const STYLED: FixturePackage = {
  name: "styled-kit",
  version: "1.2.0",
  files: {
    "package.json": json({
      name: "styled-kit",
      version: "1.2.0",
      exports: { ".": "./index.js", "./styles.css": "./dist/styles.css" },
    }),
    "index.js": 'import "./dist/button.css";\nexport const button = "kit-button";\n',
    "dist/styles.css":
      '@font-face { font-family: Kit; src: url("./kit.woff2") format("woff2"); }\n.kit { font-family: Kit; }\n',
    "dist/button.css": ".kit-button { color: rebeccapurple; }\n",
    "dist/kit.woff2": FONT,
  },
};

/** A package that loads its own `.wasm` file by URL. */
const WASM_KIT: FixturePackage = {
  name: "wasm-kit",
  version: "0.3.0",
  files: {
    "package.json": json({ name: "wasm-kit", version: "0.3.0", type: "module", main: "index.js" }),
    "index.js": `const url = new URL("./add.wasm", import.meta.url);
export const wasmUrl = url.href;
export async function add(a, b) {
  const { instance } = await WebAssembly.instantiateStreaming(fetch(url));
  return instance.exports.add(a, b);
}
`,
    "add.wasm": ADD_WASM,
  },
};

/** A package whose `browser` field swaps a file and removes a Node module. */
const ISO_KIT: FixturePackage = {
  name: "iso-kit",
  version: "2.0.0",
  files: {
    "package.json": json({
      name: "iso-kit",
      version: "2.0.0",
      main: "./lib/node.js",
      browser: { "./lib/node.js": "./lib/browser.js", fs: false },
    }),
    "lib/node.js": "module.exports = { where: 'node', fs: require('fs') };\n",
    "lib/browser.js": "var fs = require('fs');\nmodule.exports = { where: 'browser', fs: fs };\n",
  },
};

export const FIXTURE_PACKAGES: readonly FixturePackage[] = [
  react("18.3.1"),
  react("19.2.0"),
  react("19.3.0-canary.1"),
  queryCore("5.59.0"),
  reactQuery("5.59.0"),
  queryCore("5.60.0"),
  reactQuery("5.60.0"),
  dateFns("3.6.0"),
  { ...dateFns("3.7.0"), deprecated: "use 3.6.0" },
  dateFns("4.1.0"),
  STYLED,
  WASM_KIT,
  ISO_KIT,
];

const LATEST: Readonly<Record<string, string>> = {
  react: "19.2.0",
  "@tanstack/react-query": "5.60.0",
  "@tanstack/query-core": "5.60.0",
  "date-fns": "4.1.0",
};

function header(path: string, size: number): Uint8Array {
  const block = new Uint8Array(512);
  function write(text: string, at: number): void {
    block.set(new TextEncoder().encode(text), at);
  }
  write(path, 0);
  write("0000644\0", 100);
  write("0000000\0", 108);
  write("0000000\0", 116);
  write(`${size.toString(8).padStart(11, "0")}\0`, 124);
  write("00000000000\0", 136);
  write("        ", 148);
  write("0", 156);
  write("ustar\0", 257);
  write("00", 263);
  let sum = 0;
  for (const byte of block) sum += byte;
  write(`${sum.toString(8).padStart(6, "0")}\0 `, 148);
  return block;
}

/** The package's files as an npm tarball: a gzipped tar under `package/`. */
export function packTarball(fixture: FixturePackage): Uint8Array {
  const parts: Uint8Array[] = [];
  for (const [path, content] of Object.entries(fixture.files)) {
    const bytes = typeof content === "string" ? new TextEncoder().encode(content) : content;
    parts.push(header(`package/${path}`, bytes.length), bytes);
    const pad = (512 - (bytes.length % 512)) % 512;
    if (pad > 0) parts.push(new Uint8Array(pad));
  }
  parts.push(new Uint8Array(1024));
  return new Uint8Array(gzipSync(Buffer.concat(parts)));
}

interface FixtureDocument {
  versions: Record<string, unknown>;
  tags: Record<string, string>;
}

export interface FixtureResponse {
  status: number;
  headers: Record<string, string>;
  body: string | Uint8Array;
}

/**
 * A registry over `packages`, answering as registry.npmjs.org does: the
 * abbreviated document at `/<name>` (a scoped name with its slash encoded),
 * tarballs at `/<name>/-/<file>.tgz`, CORS open, metadata fresh for five
 * minutes.
 */
export function fixtureRegistry(
  base: string,
  packages: readonly FixturePackage[] = FIXTURE_PACKAGES,
): (path: string) => FixtureResponse {
  const tarballs = new Map<string, Uint8Array>();
  const documents = new Map<string, FixtureDocument>();
  for (const fixture of packages) {
    const tarball = packTarball(fixture);
    const file = `${fixture.name.split("/").pop()}-${fixture.version}.tgz`;
    const path = `/${fixture.name}/-/${file}`;
    tarballs.set(path, tarball);
    const document = documents.get(fixture.name) ?? { versions: {}, tags: {} };
    const manifest = JSON.parse(fixture.files["package.json"] as string) as Record<string, unknown>;
    document.versions[fixture.version] = {
      name: fixture.name,
      version: fixture.version,
      ...(manifest.dependencies === undefined ? {} : { dependencies: manifest.dependencies }),
      ...(manifest.peerDependencies === undefined
        ? {}
        : { peerDependencies: manifest.peerDependencies }),
      ...(fixture.deprecated === undefined ? {} : { deprecated: fixture.deprecated }),
      dist: {
        tarball: base + path,
        integrity: `sha512-${createHash("sha512").update(tarball).digest("base64")}`,
        shasum: createHash("sha1").update(tarball).digest("hex"),
      },
    };
    document.tags.latest = LATEST[fixture.name] ?? fixture.version;
    documents.set(fixture.name, document);
  }
  const cors = { "access-control-allow-origin": "*" };
  return (path) => {
    const tarball = tarballs.get(path);
    if (tarball !== undefined) {
      return {
        status: 200,
        headers: {
          ...cors,
          "content-type": "application/octet-stream",
          "cache-control": "public, immutable, max-age=31557600",
        },
        body: tarball,
      };
    }
    const document = documents.get(decodeURIComponent(path.slice(1)));
    if (document === undefined) {
      return {
        status: 404,
        headers: { ...cors, "content-type": "application/json" },
        body: '{"error":"Not found"}',
      };
    }
    const name = decodeURIComponent(path.slice(1));
    return {
      status: 200,
      headers: {
        ...cors,
        "content-type": "application/vnd.npm.install-v1+json",
        "cache-control": "public, max-age=300",
      },
      body: JSON.stringify({ name, "dist-tags": document.tags, versions: document.versions }),
    };
  };
}
