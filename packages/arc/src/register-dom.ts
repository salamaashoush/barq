/**
 * happy-dom's globals, installed as this module's BODY.
 *
 * It cannot be a statement in `test-setup.ts`: every import a module declares
 * is evaluated before the first line of its own body runs, so a registration
 * written there happens after `@barqjs/core` has already been evaluated, and
 * `env.ts` reads `typeof document` once at module scope. The whole suite would
 * then run with `isServer === true` against a live DOM.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator";

// The runtime's own WebSocket, which the compiler's Chrome driver reaches CDP
// with: happy-dom's replacement rejects a URL with a path, as every CDP
// endpoint has.
interface NativeSocketHolder {
  __barqNativeWebSocket?: typeof WebSocket;
}

(globalThis as NativeSocketHolder).__barqNativeWebSocket = WebSocket;

GlobalRegistrator.register();
