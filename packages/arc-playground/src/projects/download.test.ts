import { afterEach, describe, expect, test } from "bun:test";

import { downloadFile } from "./download.ts";
import { downloadProject, readProjectZip } from "./zip.ts";

interface Clicked {
  name: string;
  url: string;
  attached: boolean;
}

const click = HTMLAnchorElement.prototype.click;
const create = URL.createObjectURL;
const revoke = URL.revokeObjectURL;

afterEach(() => {
  HTMLAnchorElement.prototype.click = click;
  URL.createObjectURL = create;
  URL.revokeObjectURL = revoke;
});

interface Watched {
  clicked: Clicked[];
  blobs: Map<string, Blob>;
  revoked: string[];
}

function watch(): Watched {
  const clicked: Clicked[] = [];
  const blobs = new Map<string, Blob>();
  const revoked: string[] = [];
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    clicked.push({ name: this.download, url: this.href, attached: this.isConnected });
  };
  URL.createObjectURL = (blob: Blob) => {
    const url = `blob:test/${String(blobs.size)}`;
    blobs.set(url, blob);
    return url;
  };
  URL.revokeObjectURL = (url: string) => {
    revoked.push(url);
  };
  return { clicked, blobs, revoked };
}

describe("downloadFile", () => {
  test("clicks a link to the data, named, from the page, and lets the URL go after", async () => {
    const { clicked, blobs, revoked } = watch();
    downloadFile(new Blob(["export const one = 1;\n"], { type: "text/plain" }), "one.ts");
    expect(clicked).toEqual([{ name: "one.ts", url: "blob:test/0", attached: true }]);
    expect(await blobs.get("blob:test/0")?.text()).toBe("export const one = 1;\n");
    expect(document.querySelector("a[download]")).toBeNull();
    expect(revoked).toEqual([]);
    await new Promise((resolve) => setTimeout(resolve, 1050));
    expect(revoked).toEqual(["blob:test/0"]);
  });

  test("downloadProject downloads the project's ZIP through it", async () => {
    const { clicked, blobs } = watch();
    downloadProject("My token!", { "a.txt": "a" });
    expect(clicked.map((one) => one.name)).toEqual(["My-token.zip"]);
    const blob = blobs.get(clicked[0]?.url ?? "");
    expect(blob?.type).toBe("application/zip");
    expect(readProjectZip(new Uint8Array(await (blob as Blob).arrayBuffer()))).toEqual({
      "a.txt": "a",
    });
  });
});
