import { readFileSync, realpathSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

import { type Plugin, searchForWorkspaceRoot } from "vite";

import { packageDir } from "./compiler.ts";

interface Manifest {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

function manifest(dir: string): Manifest {
  try {
    return JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as Manifest;
  } catch {
    return {};
  }
}

function inside(path: string, folder: string): boolean {
  const from = relative(folder, path);
  return from !== "" && !from.startsWith("..") && !from.startsWith(sep);
}

/** What `linked` resolves: the barq packages the app takes from the checkout, and what they share with it. */
export interface Linked {
  checkout: string;
  packages: readonly string[];
  dedupe: readonly string[];
}

/**
 * The app's dependencies that are packages of the barq checkout at
 * `checkout`, and every package one copy of which the page must load: those
 * packages, and whatever the app and any of them both depend on (the
 * runtime, an editor), which would otherwise resolve once from the app and
 * once from the checkout.
 */
export function linkedPackages(root: string, checkout: string): Linked {
  const home = realpathSync(resolve(root, checkout));
  const own = manifest(root);
  const wanted = Object.keys({ ...own.dependencies, ...own.devDependencies });
  const packages: string[] = [];
  const shared = new Set<string>();
  for (const name of wanted) {
    const dir = packageDir(root, name);
    if (dir === null || !inside(realpathSync(dir), home)) continue;
    packages.push(name);
    const theirs = manifest(dir);
    for (const used of Object.keys({ ...theirs.dependencies, ...theirs.peerDependencies })) {
      if (wanted.includes(used)) shared.add(used);
    }
  }
  return {
    checkout: home,
    packages,
    dedupe: [...new Set([...packages, ...shared])].toSorted(),
  };
}

/** `linked`: serve files from the checkout, and load each shared package once. */
export function linkedPlugin(checkout: string): Plugin {
  return {
    name: "barq:linked",
    enforce: "pre",
    config(user) {
      const root = resolve(user.root ?? process.cwd());
      const found = linkedPackages(root, checkout);
      // Naming any folder turns off Vite's own guess, so the app's workspace is named too.
      return {
        server: { fs: { allow: [searchForWorkspaceRoot(root), found.checkout] } },
        resolve: { dedupe: [...found.dedupe] },
      };
    },
  };
}
