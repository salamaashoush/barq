---
"@barqjs/arc-code": minor
---

`@barqjs/arc-code`'s `streamTransport` connects a language server run as a process over its stdio, framed with `Content-Length` as the protocol's base layer is, so a server in a WebAssembly machine needs no worker in between. `Transport` takes an optional `close`, which `portTransport` answers by terminating a worker or closing a port, and `languageClient` calls it once the server has been told to exit.
