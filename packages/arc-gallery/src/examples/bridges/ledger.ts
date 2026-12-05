import type { VirtualFsTree } from "@barqjs/arc-workbench";

/**
 * A small dApp with no SDK of its own: its wallet is whatever the page finds
 * on `window.wallet`, its balances come from `/api/balance` on its own
 * origin, and its network is `virtual:playground/network`.
 */
export const LEDGER: VirtualFsTree = {
  "index.html": `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Ledger</title>
    <link rel="stylesheet" href="/src/style.css" />
  </head>
  <body>
    <main>
      <p class="network" id="network"></p>
      <h1>Ledger</h1>
      <p><button id="connect">Connect</button> <span id="account">Not connected</span></p>
      <p><button id="balance">Read the balance</button> <span id="amount"></span></p>
      <p><button id="sign">Sign a message</button></p>
      <pre id="signature"></pre>
    </main>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
`,
  src: {
    "main.ts": `import "./network";

interface Wallet {
  accounts(): Promise<string[]>;
  sign(message: string): Promise<string>;
}

declare global {
  interface Window {
    wallet?: Wallet;
  }
}

const $ = (id: string) => document.getElementById(id)!;
let account: string | undefined;

$("connect").addEventListener("click", async () => {
  const wallet = window.wallet;
  if (wallet === undefined) throw new Error("No wallet on this page");
  [account] = await wallet.accounts();
  $("account").textContent = account ?? "No account";
  console.log("connected", { account });
});

$("balance").addEventListener("click", async () => {
  const response = await fetch(\`/api/balance?account=\${account ?? ""}\`);
  if (!response.ok) throw new Error(await response.text());
  const { amount } = (await response.json()) as { amount: number };
  $("amount").textContent = \`\${amount} coins\`;
  console.info("balance", amount);
});

$("sign").addEventListener("click", async () => {
  try {
    const signature = await window.wallet!.sign(\`Hello from \${location.origin}\`);
    $("signature").textContent = signature;
    console.log("signed", signature);
  } catch (error) {
    $("signature").textContent = String(error);
    console.warn("not signed", error);
  }
});
`,
    "network.ts": `import { network } from "virtual:playground/network";

document.getElementById("network")!.textContent = network.name;
document.documentElement.dataset.network = network.id;
import.meta.hot?.accept();
`,
    "style.css": `body { margin: 0; font: 14px/1.5 system-ui, sans-serif; }
main { max-width: 28rem; margin: 2rem auto; padding: 0 1rem; }
h1 { margin: 0 0 1rem; font-size: 1.5rem; }
.network { margin: 0; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.08em; color: #6b7280; }
[data-network="mainnet"] .network { color: #b91c1c; }
button { font: inherit; padding: 0.25rem 0.75rem; }
pre { white-space: pre-wrap; word-break: break-all; }
`,
  },
};
