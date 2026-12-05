import type { Demos } from "../../gallery/types.ts";
import WalletBridge from "./wallet-bridge.tsx";
import walletBridge from "./wallet-bridge.tsx?raw";

export const demos: Demos = {
  "wallet-bridge": { component: WalletBridge, code: walletBridge },
};
