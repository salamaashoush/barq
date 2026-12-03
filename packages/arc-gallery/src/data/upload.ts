import type { UploadContext } from "@barqjs/arc";

import { IS_STATIC, asset } from "../gallery/asset.ts";

export interface Uploaded {
  readonly id: string;
  readonly name: string;
  readonly size: number;
}

interface UploadAnswer extends Uploaded {
  error?: string;
}

function simulateUpload(file: File, { onProgress, signal }: UploadContext): Promise<Uploaded> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Upload cancelled", "AbortError"));
      return;
    }
    const steps = 5;
    let step = 0;
    const timer = setInterval(() => {
      step += 1;
      onProgress(step / steps);
      if (step >= steps) {
        clearInterval(timer);
        const id =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `local-${Date.now()}`;
        resolve({ id, name: file.name, size: file.size });
      }
    }, 70);
    signal.addEventListener(
      "abort",
      () => {
        clearInterval(timer);
        reject(new DOMException("Upload cancelled", "AbortError"));
      },
      { once: true },
    );
  });
}

/**
 * Sends one file to the gallery's `/api/upload` as `multipart/form-data`,
 * reporting progress as it goes. XHR rather than fetch, since only XHR
 * reports how much of a request body has been sent.
 *
 * On static builds (`BARQ_STATIC=1`), simulates upload progress locally so the
 * upload demos remain interactive with zero network failures.
 */
export function uploadFile(file: File, context: UploadContext): Promise<Uploaded> {
  if (IS_STATIC) return simulateUpload(file, context);

  const { onProgress, signal } = context;
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", asset("/api/upload"));
    request.responseType = "json";
    request.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    });
    request.addEventListener("load", () => {
      const body = request.response as UploadAnswer | null;
      if (request.status >= 200 && request.status < 300 && body !== null) resolve(body);
      else reject(new Error(body?.error ?? `Upload failed with ${request.status}`));
    });
    request.addEventListener("error", () =>
      reject(new Error("The upload could not reach the server.")),
    );
    request.addEventListener("abort", () =>
      reject(new DOMException("Upload cancelled", "AbortError")),
    );
    signal.addEventListener("abort", () => request.abort(), { once: true });
    const form = new FormData();
    form.append("file", file);
    request.send(form);
  });
}
