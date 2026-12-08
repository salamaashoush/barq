# @barqjs/arc-wallet

## 0.2.0-next.6

### Patch Changes

- @barqjs/arc@0.2.0-next.6
  - @barqjs/aria@0.2.0-next.6
  - @barqjs/core@0.2.0-next.6
  - @barqjs/css@0.2.0-next.6
  - @barqjs/lucide@0.2.0-next.6
  - @barqjs/primitives@0.2.0-next.6
  - @barqjs/ui@0.2.0-next.6
  - @barqjs/web@0.2.0-next.6

## 0.2.0-next.5

### Minor Changes

- 70f2bb2: `@barqjs/arc-wallet` is new: the wallet parts of an app, redrawn. `ConnectDialog` lists the wallets on this device with the one used last first, turns to the wallet chosen and shows its answer in place (connected, declined, wrong network, locked), lists a wallet's accounts and shows a pairing code to scan. `ConnectButton` and `AccountMenu` are the button before and after: the connected account opens `AccountPanel`, with its balance large, things to do, what else it holds, its addresses, other accounts and the way out, and says when the wallet is on another network than the app. `TokenAmount`, `AddressChip`, `shortAddress`, `WalletIcon`, `AccountRow`, `TransferSummary`, `ConnectNote`, `connectFailureKind` and `walletIsland` with `WalletTheme` are the pieces.

  `@barqjs/arc` loses `ProviderPicker` and `AccountCard`, which `ConnectDialog` and `AccountPanel` replace. `ApprovalReview` is redrawn as a payment sheet: who asks, a `title`, a `hero`, the facts in one card, groups of short rows, a group's `content` folded behind `contentLabel`, and two answers of one width. `ResponsiveOverlay` takes `leading`, drawn before its heading, and `align` for its popover. `grouped` joins the style treatments.

  An island with a stylesheet of its own now registers that sheet's `@property` rules with the document, which a browser never reads from a shadow root: on a page with none of barq's styles its borders and rings were missing. A theme under a `scope` declares again the tokens written in terms of the ones it sets (`--radius-xl` from `--radius`), in `@barqjs/ui`'s `themeCss` and arc's: an island's own radius reached its buttons and not its dialogs.

### Patch Changes

- Updated dependencies [7b606f1]
- Updated dependencies [70f2bb2]
- Updated dependencies [c028ed9]
- Updated dependencies [cfd6f02]
- Updated dependencies [b82ec80]
- Updated dependencies [b924f3c]
- Updated dependencies [91d10e2]
- Updated dependencies [977ee39]
- Updated dependencies [6e7c0ef]
- Updated dependencies [91595ca]
- Updated dependencies [8a86ee1]
- Updated dependencies [d070715]
- Updated dependencies [62a71e5]
- Updated dependencies [ff120c7]
- Updated dependencies [e20e096]
- Updated dependencies [42a98b6]
- Updated dependencies [aa9e93c]
- Updated dependencies [c3d7f1f]
- Updated dependencies [644f73c]
- Updated dependencies [8a715d2]
- Updated dependencies [d01eac6]
- Updated dependencies [8854bf6]
- Updated dependencies [45a9f2a]
- Updated dependencies [ca20266]
- Updated dependencies [06b3118]
- Updated dependencies [09a4957]
- Updated dependencies [05dd31d]
- Updated dependencies [db9a5e7]
- Updated dependencies [41b9864]
- Updated dependencies [95c41e6]
- Updated dependencies [0a1b953]
- Updated dependencies [dbb72bb]
- Updated dependencies [518f488]
- Updated dependencies [8e3e207]
- Updated dependencies [19fdc87]
- Updated dependencies [858e6ec]
- Updated dependencies [6e7c0ef]
- Updated dependencies [1cbd474]
- Updated dependencies [fbe1adb]
- Updated dependencies [108290b]
- Updated dependencies [6e7c0ef]
- Updated dependencies [154b2ac]
- Updated dependencies [f0cdc1e]
- Updated dependencies [df5a619]
- Updated dependencies [e198d5f]
  - @barqjs/arc@0.2.0-next.5
  - @barqjs/ui@0.2.0-next.5
  - @barqjs/aria@0.2.0-next.5
  - @barqjs/primitives@0.2.0-next.5
  - @barqjs/lucide@0.2.0-next.5
  - @barqjs/core@0.2.0-next.5
  - @barqjs/web@0.2.0-next.5
  - @barqjs/css@0.2.0-next.5
