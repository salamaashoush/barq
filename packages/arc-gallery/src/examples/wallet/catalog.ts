import type { GroupCatalog } from "../../gallery/types.ts";

export const catalog: GroupCatalog = {
  slug: "wallet",
  title: "Wallet",
  description:
    "What an app that signs with a wallet repeats: connecting one, the connected account and its menu, amounts and addresses, and a request to approve.",
  examples: [
    {
      id: "connect",
      title: "Connect dialog",
      description:
        "The wallets on this device with the last one used first, the ones to get, a wallet's accounts, a code to scan, and each answer in place: connected, declined, wrong network.",
      covers: ["ConnectDialog", "WalletIcon", "AccountRow"],
    },
    {
      id: "account",
      title: "Connect button and account menu",
      description:
        "The button before a wallet is connected, and the connected account: its balance, things to do, what else it holds, its addresses, other accounts and the way out. On another network than the app's it says so.",
      covers: ["ConnectButton", "AccountMenu", "TokenAmount", "AddressChip"],
    },
    {
      id: "review",
      title: "A request to approve",
      description:
        "Who asks and from where, what for, what the answer moves, the facts in one card and what is granted in short rows, with the code and data folded away. A transfer to sign, a connection that shares accounts, and a batch with one part refused.",
      covers: ["requestApproval", "ApprovalReview", "TransferSummary"],
    },
    {
      id: "themes",
      title: "Themed islands",
      description:
        "The same parts in three shadow roots, each with a theme of its own: its scheme, neutrals, accent, corners and figures. What a page of any framework mounts.",
      covers: ["walletIsland", "WalletTheme", "mountIsland"],
    },
  ],
};
