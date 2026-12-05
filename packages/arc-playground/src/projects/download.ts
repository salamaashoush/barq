/**
 * Saves `data` as a file named `name` through the browser's download, as a
 * link with `download` does: a project's ZIP, a contract's generated code.
 *
 * ```ts
 * downloadFile(new Blob([source], { type: "text/plain" }), "counter.ts");
 * ```
 *
 * The object URL outlives the click by a second: Safari and Firefox read it
 * after `click()` returns, so revoking it at once can cancel the download.
 */
export function downloadFile(data: Blob, name: string): void {
  const url = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
