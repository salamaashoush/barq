---
"@barqjs/arc-wallet": minor
"@barqjs/arc": minor
"@barqjs/ui": patch
---

`@barqjs/arc-wallet` is new: the wallet parts of an app, redrawn. `ConnectDialog` lists the wallets on this device with the one used last first, turns to the wallet chosen and shows its answer in place (connected, declined, wrong network, locked), lists a wallet's accounts and shows a pairing code to scan. `ConnectButton` and `AccountMenu` are the button before and after: the connected account opens `AccountPanel`, with its balance large, things to do, what else it holds, its addresses, other accounts and the way out, and says when the wallet is on another network than the app. `TokenAmount`, `AddressChip`, `shortAddress`, `WalletIcon`, `AccountRow`, `TransferSummary`, `ConnectNote`, `connectFailureKind` and `walletIsland` with `WalletTheme` are the pieces.

`@barqjs/arc` loses `ProviderPicker` and `AccountCard`, which `ConnectDialog` and `AccountPanel` replace. `ApprovalReview` is redrawn as a payment sheet: who asks, a `title`, a `hero`, the facts in one card, groups of short rows, a group's `content` folded behind `contentLabel`, and two answers of one width. `ResponsiveOverlay` takes `leading`, drawn before its heading, and `align` for its popover. `grouped` joins the style treatments.

An island with a stylesheet of its own now registers that sheet's `@property` rules with the document, which a browser never reads from a shadow root: on a page with none of barq's styles its borders and rings were missing. A theme under a `scope` declares again the tokens written in terms of the ones it sets (`--radius-xl` from `--radius`), in `@barqjs/ui`'s `themeCss` and arc's: an island's own radius reached its buttons and not its dialogs.
