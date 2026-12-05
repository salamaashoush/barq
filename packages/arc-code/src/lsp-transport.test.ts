import { describe, expect, test } from "bun:test";
// happy-dom's globals put Node's `Writable` where `WritableStream` was.
import { ReadableStream, WritableStream } from "node:stream/web";

import { type StdioStreams, portTransport, streamTransport } from "./lsp-transport.ts";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function frame(message: string): Uint8Array {
  const body = encoder.encode(message);
  return new Uint8Array([...encoder.encode(`Content-Length: ${body.length}\r\n\r\n`), ...body]);
}

function settle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** A process's stdio: what the client writes, and a stdout the test pushes chunks into. */
function stdio() {
  const written: Uint8Array[] = [];
  let writableClosed = false;
  let readableCancelled = false;
  let push: (chunk: Uint8Array) => void = () => {};
  const readable = new ReadableStream<Uint8Array>({
    start(controller) {
      push = (chunk) => controller.enqueue(chunk);
    },
    cancel() {
      readableCancelled = true;
    },
  });
  const writable = new WritableStream<Uint8Array>({
    write(chunk) {
      written.push(chunk);
    },
    close() {
      writableClosed = true;
    },
  });
  // Node's web streams, typed as the page's: the two declare the same API apart.
  const streams = { readable, writable } as unknown as StdioStreams;
  return {
    ...streams,
    written: () => written.map((chunk) => decoder.decode(chunk)).join(""),
    push: (chunk: Uint8Array) => push(chunk),
    writableClosed: () => writableClosed,
    readableCancelled: () => readableCancelled,
  };
}

describe("portTransport", () => {
  test("close terminates a worker and closes a port", () => {
    const calls: string[] = [];
    const port = {
      postMessage: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    portTransport({ ...port, terminate: () => calls.push("terminate") }).close?.();
    portTransport({ ...port, close: () => calls.push("close") }).close?.();
    expect(calls).toEqual(["terminate", "close"]);
  });
});

describe("streamTransport", () => {
  test("frames each message it sends with its length in bytes", async () => {
    const io = stdio();
    const transport = streamTransport(io);
    transport.send('{"id":1,"method":"initialize","params":{"name":"λ"}}');
    await settle();
    const body = '{"id":1,"method":"initialize","params":{"name":"λ"}}';
    expect(io.written()).toBe(`Content-Length: ${encoder.encode(body).length}\r\n\r\n${body}`);
  });

  test("reads messages split across chunks, and several in one", async () => {
    const io = stdio();
    const transport = streamTransport(io);
    const got: string[] = [];
    transport.subscribe((message) => got.push(message));
    const first = frame('{"id":1,"result":"ünïcode"}');
    io.push(first.slice(0, 7));
    io.push(first.slice(7, first.length - 3));
    await settle();
    expect(got).toEqual([]);
    io.push(new Uint8Array([...first.slice(first.length - 3), ...frame('{"method":"a"}')]));
    io.push(encoder.encode("Content-Type: application/vscode-jsonrpc; charset=utf-8\r\n"));
    io.push(frame('{"method":"b"}'));
    await settle();
    expect(got).toEqual(['{"id":1,"result":"ünïcode"}', '{"method":"a"}', '{"method":"b"}']);
  });

  test("hands a message to every handler until it unsubscribes", async () => {
    const io = stdio();
    const transport = streamTransport(io);
    const one: string[] = [];
    const two: string[] = [];
    function second(message: string): void {
      two.push(message);
    }
    transport.subscribe((message) => one.push(message));
    transport.subscribe(second);
    io.push(frame('{"method":"a"}'));
    await settle();
    transport.unsubscribe(second);
    io.push(frame('{"method":"b"}'));
    await settle();
    expect(one).toEqual(['{"method":"a"}', '{"method":"b"}']);
    expect(two).toEqual(['{"method":"a"}']);
  });

  test("close ends stdin and stops reading stdout", async () => {
    const io = stdio();
    const transport = streamTransport(io);
    transport.close?.();
    await settle();
    expect(io.writableClosed()).toBe(true);
    expect(io.readableCancelled()).toBe(true);
  });
});
